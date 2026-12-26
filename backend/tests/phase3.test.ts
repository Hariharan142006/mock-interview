import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AssignmentMode,
  AttemptStatus,
  DifficultyLevel,
  PortalType,
  QuestionSubType,
  RoundType,
  UserRole,
} from '@mock/types';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { attemptsService } from '../src/modules/attempts/attempts.service';
import { clearTestDb, startTestDb, TestDbContext } from './test-db';

describe('Phase 3: Aptitude & Technical MCQ End-to-End', () => {
  let dbCtx: TestDbContext;
  const app = createApp();
  let facultyToken = '';
  let studentToken = '';
  let batchId = '';

  beforeAll(async () => {
    dbCtx = await startTestDb();
  });

  afterAll(async () => {
    await dbCtx.stop();
  });

  beforeEach(async () => {
    await clearTestDb();

    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    const org = await prisma.organization.create({
      data: { name: 'Test College', code: 'TC' },
    });
    const dept = await prisma.department.create({
      data: { orgId: org.id, name: 'CSE', code: 'CSE' },
    });

    const faculty = await prisma.user.create({
      data: {
        name: 'Faculty One',
        email: 'faculty@tc.edu',
        passwordHash,
        role: UserRole.FACULTY,
        orgId: org.id,
        departmentId: dept.id,
      },
    });

    const batch = await prisma.batch.create({
      data: {
        orgId: org.id,
        departmentId: dept.id,
        name: 'CSE-A',
        academicYear: '2026',
        facultyIds: [faculty.id],
      },
    });
    batchId = batch.id;

    await prisma.user.create({
      data: {
        name: 'Student One',
        email: 'student1@tc.edu',
        passwordHash,
        role: UserRole.STUDENT,
        orgId: org.id,
        departmentId: dept.id,
        batchId: batch.id,
      },
    });

    const fLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'faculty@tc.edu',
      password: 'TestPass123!',
      portal: PortalType.CANDIDATE,
    });
    facultyToken = fLogin.body.data.tokens.accessToken;

    const sLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'student1@tc.edu',
      password: 'TestPass123!',
      portal: PortalType.CANDIDATE,
    });
    studentToken = sLogin.body.data.tokens.accessToken;

    // Seed Aptitude questions (Round 6) across QUANT & LOGICAL
    await prisma.question.createMany({
      data: [
        {
          questionGroupId: 'q-quant-1',
          version: 1,
          isLatest: true,
          roundType: RoundType.APTITUDE,
          subType: QuestionSubType.APTITUDE,
          title: 'Quant 1',
          prompt: '10 + 15 = ?',
          section: 'QUANT',
          difficulty: DifficultyLevel.EASY,
          options: ['20', '25', '30', '35'],
          correctOptionIndex: 1,
          marks: 2,
          negativeMarks: 0.5,
        },
        {
          questionGroupId: 'q-logic-1',
          version: 1,
          isLatest: true,
          roundType: RoundType.APTITUDE,
          subType: QuestionSubType.APTITUDE,
          title: 'Logical 1',
          prompt: 'Next in sequence 2, 4, 8, ?',
          section: 'LOGICAL',
          difficulty: DifficultyLevel.EASY,
          options: ['12', '14', '16', '18'],
          correctOptionIndex: 2,
          marks: 2,
          negativeMarks: 0.5,
        },
      ],
    });
  });

  it('runs Aptitude test end-to-end: assign -> start -> autosave -> resume -> submit -> result', async () => {
    const startWindow = new Date(Date.now() - 60_000).toISOString();
    const endWindow = new Date(Date.now() + 3_600_000).toISOString();

    const assignRes = await request(app)
      .post('/api/v1/assignments/faculty')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        title: 'Mid-Term Aptitude Drive',
        mode: AssignmentMode.SINGLE,
        roundType: RoundType.APTITUDE,
        batchId,
        startWindow,
        endWindow,
        attemptLimit: 2,
      });
    expect(assignRes.status).toBe(201);
    const assignmentId = assignRes.body.data.id;

    const studentAssignments = await request(app)
      .get('/api/v1/assignments/student')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentAssignments.status).toBe(200);
    expect(studentAssignments.body.data).toHaveLength(1);

    const startRes = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ assignmentId });
    expect(startRes.status).toBe(201);

    const attempt = startRes.body.data;
    expect(attempt.questions).toHaveLength(2);
    // Answer keys must be stripped
    expect(attempt.questions[0].correctOptionIndex).toBeUndefined();

    const qQuant = attempt.questions.find((q: { section: string }) => q.section === 'QUANT');
    const qLogic = attempt.questions.find((q: { section: string }) => q.section === 'LOGICAL');

    // Autosave 1 correct (QUANT -> +2) and 1 wrong (LOGICAL -> -0.5)
    const saveRes = await request(app)
      .put(`/api/v1/attempts/${attempt.id}/autosave`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [
          { questionId: qQuant.id, selectedOptionIndex: 1, timeSpentSec: 20, visited: true },
          { questionId: qLogic.id, selectedOptionIndex: 0, timeSpentSec: 30, visited: true },
        ],
      });
    expect(saveRes.status).toBe(200);

    // Simulate reconnect: starting again returns the active attempt with saved answers
    const resumeRes = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ assignmentId });
    expect(resumeRes.status).toBe(201);
    expect(resumeRes.body.data.id).toBe(attempt.id);

    const submitRes = await request(app)
      .post(`/api/v1/attempts/${attempt.id}/submit`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe(AttemptStatus.EVALUATED);
    expect(submitRes.body.data.finalScore).toBe(1.5);
    expect(submitRes.body.data.metrics.accuracyPct).toBe(50);
    expect(submitRes.body.data.metrics.avgTimePerQuestionSec).toBe(25);
    expect(submitRes.body.data.metrics.batchPercentile).toBe(100);

    const resultRes = await request(app)
      .get(`/api/v1/attempts/${attempt.id}/result`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(resultRes.status).toBe(200);
    expect(resultRes.body.data.reviews).toHaveLength(2);
  });

  it('auto-submits expired attempts and blocks late autosaves', async () => {
    const startRes = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ roundType: RoundType.APTITUDE });
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.data.id;
    const qId = startRes.body.data.questions[0].id;

    await request(app)
      .put(`/api/v1/attempts/${attemptId}/autosave`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [{ questionId: qId, selectedOptionIndex: 1, timeSpentSec: 12, visited: true }],
      });

    // Force server expiresAt into the past (> 5s grace)
    await prisma.roundAttempt.update({
      where: { id: attemptId },
      data: { expiresAt: new Date(Date.now() - 10_000) },
    });

    const lateSave = await request(app)
      .put(`/api/v1/attempts/${attemptId}/autosave`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [{ questionId: qId, selectedOptionIndex: 2, timeSpentSec: 20, visited: true }],
      });
    expect(lateSave.status).toBe(409);
    expect(lateSave.body.code).toBe('ATTEMPT_EXPIRED');

    // Verify expiry sweep also processes cleanly
    const swept = await attemptsService.sweepExpiredAttempts();
    expect(swept).toBe(0);

    const updated = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    expect(updated?.status).toBe(AttemptStatus.AUTO_SUBMITTED);
  });

  it('persists explicit null on Clear Response (F01) and scores cleared answers as 0', async () => {
    const startRes = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ roundType: RoundType.APTITUDE });
    expect(startRes.status).toBe(201);
    const attempt = startRes.body.data;
    const qQuant = attempt.questions.find((q: { section: string }) => q.section === 'QUANT');

    // Save correct option index 1 (+2 marks)
    await request(app)
      .put(`/api/v1/attempts/${attempt.id}/autosave`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [{ questionId: qQuant.id, selectedOptionIndex: 1, timeSpentSec: 10, visited: true }],
      });

    // Clear choice explicitly with null
    const clearRes = await request(app)
      .put(`/api/v1/attempts/${attempt.id}/autosave`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [{ questionId: qQuant.id, selectedOptionIndex: null, timeSpentSec: 12, visited: true }],
      });
    expect(clearRes.status).toBe(200);

    // Reload attempt -> selectedOptionIndex must stay undefined/unset
    const reloadRes = await request(app)
      .get(`/api/v1/attempts/${attempt.id}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(reloadRes.status).toBe(200);
    const reloadedQ = reloadRes.body.data.answers.find(
      (a: { questionId: string }) => a.questionId === qQuant.id
    );
    expect(reloadedQ.selectedOptionIndex).toBeUndefined();

    const submitRes = await request(app)
      .post(`/api/v1/attempts/${attempt.id}/submit`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.finalScore).toBe(0);
    expect(submitRes.body.data.metrics.attemptedCount).toBe(0);
  });

  it('handles concurrent starts (F03), parallel partial saves (F04), concurrent submits, and invalid answer inputs (F11)', async () => {
    const startWindow = new Date(Date.now() - 60_000).toISOString();
    const endWindow = new Date(Date.now() + 3_600_000).toISOString();

    const assignRes = await request(app)
      .post('/api/v1/assignments/faculty')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        title: 'Concurrency Integrity Drive',
        mode: AssignmentMode.SINGLE,
        roundType: RoundType.APTITUDE,
        batchId,
        startWindow,
        endWindow,
        attemptLimit: 1,
      });
    expect(assignRes.status).toBe(201);
    const assignmentId = assignRes.body.data.id;

    // F03: Concurrent start requests must yield one unique attempt numbered 1
    const [s1, s2, s3] = await Promise.all([
      request(app)
        .post('/api/v1/attempts/start')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ assignmentId }),
      request(app)
        .post('/api/v1/attempts/start')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ assignmentId }),
      request(app)
        .post('/api/v1/attempts/start')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ assignmentId }),
    ]);
    expect(s1.status).toBe(201);
    expect(s2.status).toBe(201);
    expect(s3.status).toBe(201);
    expect(s2.body.data.id).toBe(s1.body.data.id);
    expect(s3.body.data.id).toBe(s1.body.data.id);

    const dbCount = await prisma.roundAttempt.count({ where: { assignmentId } });
    expect(dbCount).toBe(1);

    const attempt = s1.body.data;
    const qQuant = attempt.questions.find((q: { section: string }) => q.section === 'QUANT');
    const qLogic = attempt.questions.find((q: { section: string }) => q.section === 'LOGICAL');

    // F11: Reject out-of-range option index, unknown questionId, and excessive timeSpentSec
    const badOpt = await request(app)
      .put(`/api/v1/attempts/${attempt.id}/autosave`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [{ questionId: qQuant.id, selectedOptionIndex: 4, timeSpentSec: 5, visited: true }],
      });
    expect(badOpt.status).toBe(400);
    expect(badOpt.body.code).toBe('INVALID_OPTION_INDEX');

    const badQ = await request(app)
      .put(`/api/v1/attempts/${attempt.id}/autosave`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [{ questionId: '507f1f77bcf86cd799439011', selectedOptionIndex: 0, timeSpentSec: 5, visited: true }],
      });
    expect(badQ.status).toBe(400);
    expect(badQ.body.code).toBe('INVALID_QUESTION_ID');

    const badTime = await request(app)
      .put(`/api/v1/attempts/${attempt.id}/autosave`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [{ questionId: qQuant.id, selectedOptionIndex: 1, timeSpentSec: 999999, visited: true }],
      });
    expect(badTime.status).toBe(400);

    // F04: Parallel saves for two distinct questions must BOTH survive (repeated 5 trials)
    for (let trial = 0; trial < 5; trial++) {
      const quantChoice = trial % 2 === 0 ? 0 : 1;
      const logicChoice = trial % 2 === 0 ? 1 : 2;
      const [p1, p2] = await Promise.all([
        request(app)
          .put(`/api/v1/attempts/${attempt.id}/autosave`)
          .set('Authorization', `Bearer ${studentToken}`)
          .send({
            answers: [
              { questionId: qQuant.id, selectedOptionIndex: quantChoice, timeSpentSec: 10 + trial, visited: true },
            ],
          }),
        request(app)
          .put(`/api/v1/attempts/${attempt.id}/autosave`)
          .set('Authorization', `Bearer ${studentToken}`)
          .send({
            answers: [
              { questionId: qLogic.id, selectedOptionIndex: logicChoice, timeSpentSec: 15 + trial, visited: true },
            ],
          }),
      ]);
      expect(p1.status).toBe(200);
      expect(p2.status).toBe(200);

      const check = await request(app)
        .get(`/api/v1/attempts/${attempt.id}`)
        .set('Authorization', `Bearer ${studentToken}`);
      const aQ = check.body.data.answers.find((a: { questionId: string }) => a.questionId === qQuant.id);
      const aL = check.body.data.answers.find((a: { questionId: string }) => a.questionId === qLogic.id);
      expect(aQ.selectedOptionIndex).toBe(quantChoice);
      expect(aL.selectedOptionIndex).toBe(logicChoice);
    }

    // Concurrent submits: strictly one succeeds (200) and duplicate is rejected (409)
    const [subA, subB] = await Promise.all([
      request(app)
        .post(`/api/v1/attempts/${attempt.id}/submit`)
        .set('Authorization', `Bearer ${studentToken}`),
      request(app)
        .post(`/api/v1/attempts/${attempt.id}/submit`)
        .set('Authorization', `Bearer ${studentToken}`),
    ]);
    const statuses = [subA.status, subB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
  });

  it('drains > 100 simultaneously expired attempts in a single expiry sweep (F18)', async () => {
    const stu = await prisma.user.findFirst({ where: { email: 'student1@tc.edu' } });
    const q = await prisma.question.findFirst({ where: { roundType: RoundType.APTITUDE } });
    const pastExpiry = new Date(Date.now() - 20_000);
    const defaultPolicy = {
      roundType: RoundType.APTITUDE,
      enabled: true,
      fullscreenRequired: true,
      tabSwitchLimit: 3,
      blockCopyPaste: true,
      webcamSnapshotIntervalSec: 30,
      multiFaceDetection: true,
      autoSubmitOnViolation: true,
      maxViolations: 5,
    };

    await prisma.roundAttempt.createMany({
      data: Array.from({ length: 125 }).map((_, i) => ({
        studentId: stu!.id,
        batchId,
        roundType: RoundType.APTITUDE,
        attemptNumber: i + 1,
        status: AttemptStatus.IN_PROGRESS,
        startedAt: new Date(Date.now() - 120_000),
        expiresAt: pastExpiry,
        questionIds: [q!.id],
        answers: [{ questionId: q!.id, timeSpentSec: 5, visited: true }],
        proctoringPolicy: defaultPolicy,
        maxPossibleScore: 2,
      })),
    });

    const swept = await attemptsService.sweepExpiredAttempts();
    expect(swept).toBe(125);

    const remainingOpen = await prisma.roundAttempt.count({
      where: { status: AttemptStatus.IN_PROGRESS },
    });
    expect(remainingOpen).toBe(0);
  });
});
