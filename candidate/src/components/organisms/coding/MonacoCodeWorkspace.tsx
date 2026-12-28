'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  FlaskConical,
  Globe,
  Lock,
  Play,
  RotateCcw,
  Send,
  Terminal,
  XCircle,
} from 'lucide-react';
import {
  CodeExecutionResultDTO,
  ProgrammingLanguage,
  RoundType,
  SanitizedQuestionDTO,
} from '@mock/types';
import { Badge, Button, Card, Select, Skeleton, useToast } from '@mock/ui';
import { cn } from '@mock/utils';
import { aiCodingService } from '@/services/aiCoding.service';
import { attemptService } from '@/services/attempt.service';
import { browserCompiler } from '@/services/browserCompiler';
import { ensureLocalMonacoLoader } from '@/lib/monacoLoader';

const MonacoEditor = dynamic(
  async () => {
    await ensureLocalMonacoLoader();
    return import('@monaco-editor/react');
  },
  {
    ssr: false,
  loading: () => (
    <div
      role="status"
      aria-label="Loading code editor"
      className="flex h-full min-h-[340px] flex-col justify-between bg-zinc-950 p-5"
    >
      <div className="space-y-3">
        <Skeleton className="h-3.5 w-2/5 bg-zinc-800/90" />
        <Skeleton className="h-3.5 w-3/4 bg-zinc-800/90" />
        <Skeleton className="h-3.5 w-1/2 bg-zinc-800/90" />
        <Skeleton className="h-3.5 w-5/6 bg-zinc-800/90" />
        <Skeleton className="h-3.5 w-2/3 bg-zinc-800/90" />
        <Skeleton className="h-3.5 w-1/3 bg-zinc-800/90" />
      </div>
      <div className="flex items-center gap-2 text-xs text-zinc-500">
        <Skeleton className="h-2.5 w-24 bg-zinc-800/90" />
        <Skeleton className="h-2.5 w-16 bg-zinc-800/90" />
      </div>
    </div>
  ),
});

const MONACO_LANG_MAP: Record<ProgrammingLanguage, string> = {
  [ProgrammingLanguage.JAVA]: 'java',
  [ProgrammingLanguage.PYTHON]: 'python',
  [ProgrammingLanguage.CSHARP]: 'csharp',
};

const DEFAULT_STARTER: Record<ProgrammingLanguage, string> = {
  [ProgrammingLanguage.JAVA]:
    'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n    }\n}\n',
  [ProgrammingLanguage.PYTHON]:
    'def solve():\n    # Read from stdin and print result\n    pass\n\nif __name__ == "__main__":\n    solve()\n',
  [ProgrammingLanguage.CSHARP]:
    'using System;\n\npublic class Program {\n    public static void Main(string[] args) {\n        // Read from Console.ReadLine()\n    }\n}\n',
};

const LANG_DISPLAY: Record<ProgrammingLanguage, string> = {
  [ProgrammingLanguage.PYTHON]: 'Python 3',
  [ProgrammingLanguage.JAVA]: 'Java 17/21',
  [ProgrammingLanguage.CSHARP]: 'C# (.NET)',
};

export interface MonacoCodeWorkspaceHandle {
  submitCode: () => Promise<CodeExecutionResultDTO | null>;
}

export interface MonacoCodeWorkspaceProps {
  attemptId: string;
  question: SanitizedQuestionDTO;
  roundType?: RoundType;
  initialLanguage?: ProgrammingLanguage;
  initialCode?: string;
  lockLanguage?: boolean;
  variant?: 'card' | 'split';
  borderless?: boolean;
  onCodeChange?: (code: string, language: ProgrammingLanguage) => void;
  onExecutionComplete?: (result: CodeExecutionResultDTO, isSubmit: boolean) => void;
}

export const MonacoCodeWorkspace = forwardRef<
  MonacoCodeWorkspaceHandle,
  MonacoCodeWorkspaceProps
>(function MonacoCodeWorkspace(
  {
    attemptId,
    question,
    roundType,
    initialLanguage,
    initialCode,
    lockLanguage = false,
    variant = 'card',
    borderless = false,
    onCodeChange,
    onExecutionComplete,
  },
  ref
) {
  const { resolvedTheme } = useTheme();
  const { pushToast } = useToast();

  const candidateLang =
    initialLanguage ?? (question.language as ProgrammingLanguage | undefined);
  const startLang =
    candidateLang && Object.values(ProgrammingLanguage).includes(candidateLang)
      ? candidateLang
      : ProgrammingLanguage.PYTHON;

  const [language, setLanguage] = useState<ProgrammingLanguage>(startLang);
  const [code, setCode] = useState<string>(
    initialCode ??
      question.buggyCode ??
      question.starterCodeByLang?.[startLang] ??
      DEFAULT_STARTER[startLang]
  );
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pyodideState, setPyodideState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [execResult, setExecResult] = useState<CodeExecutionResultDTO | null>(null);

  // HackerRank console tabs & custom stdin
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [consoleTab, setConsoleTab] = useState<'testcase' | 'result'>('testcase');
  const [useCustomInput, setUseCustomInput] = useState(false);
  const [customStdin, setCustomStdin] = useState<string>(
    question.sampleCases?.[0]?.input ?? ''
  );
  const [selectedSampleIdx, setSelectedSampleIdx] = useState(0);
  const [selectedResultCaseIdx, setSelectedResultCaseIdx] = useState(0);

  const sampleCases = useMemo(() => question.sampleCases ?? [], [question.sampleCases]);

  useEffect(() => {
    if (language !== ProgrammingLanguage.PYTHON) return;
    let active = true;
    setPyodideState((prev) => (prev === 'ready' ? 'ready' : 'loading'));
    browserCompiler
      .warmPyodide()
      .then(() => {
        if (active) setPyodideState('ready');
      })
      .catch(() => {
        if (active) setPyodideState('error');
      });
    return () => {
      active = false;
    };
  }, [language]);

  const handleLanguageChange = (nextLang: ProgrammingLanguage) => {
    setLanguage(nextLang);
    const nextCode = question.starterCodeByLang?.[nextLang] ?? DEFAULT_STARTER[nextLang];
    setCode(nextCode);
    onCodeChange?.(nextCode, nextLang);
  };

  const handleResetCode = () => {
    const template =
      question.buggyCode ??
      question.starterCodeByLang?.[language] ??
      DEFAULT_STARTER[language];
    setCode(template);
    onCodeChange?.(template, language);
    pushToast('Editor reset to starter code', 'info');
  };

  const handleRun = async () => {
    setRunning(true);
    setConsoleOpen(true);
    const activeCustom = useCustomInput ? customStdin : undefined;

    try {
      if (language === ProgrammingLanguage.PYTHON) {
        const runCases =
          activeCustom !== undefined
            ? [{ input: activeCustom, expectedOutput: '' }]
            : sampleCases.length > 0
              ? sampleCases.map((c) => ({ input: c.input, expectedOutput: c.expectedOutput }))
              : [{ input: '', expectedOutput: '' }];
        try {
          const pyRes = await browserCompiler.runSample({
            language: ProgrammingLanguage.PYTHON,
            code,
            cases: runCases,
            timeLimitMs: question.timeLimitMs ?? 2000,
            maxMarks: question.marks || 10,
          });
          setPyodideState('ready');
          if (activeCustom !== undefined || sampleCases.length === 0) {
            pyRes.isCustomInput = true;
          }
          setExecResult(pyRes);
          setSelectedResultCaseIdx(0);
          setConsoleTab('result');
          onExecutionComplete?.(pyRes, false);
          if (roundType === RoundType.AI_CODING) {
            aiCodingService
              .logEvent(attemptId, {
                questionId: question.id,
                type: 'RUN',
                codeSnapshot: code,
                language,
                content: pyRes.compileError
                  ? 'Sample Run Compile Error'
                  : `Browser Sample Run: ${pyRes.passedCount}/${pyRes.totalCount} passed`,
                passedCount: pyRes.passedCount,
                totalCount: pyRes.totalCount,
              })
              .catch(() => undefined);
          }
          return;
        } catch {
          setPyodideState('error');
          // Fall through cleanly to backend Python runner when Pyodide assets are blocked offline
        }
      }

      const res = await attemptService.runCode(attemptId, {
        questionId: question.id,
        language,
        code,
        ...(activeCustom !== undefined ? { customInput: activeCustom } : {}),
      });
      setExecResult(res);
      setSelectedResultCaseIdx(0);
      setConsoleTab('result');
      onExecutionComplete?.(res, false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Execution failed', 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleSubmitCode = useCallback(async (): Promise<CodeExecutionResultDTO | null> => {
    setSubmitting(true);
    setConsoleOpen(true);
    try {
      // All graded submissions (including Python) execute server-side so hidden tests and scoring stay tamper-proof.
      const res = await attemptService.submitCode(attemptId, {
        questionId: question.id,
        language,
        code,
      });
      setExecResult(res);
      setSelectedResultCaseIdx(0);
      setConsoleTab('result');
      onExecutionComplete?.(res, true);
      pushToast(
        `Passed ${res.passedCount}/${res.totalCount} test cases (Score: ${res.scoreAwarded})`,
        res.passedCount === res.totalCount ? 'success' : 'info'
      );
      return res;
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Submission failed', 'error');
      return null;
    } finally {
      setSubmitting(false);
    }
  }, [attemptId, question.id, language, code, onExecutionComplete, pushToast]);

  useImperativeHandle(
    ref,
    () => ({
      submitCode: handleSubmitCode,
    }),
    [handleSubmitCode]
  );

  const isSplit = variant === 'split';
  const activeResultCase =
    execResult?.cases[selectedResultCaseIdx] ?? execResult?.cases[0] ?? null;

  return (
    <Card
      className={cn(
        'flex flex-col overflow-hidden p-0',
        isSplit ? 'h-full border-zinc-200/90 dark:border-zinc-800' : '',
        borderless && 'rounded-none border-0 shadow-none'
      )}
    >
      {/* HackerRank Top Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 bg-zinc-50 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="flex flex-wrap items-center gap-2.5">
          {lockLanguage ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200">
              <Lock className="h-3 w-3 text-amber-500" />
              {LANG_DISPLAY[language] ?? language.toUpperCase()}
            </span>
          ) : (
            <Select
              aria-label="Programming language"
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value as ProgrammingLanguage)}
              className="w-40 py-1 text-xs font-semibold"
            >
              <option value={ProgrammingLanguage.PYTHON}>Python 3</option>
              <option value={ProgrammingLanguage.JAVA}>Java 17/21</option>
              <option value={ProgrammingLanguage.CSHARP}>C# (.NET)</option>
            </Select>
          )}
          <span className="hidden font-mono text-[11px] text-zinc-500 sm:inline">
            TL: {question.timeLimitMs ?? 2000}ms · ML: {question.memoryLimitMb ?? 256}MB
          </span>
          {language === ProgrammingLanguage.PYTHON && (
            <Badge
              tone={
                pyodideState === 'ready'
                  ? 'success'
                  : pyodideState === 'error'
                    ? 'danger'
                    : 'info'
              }
              className="gap-1 font-mono text-[10px]"
            >
              <Globe className="h-3 w-3" />
              {pyodideState === 'ready'
                ? 'Pyodide (Browser Engine)'
                : pyodideState === 'error'
                  ? 'Pyodide Unavailable'
                  : 'Loading Pyodide...'}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Reset code to initial template"
            onClick={handleResetCode}
            title="Reset code to initial template"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={running}
            onClick={handleRun}
            className="text-xs font-semibold"
          >
            <Play className="h-3.5 w-3.5" />
            {useCustomInput ? 'Run Custom' : 'Run Code'}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={submitting}
            onClick={handleSubmitCode}
            className="text-xs font-semibold"
          >
            <Send className="h-3.5 w-3.5" />
            Submit Code
          </Button>
        </div>
      </div>

      {/* Monaco Editor Surface */}
      <div className={cn('w-full', isSplit ? 'min-h-[300px] flex-1' : 'h-[400px]')}>
        <MonacoEditor
          height="100%"
          language={MONACO_LANG_MAP[language]}
          theme={resolvedTheme === 'dark' ? 'vs-dark' : 'light'}
          value={code}
          onChange={(val) => {
            const next = val ?? '';
            setCode(next);
            onCodeChange?.(next, language);
          }}
          options={{
            minimap: { enabled: false },
            fontSize: 14,
            lineNumbersMinChars: 3,
            padding: { top: 10, bottom: 10 },
            scrollBeyondLastLine: false,
            automaticLayout: true,
          }}
        />
      </div>

      {/* HackerRank Bottom Testcase & Result Console Dock */}
      <div className="border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setConsoleTab('testcase');
                setConsoleOpen(true);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors',
                consoleTab === 'testcase' && consoleOpen
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
              )}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Testcase
            </button>
            <button
              type="button"
              onClick={() => {
                setConsoleTab('result');
                setConsoleOpen(true);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors',
                consoleTab === 'result' && consoleOpen
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
              )}
            >
              <Terminal className="h-3.5 w-3.5" />
              Test Result
              {execResult && (
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    execResult.compileError
                      ? 'bg-rose-500'
                      : execResult.isCustomInput
                        ? 'bg-blue-500'
                        : execResult.passedCount === execResult.totalCount
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                  )}
                />
              )}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={useCustomInput}
                onChange={(e) => {
                  setUseCustomInput(e.target.checked);
                  if (e.target.checked) {
                    setConsoleTab('testcase');
                    setConsoleOpen(true);
                  }
                }}
                className="h-3.5 w-3.5 rounded accent-emerald-600"
              />
              Test against custom input
            </label>

            <button
              type="button"
              onClick={() => setConsoleOpen((o) => !o)}
              aria-label="Toggle console panel"
              className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
            >
              {consoleOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronUp className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {consoleOpen && (
          <div className="max-h-60 overflow-y-auto border-t border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
            {consoleTab === 'testcase' ? (
              useCustomInput ? (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Custom Standard Input (stdin)
                  </p>
                  <textarea
                    rows={3}
                    value={customStdin}
                    onChange={(e) => setCustomStdin(e.target.value)}
                    placeholder="Enter custom input lines sent to stdin when you click Run Custom..."
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 font-mono text-xs text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
              ) : sampleCases.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No predefined sample cases on this question. Check &quot;Test against custom input&quot; or click Run Code to see stdout.
                </p>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {sampleCases.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedSampleIdx(idx)}
                        className={cn(
                          'rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition-colors',
                          selectedSampleIdx === idx
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900'
                        )}
                      >
                        Sample Case {idx}
                      </button>
                    ))}
                  </div>
                  {sampleCases[selectedSampleIdx] && (
                    <div className="grid gap-2.5 font-mono text-xs sm:grid-cols-2">
                      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                        <p className="mb-1 text-[10px] font-bold uppercase text-zinc-500">Input</p>
                        <pre className="whitespace-pre-wrap break-words">
                          {sampleCases[selectedSampleIdx].input || '(empty)'}
                        </pre>
                      </div>
                      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                        <p className="mb-1 text-[10px] font-bold uppercase text-zinc-500">
                          Expected Output
                        </p>
                        <pre className="whitespace-pre-wrap break-words">
                          {sampleCases[selectedSampleIdx].expectedOutput}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              )
            ) : !execResult ? (
              <p className="text-xs text-zinc-500">
                Click <strong>Run Code</strong> to test against sample cases or{' '}
                <strong>Submit Code</strong> to evaluate hidden test cases.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      tone={
                        execResult.compileError
                          ? 'danger'
                          : execResult.isCustomInput
                            ? 'info'
                            : execResult.passedCount === execResult.totalCount
                              ? 'success'
                              : 'warning'
                      }
                    >
                      {execResult.compileError
                        ? 'Compilation Error'
                        : execResult.isCustomInput
                          ? 'Custom Stdin Output'
                          : execResult.passedCount === execResult.totalCount
                            ? `Accepted · ${execResult.passedCount}/${execResult.totalCount} Passed`
                            : `${execResult.passedCount} / ${execResult.totalCount} Passed`}
                    </Badge>
                    {!execResult.isCustomInput && (
                      <Badge tone="info">Score: {execResult.scoreAwarded}</Badge>
                    )}
                    {execResult.plagiarismFlagged && (
                      <Badge tone="danger" className="gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        Similarity {execResult.plagiarismSimilarityPct}% Flagged
                      </Badge>
                    )}
                  </div>

                  {execResult.executionMode && (
                    <Badge
                      tone={
                        execResult.executionMode === 'browser-pyodide'
                          ? 'info'
                          : execResult.executionMode.startsWith('browser-')
                            ? 'warning'
                            : 'neutral'
                      }
                      className="gap-1 font-mono text-[10px]"
                    >
                      {execResult.executionMode.startsWith('browser-') ? (
                        <Globe className="h-3 w-3" />
                      ) : (
                        <Cpu className="h-3 w-3" />
                      )}
                      {execResult.executionMode === 'browser-pyodide'
                        ? 'Pyodide (Browser Engine)'
                        : execResult.executionMode.startsWith('browser-')
                          ? `Fallback · ${execResult.runnerName ?? execResult.executionMode}`
                          : `Backend · ${execResult.runnerName ?? 'runner'}`}
                    </Badge>
                  )}
                </div>

                {execResult.compileError ? (
                  <pre className="overflow-x-auto rounded-lg bg-rose-950 p-3 font-mono text-xs text-rose-100">
                    {execResult.compileError}
                  </pre>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {execResult.cases.map((tc, idx) => (
                        <button
                          key={tc.caseIndex}
                          type="button"
                          onClick={() => setSelectedResultCaseIdx(idx)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition-colors',
                            selectedResultCaseIdx === idx
                              ? 'border-blue-500 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                              : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900'
                          )}
                        >
                          {execResult.isCustomInput ? (
                            <Terminal className="h-3 w-3 text-blue-500" />
                          ) : tc.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />
                          )}
                          <span>
                            {execResult.isCustomInput
                              ? 'Custom Run'
                              : tc.isHidden
                                ? `Hidden #${tc.caseIndex + 1}`
                                : `Case ${tc.caseIndex}`}
                          </span>
                          <span className="text-[10px] opacity-65">{tc.durationMs}ms</span>
                        </button>
                      ))}
                    </div>

                    {activeResultCase &&
                      (activeResultCase.isHidden ? (
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                          {activeResultCase.passed
                            ? `Hidden test case #${activeResultCase.caseIndex + 1} passed in ${activeResultCase.durationMs}ms.`
                            : activeResultCase.timedOut
                              ? `Hidden test case #${activeResultCase.caseIndex + 1} exceeded the time limit.`
                              : `Hidden test case #${activeResultCase.caseIndex + 1} produced incorrect output.`}
                        </div>
                      ) : (
                        <div className="space-y-2 font-mono text-xs">
                          <div
                            className={cn(
                              'grid gap-2',
                              execResult.isCustomInput ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
                            )}
                          >
                            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                              <p className="mb-1 text-[10px] font-bold uppercase text-zinc-500">
                                Input (stdin)
                              </p>
                              <pre className="whitespace-pre-wrap break-words">
                                {activeResultCase.input || '(empty)'}
                              </pre>
                            </div>
                            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                              <p className="mb-1 text-[10px] font-bold uppercase text-zinc-500">
                                Your Output (stdout)
                              </p>
                              <pre className="whitespace-pre-wrap break-words">
                                {activeResultCase.actualOutput || '(empty)'}
                              </pre>
                            </div>
                            {!execResult.isCustomInput && (
                              <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                                <p className="mb-1 text-[10px] font-bold uppercase text-zinc-500">
                                  Expected Output
                                </p>
                                <pre className="whitespace-pre-wrap break-words">
                                  {activeResultCase.expectedOutput}
                                </pre>
                              </div>
                            )}
                          </div>
                          {activeResultCase.stderr && (
                            <div className="rounded-lg border border-rose-300/60 bg-rose-950 p-2.5 text-rose-100">
                              <p className="mb-1 text-[10px] font-bold uppercase text-rose-300">
                                Runtime Error / Stderr
                              </p>
                              <pre className="whitespace-pre-wrap break-words">
                                {activeResultCase.stderr}
                              </pre>
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
});
