'use client';

import {
  CodeExecutionResultDTO,
  ProgrammingLanguage,
  TestCaseOutcomeDTO,
} from '@mock/types';
import { ApiClientError } from './apiClient';

export interface SampleRunCase {
  input: string;
  expectedOutput: string;
}

export interface WorkerRawResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
  durationMs: number;
}

export interface WorkerExecutionPayload {
  compileError: string | null;
  results: WorkerRawResult[];
}

function normalizeOutput(s: string): string {
  return s.replace(/\r\n/g, '\n').trim();
}

export function supportsBrowserFallback(language: ProgrammingLanguage): boolean {
  return language === ProgrammingLanguage.PYTHON;
}

export function isBackendRunnerUnavailableError(err: unknown): boolean {
  if (err instanceof ApiClientError) {
    return (
      err.status === 503 ||
      err.status === 502 ||
      err.status === 504 ||
      err.code === 'RUNNER_UNAVAILABLE'
    );
  }
  if (err instanceof TypeError) {
    // Browser network failures ("Failed to fetch" / offline backend)
    return true;
  }
  return false;
}

function buildOutcomeDTO(params: {
  raw: WorkerExecutionPayload;
  cases: SampleRunCase[];
  maxMarks: number;
  executionMode: 'browser-pyodide';
  runnerName: string;
  fallbackReason?: string;
}): CodeExecutionResultDTO {
  const { raw, cases, maxMarks, executionMode, runnerName, fallbackReason } = params;
  if (raw.compileError) {
    return {
      compileError: raw.compileError,
      passedCount: 0,
      totalCount: cases.length,
      scoreAwarded: 0,
      executionMode,
      runnerName,
      fallbackReason,
      cases: [],
    };
  }

  let passedCount = 0;
  const outcomes: TestCaseOutcomeDTO[] = cases.map((tc, idx) => {
    const res = raw.results[idx] ?? {
      stdout: '',
      stderr: 'No output produced',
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
      isHidden: false,
      passed,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      actualOutput: res.stdout,
      stderr: res.stderr || undefined,
      timedOut: res.timedOut,
      durationMs: res.durationMs,
    };
  });

  const totalCount = cases.length;
  const scoreAwarded =
    totalCount > 0 ? Math.round((passedCount / totalCount) * maxMarks * 100) / 100 : 0;

  return {
    compileError: null,
    passedCount,
    totalCount,
    scoreAwarded,
    executionMode,
    runnerName,
    fallbackReason,
    cases: outcomes,
  };
}

let sharedPyodideWorker: Worker | null = null;
let sharedPyodideWarmed = false;
let sharedPyodideWarmPromise: Promise<void> | null = null;

function getOrCreatePyodideWorker(): Worker {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers are unavailable in this browser environment');
  }
  if (!sharedPyodideWorker) {
    sharedPyodideWorker = new Worker('/workers/pyodide-worker.js');
    sharedPyodideWarmed = false;
    sharedPyodideWarmPromise = null;
  }
  return sharedPyodideWorker;
}

function sendPyodideRequest(
  worker: Worker,
  msg: Record<string, unknown>,
  timeoutMs: number
): Promise<WorkerExecutionPayload> {
  return new Promise<WorkerExecutionPayload>((resolve, reject) => {
    const reqId = `${Date.now()}-${Math.random()}`;
    const timer = setTimeout(() => {
      worker.terminate();
      if (sharedPyodideWorker === worker) {
        sharedPyodideWorker = null;
        sharedPyodideWarmed = false;
        sharedPyodideWarmPromise = null;
      }
      reject(new Error('PYODIDE_TIMEOUT'));
    }, timeoutMs);

    const handleMsg = (ev: MessageEvent) => {
      const d = ev.data as {
        id?: string;
        ok?: boolean;
        payload?: WorkerExecutionPayload;
        error?: string;
      };
      if (!d || d.id !== reqId) return;
      worker.removeEventListener('message', handleMsg);
      worker.removeEventListener('error', handleErr);
      clearTimeout(timer);
      if (!d.ok) {
        reject(new Error(d.error || 'Pyodide execution failed'));
        return;
      }
      resolve(d.payload ?? { compileError: null, results: [] });
    };

    const handleErr = (err: ErrorEvent) => {
      worker.removeEventListener('message', handleMsg);
      worker.removeEventListener('error', handleErr);
      clearTimeout(timer);
      reject(new Error(err.message || 'Pyodide worker failed to load'));
    };

    worker.addEventListener('message', handleMsg);
    worker.addEventListener('error', handleErr);
    worker.postMessage({ id: reqId, ...msg });
  });
}

async function ensurePyodideReady(): Promise<Worker> {
  const worker = getOrCreatePyodideWorker();
  if (sharedPyodideWarmed) return worker;
  if (!sharedPyodideWarmPromise) {
    sharedPyodideWarmPromise = sendPyodideRequest(worker, { type: 'warm' }, 60_000)
      .then(() => {
        sharedPyodideWarmed = true;
      })
      .catch((err) => {
        sharedPyodideWarmPromise = null;
        throw err;
      });
  }
  await sharedPyodideWarmPromise;
  return worker;
}

async function runPythonViaPyodideWorker(
  code: string,
  cases: Array<{ input: string }>,
  timeLimitMs: number
): Promise<WorkerExecutionPayload> {
  const worker = await ensurePyodideReady();
  const execTimeoutMs = Math.max(1500, cases.length * timeLimitMs + 1500);
  try {
    return await sendPyodideRequest(worker, { type: 'run', code, cases }, execTimeoutMs);
  } catch (err) {
    if (err instanceof Error && err.message === 'PYODIDE_TIMEOUT') {
      return {
        compileError: null,
        results: cases.map(() => ({
          stdout: '',
          stderr: 'Time Limit Exceeded in Pyodide browser sandbox',
          exitCode: 124,
          timedOut: true,
          durationMs: timeLimitMs,
        })),
      };
    }
    throw err;
  }
}

export const browserCompiler = {
  async warmPyodide(): Promise<void> {
    await ensurePyodideReady();
  },

  async executeRaw(params: {
    language: ProgrammingLanguage;
    code: string;
    cases: Array<{ input: string }>;
    timeLimitMs?: number;
  }): Promise<WorkerExecutionPayload> {
    const timeLimitMs = params.timeLimitMs ?? 2000;
    if (params.language === ProgrammingLanguage.PYTHON) {
      return runPythonViaPyodideWorker(params.code, params.cases, timeLimitMs);
    }
    throw new Error(`Browser execution is not supported for ${params.language}`);
  },

  async runSample(params: {
    language: ProgrammingLanguage;
    code: string;
    cases: SampleRunCase[];
    timeLimitMs?: number;
    maxMarks?: number;
    fallbackReason?: string;
  }): Promise<CodeExecutionResultDTO> {
    const timeLimitMs = params.timeLimitMs ?? 2000;
    const maxMarks = params.maxMarks ?? 10;

    if (params.language === ProgrammingLanguage.PYTHON) {
      const raw = await runPythonViaPyodideWorker(params.code, params.cases, timeLimitMs);
      return buildOutcomeDTO({
        raw,
        cases: params.cases,
        maxMarks,
        executionMode: 'browser-pyodide',
        runnerName: 'Pyodide (Browser Engine)',
        fallbackReason: params.fallbackReason,
      });
    }

    throw new Error(`Browser fallback is not supported for ${params.language}`);
  },
};
