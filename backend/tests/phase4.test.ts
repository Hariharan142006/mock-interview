import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  DifficultyLevel,
  PortalType,
  ProgrammingLanguage,
  QuestionSubType,
  RoundType,
  UserRole,
} from '@mock/types';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { compilerService } from '../src/services/compiler.service';
import { clearTestDb, startTestDb, TestDbContext } from './test-db';

describe('Phase 4: Custom Docker Compiler, Coding (R3B) & Debugging (R4)', () => {
  let dbCtx: TestDbContext;
  const app = createApp();
  let student1Token = '';
  let student2Token = '';

  beforeAll(async () => {
    dbCtx = await startTestDb();
  });

  afterAll(async () => {
    await dbCtx.stop();
  });

  afterEach(() => {
    compilerService.resetExecutor();
  });

  beforeEach(async () => {
    await clearTestDb();

    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    const org = await prisma.organization.create({
      data: { name: 'Test Org', code: 'TO' },
    });
    const dept = await prisma.department.create({
      data: { orgId: org.id, name: 'CSE', code: 'CSE' },
    });
    const batch = await prisma.batch.create({
      data: {
        orgId: org.id,
        departmentId: dept.id,
        name: 'CSE-1',
        academicYear: '2026',
      },
    });

    await prisma.user.createMany({
      data: [
        {
          name: 'Student A',
          email: 'sa@to.edu',
          passwordHash,
          role: UserRole.STUDENT,
          orgId: org.id,
          departmentId: dept.id,
          batchId: batch.id,
        },
        {
          name: 'Student B',
          email: 'sb@to.edu',
          passwordHash,
          role: UserRole.STUDENT,
          orgId: org.id,
          departmentId: dept.id,
          batchId: batch.id,
        },
      ],
    });

    const l1 = await request(app).post('/api/v1/auth/login').send({
      email: 'sa@to.edu',
      password: 'TestPass123!',
      portal: PortalType.CANDIDATE,
    });
    student1Token = l1.body.data.tokens.accessToken;

    const l2 = await request(app).post('/api/v1/auth/login').send({
      email: 'sb@to.edu',
      password: 'TestPass123!',
      portal: PortalType.CANDIDATE,
    });
    student2Token = l2.body.data.tokens.accessToken;
  });

  it('runs sample cases, submits hidden cases with partial score, and flags plagiarism via SimHash', async () => {
    await prisma.question.create({
      data: {
        questionGroupId: 'code-sum-1',
        version: 1,
        isLatest: true,
        roundType: RoundType.TECHNICAL,
        subType: QuestionSubType.CODING,
        title: 'Sum Two Numbers',
        prompt: 'Read two integers and print their sum.',
        difficulty: DifficultyLevel.EASY,
        marks: 10,
        sampleCases: [{ input: '2 3', expectedOutput: '5', isHidden: false }],
        hiddenCases: [{ input: '10 20', expectedOutput: '30', isHidden: true }],
        complexityNotes: 'O(1) time and O(1) space',
      },
    });

    compilerService.setExecutor(async ({ code, cases }) => ({
      compileError: null,
      results: cases.map((c) => {
        const [a, b] = c.input.split(' ').map(Number);
        // Simulate partial pass when code contains "buggy"
        const out = code.includes('partial') && c.isHidden ? '999' : String(a + b);
        return { stdout: `${out}\n`, stderr: '', exitCode: 0, timedOut: false, durationMs: 12 };
      }),
    }));

    const start1 = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ roundType: RoundType.TECHNICAL });
    expect(start1.status).toBe(201);
    const attempt1Id = start1.body.data.id;
    const qId = start1.body.data.questions[0].id;

    // Run executes sample cases only
    const runRes = await request(app)
      .post(`/api/v1/attempts/${attempt1Id}/code/run`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        questionId: qId,
        language: ProgrammingLanguage.PYTHON,
        code: 'a, b = map(int, input().split())\nprint(a + b)',
      });
    expect(runRes.status).toBe(200);
    expect(runRes.body.data.cases).toHaveLength(1);
    expect(runRes.body.data.passedCount).toBe(1);

    // Submit executes sample + hidden (partial pass test: 1/2 -> 5 marks)
    const submitPartialRes = await request(app)
      .post(`/api/v1/attempts/${attempt1Id}/code/submit`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        questionId: qId,
        language: ProgrammingLanguage.PYTHON,
        code: '# partial\na, b = map(int, input().split())\nprint(a + b)',
      });
    expect(submitPartialRes.status).toBe(200);
    expect(submitPartialRes.body.data.totalCount).toBe(2);
    expect(submitPartialRes.body.data.passedCount).toBe(1);
    expect(submitPartialRes.body.data.scoreAwarded).toBe(5);
    // Hidden test case input/expectedOutput must NOT be leaked
    const hiddenOutcome = submitPartialRes.body.data.cases.find(
      (c: { isHidden: boolean }) => c.isHidden
    );
    expect(hiddenOutcome.input).toBeUndefined();
    expect(hiddenOutcome.expectedOutput).toBeUndefined();

    // Student 2 submits near-identical code -> SimHash plagiarism flagged!
    const start2 = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${student2Token}`)
      .send({ roundType: RoundType.TECHNICAL });
    const attempt2Id = start2.body.data.id;

    const submit2Res = await request(app)
      .post(`/api/v1/attempts/${attempt2Id}/code/submit`)
      .set('Authorization', `Bearer ${student2Token}`)
      .send({
        questionId: qId,
        language: ProgrammingLanguage.PYTHON,
        code: '# partial\na, b = map(int, input().split())\nprint(a + b)',
      });
    expect(submit2Res.status).toBe(200);
    expect(submit2Res.body.data.plagiarismFlagged).toBe(true);
    expect(submit2Res.body.data.plagiarismSimilarityPct).toBeGreaterThanOrEqual(85);
  });

  it('supports Round 4 debugging hints, hint penalties, and diff metadata in results', async () => {
    const buggy = 'def solve(n):\n    return n - 1\nprint(solve(int(input())))';
    await prisma.question.create({
      data: {
        questionGroupId: 'debug-1',
        version: 1,
        isLatest: true,
        roundType: RoundType.DEBUGGING,
        subType: QuestionSubType.DEBUGGING,
        title: 'Fix Off-By-One Bug',
        prompt: 'Print n + 1 instead of n - 1.',
        difficulty: DifficultyLevel.EASY,
        language: ProgrammingLanguage.PYTHON,
        buggyCode: buggy,
        marks: 10,
        sampleCases: [{ input: '5', expectedOutput: '6', isHidden: false }],
        hiddenCases: [{ input: '10', expectedOutput: '11', isHidden: true }],
        hints: [
          { text: 'Check the arithmetic operator in solve()', penalty: 2 },
          { text: 'Replace - with +', penalty: 3 },
        ],
      },
    });

    compilerService.setExecutor(async ({ cases }) => ({
      compileError: null,
      results: cases.map((c) => ({
        stdout: `${Number(c.input) + 1}\n`,
        stderr: '',
        exitCode: 0,
        timedOut: false,
        durationMs: 8,
      })),
    }));

    const startRes = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ roundType: RoundType.DEBUGGING });
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.data.id;
    const qId = startRes.body.data.questions[0].id;

    // Unlock first hint (penalty 2)
    const hintRes = await request(app)
      .post(`/api/v1/attempts/${attemptId}/debug/hint`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ questionId: qId });
    expect(hintRes.status).toBe(200);
    expect(hintRes.body.data.penalty).toBe(2);
    expect(hintRes.body.data.remainingHints).toBe(1);

    const fixed = 'def solve(n):\n    return n + 1\nprint(solve(int(input())))';
    const submitCodeRes = await request(app)
      .post(`/api/v1/attempts/${attemptId}/code/submit`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        questionId: qId,
        language: ProgrammingLanguage.PYTHON,
        code: fixed,
      });
    expect(submitCodeRes.status).toBe(200);
    // 10 max marks - 2 hint penalty = 8
    expect(submitCodeRes.body.data.scoreAwarded).toBe(8);

    const finishRes = await request(app)
      .post(`/api/v1/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(finishRes.status).toBe(200);
    expect(finishRes.body.data.finalScore).toBe(8);

    const resultRes = await request(app)
      .get(`/api/v1/attempts/${attemptId}/result`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(resultRes.status).toBe(200);
    expect(resultRes.body.data.reviews[0].originalBuggyCode).toBe(buggy);
    expect(resultRes.body.data.reviews[0].submittedCode).toBe(fixed);
  });

  it(
    'executes real backend javaRunner and csharpRunner, rejects removed C/C++/JS languages, and handles Python runner availability cleanly',
    async () => {
      compilerService.resetExecutor();

      await prisma.question.create({
        data: {
          questionGroupId: 'native-runners-1',
          version: 1,
          isLatest: true,
          roundType: RoundType.TECHNICAL,
          subType: QuestionSubType.CODING,
          title: 'Echo Line',
          prompt: 'Read one line from stdin and print it in uppercase.',
          difficulty: DifficultyLevel.EASY,
          marks: 10,
          timeLimitMs: 4000,
          sampleCases: [{ input: 'hello', expectedOutput: 'HELLO', isHidden: false }],
          hiddenCases: [{ input: 'world', expectedOutput: 'WORLD', isHidden: true }],
        },
      });

      const startRes = await request(app)
        .post('/api/v1/attempts/start')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ roundType: RoundType.TECHNICAL });
      expect(startRes.status).toBe(201);
      const attemptId = startRes.body.data.id;
      const qId = startRes.body.data.questions[0].id;

      // 1. Removed languages (C, C++, JavaScript) must be rejected cleanly with 400 VALIDATION_ERROR
      for (const removedLang of ['c', 'cpp', 'js']) {
        const rejectedRes = await request(app)
          .post(`/api/v1/attempts/${attemptId}/code/submit`)
          .set('Authorization', `Bearer ${student1Token}`)
          .send({
            questionId: qId,
            language: removedLang,
            code: '// removed language',
          });
        expect(rejectedRes.status).toBe(400);
        expect(rejectedRes.body.code).toBe('VALIDATION_ERROR');
      }

      // 2. Real Java runner (javaRunner) on backend
      const javaRun = await request(app)
        .post(`/api/v1/attempts/${attemptId}/code/run`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          questionId: qId,
          language: ProgrammingLanguage.JAVA,
          code: 'import java.util.*; public class Main { public static void main(String[] a) { Scanner s = new Scanner(System.in); System.out.println(s.nextLine().trim().toUpperCase()); } }',
        });
      expect(javaRun.status).toBe(200);
      expect(javaRun.body.data.runnerName).toBe('javaRunner');
      expect(javaRun.body.data.passedCount).toBe(1);

      // 3. Real C# / .NET runner (csharpRunner) on backend
      const csRun = await request(app)
        .post(`/api/v1/attempts/${attemptId}/code/run`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          questionId: qId,
          language: ProgrammingLanguage.CSHARP,
          code: 'using System; public class Program { public static void Main() { var s = Console.ReadLine() ?? ""; Console.WriteLine(s.Trim().ToUpper()); } }',
        });
      expect(csRun.status).toBe(200);
      expect(csRun.body.data.runnerName).toBe('csharpRunner');
      expect(csRun.body.data.passedCount).toBe(1);

      // 3b. Custom Stdin Execution on Run Code (Java)
      const customRun = await request(app)
        .post(`/api/v1/attempts/${attemptId}/code/run`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          questionId: qId,
          language: ProgrammingLanguage.JAVA,
          code: 'import java.util.*; public class Main { public static void main(String[] a) { Scanner s = new Scanner(System.in); System.out.println(s.nextLine().trim().toUpperCase()); } }',
          customInput: 'hackerrank split view',
        });
      expect(customRun.status).toBe(200);
      expect(customRun.body.data.isCustomInput).toBe(true);
      expect(customRun.body.data.cases[0].actualOutput.trim()).toBe('HACKERRANK SPLIT VIEW');

      // 4. Compile error reported cleanly by javaRunner (200 with compileError, NOT 503)
      const javaSyntaxErr = await request(app)
        .post(`/api/v1/attempts/${attemptId}/code/run`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          questionId: qId,
          language: ProgrammingLanguage.JAVA,
          code: 'public class Main { broken syntax }',
        });
      expect(javaSyntaxErr.status).toBe(200);
      expect(javaSyntaxErr.body.data.compileError).toBeTruthy();
      expect(javaSyntaxErr.body.data.runnerName).toBe('javaRunner');

      // 5. Python runner: runs cleanly if Python installed locally, or emits 503 RUNNER_UNAVAILABLE
      // so the frontend can seamlessly trigger Pyodide WebAssembly on Run Sample
      const pyRun = await request(app)
        .post(`/api/v1/attempts/${attemptId}/code/run`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          questionId: qId,
          language: ProgrammingLanguage.PYTHON,
          code: 'print(input().strip().upper())',
        });
      expect([200, 503]).toContain(pyRun.status);
      if (pyRun.status === 200) {
        expect(pyRun.body.data.runnerName).toBe('pythonRunner');
        expect(pyRun.body.data.passedCount).toBe(1);
      } else {
        expect(pyRun.body.code).toBe('RUNNER_UNAVAILABLE');
      }

      // 6. Client-side hidden-input & grading endpoints must remain blocked (prevent score forgery)
      const inputsRes = await request(app)
        .post(`/api/v1/attempts/${attemptId}/code/browser-inputs`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ questionId: qId });
      expect(inputsRes.status).toBe(403);
      expect(inputsRes.body.code).toBe('CLIENT_GRADING_DISABLED');

      const pySubmitRes = await request(app)
        .post(`/api/v1/attempts/${attemptId}/code/browser-submit`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          questionId: qId,
          language: ProgrammingLanguage.PYTHON,
          code: '# forged comment',
          execution: {
            compileError: null,
            results: [
              { stdout: 'HELLO\n', stderr: '', exitCode: 0, timedOut: false, durationMs: 4 },
              { stdout: 'WORLD\n', stderr: '', exitCode: 0, timedOut: false, durationMs: 3 },
            ],
          },
        });
      expect(pySubmitRes.status).toBe(403);
      expect(pySubmitRes.body.code).toBe('CLIENT_GRADING_DISABLED');

      // 7. Native runner must NOT leak process secrets (e.g. JWT_ACCESS_SECRET / DATABASE_URL)
      const secretProbe = await request(app)
        .post(`/api/v1/attempts/${attemptId}/code/run`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          questionId: qId,
          language: ProgrammingLanguage.JAVA,
          code: 'public class Main { public static void main(String[] a) { System.out.println((System.getenv("JWT_ACCESS_SECRET") == null ? "null" : "LEAK") + "|" + (System.getenv("DATABASE_URL") == null ? "null" : "LEAK")); } }',
          customInput: '',
        });
      expect(secretProbe.status).toBe(200);
      expect(secretProbe.body.data.cases[0].actualOutput.trim()).toBe('null|null');
    },
    90_000
  );
});
