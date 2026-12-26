import fs from 'fs/promises';
import path from 'path';
import { ProgrammingLanguage } from '@mock/types';
import {
  BackendLanguageRunner,
  resolveFirstAvailableCommand,
  runProcessWithStdin,
  RunnerUnavailableError,
} from './runner.types';

let cachedPythonCmd: { cmd: string; preArgs: string[] } | null | undefined;

function getPythonCommand(): { cmd: string; preArgs: string[] } {
  if (cachedPythonCmd === undefined) {
    const found = resolveFirstAvailableCommand([
      { cmd: 'python3', preArgs: [] },
      { cmd: 'python', preArgs: [] },
      { cmd: 'py', preArgs: ['-3'], probeArgs: ['-3', '--version'] },
    ]);
    cachedPythonCmd = found ? { cmd: found.cmd, preArgs: found.preArgs } : null;
  }
  if (!cachedPythonCmd) {
    throw new RunnerUnavailableError(
      'pythonRunner',
      'Python interpreter (python3/python) is not installed on the backend host'
    );
  }
  return cachedPythonCmd;
}

export const pythonRunner: BackendLanguageRunner = {
  runnerName: 'pythonRunner',
  language: ProgrammingLanguage.PYTHON,
  filename: 'solution.py',
  dockerImage: 'mock-runner-python:latest',

  async executeNative({ jobDir, code, cases, timeLimitMs }) {
    const py = getPythonCommand();
    const filePath = path.join(jobDir, this.filename);
    await fs.writeFile(filePath, code, 'utf8');

    const results = [];
    for (const tc of cases) {
      const res = await runProcessWithStdin({
        command: py.cmd,
        args: [...py.preArgs, '-B', filePath],
        cwd: jobDir,
        stdin: tc.input,
        timeoutMs: timeLimitMs,
      });
      results.push(res);
    }

    return { compileError: null, results };
  },
};
