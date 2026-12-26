import fs from 'fs/promises';
import path from 'path';
import { ProgrammingLanguage } from '@mock/types';
import {
  BackendLanguageRunner,
  commandExists,
  runProcessWithStdin,
  RunnerUnavailableError,
} from './runner.types';

let cachedJavaAvailable: boolean | undefined;

function ensureJavaToolchain() {
  if (cachedJavaAvailable === undefined) {
    cachedJavaAvailable =
      commandExists('javac', ['-version']).available &&
      commandExists('java', ['-version']).available;
  }
  if (!cachedJavaAvailable) {
    throw new RunnerUnavailableError(
      'javaRunner',
      'Java JDK (javac/java) is not installed on the backend host'
    );
  }
}

export const javaRunner: BackendLanguageRunner = {
  runnerName: 'javaRunner',
  language: ProgrammingLanguage.JAVA,
  filename: 'Main.java',
  dockerImage: 'mock-runner-java:latest',

  async executeNative({ jobDir, code, cases, timeLimitMs, memoryLimitMb }) {
    ensureJavaToolchain();
    const srcPath = path.join(jobDir, this.filename);
    const outDir = path.join(jobDir, 'out');
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(srcPath, code, 'utf8');

    const compileRes = await runProcessWithStdin({
      command: 'javac',
      args: ['-d', outDir, srcPath],
      cwd: jobDir,
      timeoutMs: 20_000,
    });

    if (compileRes.exitCode !== 0) {
      return {
        compileError: (compileRes.stderr || compileRes.stdout || 'Java compilation failed').slice(
          0,
          4000
        ),
        results: [],
      };
    }

    const heapMb = Math.min(256, Math.max(64, memoryLimitMb));
    const results = [];
    for (const tc of cases) {
      const res = await runProcessWithStdin({
        command: 'java',
        args: [`-Xmx${heapMb}m`, '-cp', outDir, 'Main'],
        cwd: jobDir,
        stdin: tc.input,
        timeoutMs: timeLimitMs,
      });
      results.push(res);
    }

    return { compileError: null, results };
  },
};
