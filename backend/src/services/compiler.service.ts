import { spawn, spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import {
  CodeExecutionResultDTO,
  CompilerExecutionMode,
  ProgrammingLanguage,
  TestCaseOutcomeDTO,
} from '@mock/types';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { csharpRunner } from './runners/csharp.runner';
import { javaRunner } from './runners/java.runner';
import { pythonRunner } from './runners/python.runner';
import { BackendLanguageRunner, RunnerUnavailableError } from './runners/runner.types';

export interface CompilerTestCase {
  input: string;
  expectedOutput: string;
  isHidden: boolean;
}

export interface RawExecutionResponse {
  compileError: string | null;
  executionMode?: CompilerExecutionMode;
  runnerName?: string;
  results: Array<{
    stdout: string;
    stderr: string;
    exitCode: number;
    timedOut: boolean;
    durationMs: number;
  }>;
}

export type CodeExecutorFn = (params: {
  language: ProgrammingLanguage;
  code: string;
  cases: CompilerTestCase[];
  timeLimitMs: number;
  memoryLimitMb: number;
}) => Promise<RawExecutionResponse>;

export const LANGUAGE_RUNNERS: Record<ProgrammingLanguage, BackendLanguageRunner> = {
  [ProgrammingLanguage.PYTHON]: pythonRunner,
  [ProgrammingLanguage.JAVA]: javaRunner,
  [ProgrammingLanguage.CSHARP]: csharpRunner,
};

function normalizeOutput(s: string): string {
  return s.replace(/\r\n/g, '\n').trim();
}

let cachedDockerReady: { checkedAt: number; ok: boolean } | null = null;
const cachedImagesReady = new Map<string, { checkedAt: number; ok: boolean }>();

function isDockerDaemonAvailable(): boolean {
  const now = Date.now();
  if (cachedDockerReady && now - cachedDockerReady.checkedAt < 60_000) {
    return cachedDockerReady.ok;
  }
  let ok = false;
  try {
    const res = spawnSync('docker', ['info'], {
      stdio: 'ignore',
      timeout: 1500,
      windowsHide: true,
    });
    ok = res.status === 0;
  } catch {
    ok = false;
  }
  cachedDockerReady = { checkedAt: now, ok };
  return ok;
}

function isDockerImageBuilt(image: string): boolean {
  const now = Date.now();
  const cached = cachedImagesReady.get(image);
  if (cached && now - cached.checkedAt < 60_000) {
    return cached.ok;
  }
  let ok = false;
  try {
    const res = spawnSync('docker', ['image', 'inspect', image], {
      stdio: 'ignore',
      timeout: 1500,
      windowsHide: true,
    });
    ok = res.status === 0;
  } catch {
    ok = false;
  }
  cachedImagesReady.set(image, { checkedAt: now, ok });
  return ok;
}

async function executeInDocker(params: {
  runner: BackendLanguageRunner;
  jobDir: string;
  language: ProgrammingLanguage;
  code: string;
  cases: CompilerTestCase[];
  timeLimitMs: number;
  memoryLimitMb: number;
}): Promise<RawExecutionResponse> {
  const { runner, jobDir, language, code, cases, timeLimitMs, memoryLimitMb } = params;
  const caseTimeoutSec = Math.max(0.5, Math.min(15, timeLimitMs / 1000)).toFixed(2);
  const overallTimeoutMs = Math.max(15000, cases.length * timeLimitMs + 10000);

  await fs.writeFile(path.join(jobDir, runner.filename), code, 'utf8');
  await fs.writeFile(
    path.join(jobDir, 'cases.json'),
    JSON.stringify(cases.map((c) => ({ input: c.input }))),
    'utf8'
  );

  const args = [
    'run',
    '--rm',
    '--network=none',
    '--read-only',
    '--tmpfs',
    '/tmp:rw,exec,nosuid,size=64m',
    `--memory=${Math.min(512, Math.max(64, memoryLimitMb))}m`,
    `--memory-swap=${Math.min(512, Math.max(64, memoryLimitMb))}m`,
    '--cpus=0.5',
    '--pids-limit=64',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges',
    '-e',
    `RUNNER_LANG=${language}`,
    '-e',
    `CASE_TIMEOUT_SEC=${caseTimeoutSec}`,
    '-v',
    `${jobDir}:/sandbox:ro`,
    runner.dockerImage,
  ];

  const raw = await new Promise<RawExecutionResponse>((resolve, reject) => {
    const child = spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';

    const killer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Sandbox wall-clock timeout exceeded'));
    }, overallTimeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      clearTimeout(killer);
      reject(new RunnerUnavailableError(runner.runnerName, `Docker unavailable: ${err.message}`));
    });

    child.on('close', (exitCode) => {
      clearTimeout(killer);
      if (exitCode !== 0 && !stdout.trim()) {
        reject(new Error(stderr.trim() || `Docker sandbox exited with code ${exitCode}`));
        return;
      }
      try {
        const parsed = JSON.parse(stdout.trim()) as RawExecutionResponse;
        resolve(parsed);
      } catch {
        reject(new Error(`Invalid sandbox output: ${stdout.slice(0, 300)} ${stderr.slice(0, 200)}`));
      }
    });
  });

  return {
    ...raw,
    executionMode: 'backend-docker',
    runnerName: runner.runnerName,
  };
}

const hybridExecutor: CodeExecutorFn = async ({
  language,
  code,
  cases,
  timeLimitMs,
  memoryLimitMb,
}) => {
  const runner = LANGUAGE_RUNNERS[language];
  if (!runner) {
    throw new AppError(`Unsupported language: ${language}`, 400, 'UNSUPPORTED_LANGUAGE');
  }

  const jobDir = await fs.mkdtemp(path.join(os.tmpdir(), `mock-sandbox-${crypto.randomUUID()}-`));

  try {
    const mode = env.COMPILER_MODE;
    const requireDockerSandbox = env.NODE_ENV === 'production' || mode === 'docker';
    const canTryDocker =
      requireDockerSandbox ||
      (mode === 'auto' && isDockerDaemonAvailable() && isDockerImageBuilt(runner.dockerImage));

    if (canTryDocker) {
      if (!isDockerDaemonAvailable() || !isDockerImageBuilt(runner.dockerImage)) {
        throw new RunnerUnavailableError(
          runner.runnerName,
          `Isolated Docker sandbox or runner image "${runner.dockerImage}" is unavailable`
        );
      }
      return await executeInDocker({
        runner,
        jobDir,
        language,
        code,
        cases,
        timeLimitMs,
        memoryLimitMb,
      });
    }

    const raw = await runner.executeNative({
      jobDir,
      code,
      cases,
      timeLimitMs,
      memoryLimitMb,
    });

    return {
      ...raw,
      executionMode: 'backend-native',
      runnerName: runner.runnerName,
    };
  } catch (err) {
    if (err instanceof RunnerUnavailableError) {
      throw new AppError(err.message, 503, 'RUNNER_UNAVAILABLE');
    }
    throw err;
  } finally {
    await fs.rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
  }
};

export function gradeExecutionPayload(params: {
  raw: RawExecutionResponse;
  cases: CompilerTestCase[];
  maxMarks?: number;
  executionMode: CompilerExecutionMode;
  runnerName?: string;
}): CodeExecutionResultDTO {
  const { raw, cases, executionMode, runnerName } = params;
  if (raw.compileError) {
    return {
      compileError: raw.compileError,
      passedCount: 0,
      totalCount: cases.length,
      scoreAwarded: 0,
      executionMode,
      runnerName,
      cases: [],
    };
  }

  let passedCount = 0;
  const outcomes: TestCaseOutcomeDTO[] = cases.map((tc, idx) => {
    const res = raw.results[idx] ?? {
      stdout: '',
      stderr: 'No result',
      exitCode: 1,
      timedOut: false,
      durationMs: 0,
    };
    const passed =
      !res.timedOut &&
      res.exitCode === 0 &&
      normalizeOutput(res.stdout) === normalizeOutput(tc.expectedOutput);
    if (passed) passedCount += 1;

    return {
      caseIndex: idx,
      isHidden: tc.isHidden,
      passed,
      ...(tc.isHidden
        ? {}
        : {
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            actualOutput: res.stdout,
            stderr: res.stderr || undefined,
          }),
      timedOut: res.timedOut,
      durationMs: res.durationMs,
    };
  });

  const totalCount = cases.length;
  const maxMarks = params.maxMarks ?? 10;
  const scoreAwarded =
    totalCount > 0 ? Math.round((passedCount / totalCount) * maxMarks * 100) / 100 : 0;

  return {
    compileError: null,
    passedCount,
    totalCount,
    scoreAwarded,
    executionMode,
    runnerName,
    cases: outcomes,
  };
}

class CompilerQueue {
  private active = 0;
  private readonly maxConcurrent: number;
  private readonly waiting: Array<() => void> = [];
  private executor: CodeExecutorFn = hybridExecutor;

  constructor(maxConcurrent = 16) {
    this.maxConcurrent = maxConcurrent;
  }

  setExecutor(fn: CodeExecutorFn) {
    this.executor = fn;
  }

  resetExecutor() {
    this.executor = hybridExecutor;
  }

  private acquire(): Promise<void> {
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.waiting.push(() => {
        this.active += 1;
        resolve();
      });
    });
  }

  private release() {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiting.shift();
    if (next) next();
  }

  async execute(params: {
    language: ProgrammingLanguage;
    code: string;
    cases: CompilerTestCase[];
    timeLimitMs?: number;
    memoryLimitMb?: number;
    maxMarks?: number;
  }): Promise<CodeExecutionResultDTO> {
    await this.acquire();
    try {
      const runner = LANGUAGE_RUNNERS[params.language];
      const raw = await this.executor({
        language: params.language,
        code: params.code,
        cases: params.cases,
        timeLimitMs: params.timeLimitMs ?? 2000,
        memoryLimitMb: params.memoryLimitMb ?? 256,
      });

      return gradeExecutionPayload({
        raw,
        cases: params.cases,
        maxMarks: params.maxMarks,
        executionMode: raw.executionMode ?? 'backend-native',
        runnerName: raw.runnerName ?? runner?.runnerName,
      });
    } finally {
      this.release();
    }
  }
}

export const compilerService = new CompilerQueue(
  Number(process.env.MAX_CONCURRENT_CONTAINERS ?? 16)
);
