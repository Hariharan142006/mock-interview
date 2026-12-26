import { spawn, spawnSync } from 'child_process';
import { ProgrammingLanguage } from '@mock/types';
import { CompilerTestCase, RawExecutionResponse } from '../compiler.service';

export interface BackendLanguageRunner {
  readonly runnerName: string;
  readonly language: ProgrammingLanguage;
  readonly filename: string;
  readonly dockerImage: string;
  executeNative(params: {
    jobDir: string;
    code: string;
    cases: CompilerTestCase[];
    timeLimitMs: number;
    memoryLimitMb: number;
  }): Promise<RawExecutionResponse>;
}

export class RunnerUnavailableError extends Error {
  constructor(
    public readonly runnerName: string,
    message: string
  ) {
    super(message);
    this.name = 'RunnerUnavailableError';
  }
}

const ALLOWED_RUNNER_ENV_KEYS = [
  'PATH',
  'Path',
  'SystemRoot',
  'SYSTEMROOT',
  'SystemDrive',
  'windir',
  'WINDIR',
  'ProgramFiles',
  'ProgramFiles(x86)',
  'ProgramW6432',
  'CommonProgramFiles',
  'CommonProgramFiles(x86)',
  'OS',
  'PROCESSOR_ARCHITECTURE',
  'NUMBER_OF_PROCESSORS',
  'PATHEXT',
  'COMSPEC',
  'TEMP',
  'TMP',
  'TMPDIR',
  'HOME',
  'JAVA_HOME',
  'DOTNET_ROOT',
  'DOTNET_CLI_HOME',
  'LANG',
  'LC_ALL',
  'LC_CTYPE',
] as const;

export function buildSanitizedRunnerEnv(extra?: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const safeEnv: NodeJS.ProcessEnv = {};
  for (const key of ALLOWED_RUNNER_ENV_KEYS) {
    const val = process.env[key];
    if (val !== undefined) {
      safeEnv[key] = val;
    }
  }
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v !== undefined) safeEnv[k] = v;
    }
  }
  return safeEnv;
}

export function commandExists(
  command: string,
  probeArgs: string[] = ['--version'],
  env?: NodeJS.ProcessEnv
): { available: boolean; stdout: string } {
  try {
    const res = spawnSync(command, probeArgs, {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
      env: buildSanitizedRunnerEnv(env),
    });
    if (res.error) return { available: false, stdout: '' };
    return {
      available: res.status === 0,
      stdout: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim(),
    };
  } catch {
    return { available: false, stdout: '' };
  }
}

export function resolveFirstAvailableCommand(
  candidates: Array<{ cmd: string; preArgs: string[]; probeArgs?: string[] }>
): { cmd: string; preArgs: string[]; versionOutput: string } | null {
  for (const item of candidates) {
    const probe = commandExists(item.cmd, item.probeArgs ?? ['--version']);
    if (probe.available) {
      return { cmd: item.cmd, preArgs: item.preArgs, versionOutput: probe.stdout };
    }
  }
  return null;
}

export async function runProcessWithStdin(params: {
  command: string;
  args: string[];
  cwd: string;
  stdin?: string;
  timeoutMs: number;
  env?: NodeJS.ProcessEnv;
}): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
  durationMs: number;
}> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(params.command, params.args, {
      cwd: params.cwd,
      env: buildSanitizedRunnerEnv(params.env),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, params.timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 8192) {
        stdout += chunk.toString('utf8');
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 4096) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      reject(err);
    });

    child.on('close', (exitCode) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      const durationMs = Date.now() - start;
      resolve({
        stdout: stdout.slice(0, 8000),
        stderr: timedOut ? 'Time Limit Exceeded' : stderr.slice(0, 4000),
        exitCode: timedOut ? 124 : (exitCode ?? 1),
        timedOut,
        durationMs,
      });
    });

    if (params.stdin !== undefined && params.stdin.length > 0) {
      child.stdin.write(params.stdin);
    }
    child.stdin.end();
  });
}
