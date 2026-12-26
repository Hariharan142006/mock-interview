import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { ProgrammingLanguage } from '@mock/types';
import {
  BackendLanguageRunner,
  buildSanitizedRunnerEnv,
  commandExists,
  runProcessWithStdin,
  RunnerUnavailableError,
} from './runner.types';

function getDotnetEnv(cliHomeDir: string): NodeJS.ProcessEnv {
  return buildSanitizedRunnerEnv({
    DOTNET_CLI_HOME: cliHomeDir,
    HOME: cliHomeDir,
    USERPROFILE: cliHomeDir,
    APPDATA: cliHomeDir,
    LOCALAPPDATA: cliHomeDir,
    NUGET_PACKAGES: path.join(cliHomeDir, '.nuget'),
    DOTNET_NOLOGO: 'true',
    DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
    DOTNET_CLI_TELEMETRY_OPTOUT: '1',
    DOTNET_CLI_DO_NOT_USE_MSBUILD_SERVER: '1',
    MSBUILDDISABLENODEREUSE: '1',
  });
}

let cachedDotnetTfm: string | null | undefined;

function ensureDotnetTfm(): string {
  if (cachedDotnetTfm === undefined) {
    const check = commandExists('dotnet', ['--version'], getDotnetEnv(os.tmpdir()));
    if (!check.available) {
      cachedDotnetTfm = null;
    } else {
      const match = check.stdout.match(/(\d+)\./);
      const major = match ? Number(match[1]) : 8;
      cachedDotnetTfm = `net${major}.0`;
    }
  }
  if (!cachedDotnetTfm) {
    throw new RunnerUnavailableError(
      'csharpRunner',
      '.NET SDK (dotnet) is not installed on the backend host'
    );
  }
  return cachedDotnetTfm;
}

export const csharpRunner: BackendLanguageRunner = {
  runnerName: 'csharpRunner',
  language: ProgrammingLanguage.CSHARP,
  filename: 'Program.cs',
  dockerImage: 'mock-runner-csharp:latest',

  async executeNative({ jobDir, code, cases, timeLimitMs }) {
    const tfm = ensureDotnetTfm();
    // Reuse a dedicated writable temp CLI home so .NET avoids cold re-init per request
    const cliHomeDir = path.join(os.tmpdir(), 'mock-dotnet-cli-home');
    const outDir = path.join(jobDir, 'out');
    await Promise.all([
      fs.mkdir(cliHomeDir, { recursive: true }),
      fs.mkdir(outDir, { recursive: true }),
    ]);

    const csproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>${tfm}</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>
`;

    await Promise.all([
      fs.writeFile(path.join(jobDir, 'App.csproj'), csproj, 'utf8'),
      fs.writeFile(path.join(jobDir, this.filename), code, 'utf8'),
    ]);

    const dotnetEnv = getDotnetEnv(cliHomeDir);

    const compileRes = await runProcessWithStdin({
      command: 'dotnet',
      args: [
        'build',
        path.join(jobDir, 'App.csproj'),
        '-c',
        'Release',
        '--nologo',
        '-v',
        'q',
        '--disable-build-servers',
        '-p:UseSharedCompilation=false',
        '-nr:false',
        '-o',
        outDir,
      ],
      cwd: jobDir,
      timeoutMs: 30_000,
      env: dotnetEnv,
    });

    if (compileRes.exitCode !== 0) {
      const msg = [compileRes.stderr, compileRes.stdout].filter(Boolean).join('\n').trim();
      return {
        compileError: (msg || 'C# compilation failed').slice(0, 4000),
        results: [],
      };
    }

    const dllPath = path.join(outDir, 'App.dll');
    const results = [];
    for (const tc of cases) {
      const res = await runProcessWithStdin({
        command: 'dotnet',
        args: [dllPath],
        cwd: jobDir,
        stdin: tc.input,
        timeoutMs: Math.max(timeLimitMs, 2500),
        env: dotnetEnv,
      });
      results.push(res);
    }

    return { compileError: null, results };
  },
};
