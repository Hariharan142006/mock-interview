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
import { clearTestDb, startTestDb, TestDbContext } from './test-db';

describe('Phase 8: Full Mock Flow, Proctoring, Leaderboards, Analytics & PDF/Excel Reports', () => {
  let dbCtx: TestDbContext;
  const app = createApp();
  let adminToken = '';
  let facultyToken = '';
  let student1Token = '';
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
      data: { name: 'Analytics Org', code: 'AO' },
    });
    const dept = await prisma.department.create({
      data: { orgId: org.id, name: 'CSE', code: 'CSE' },
    });

    const faculty = await prisma.user.create({
      data: {
        name: 'Faculty Lead',
        email: 'fac@ao.edu',
        passwordHash,
        role: UserRole.FACULTY,
        orgId: org.id,
        departmentId: dept.id,
      },
    });

    await prisma.user.create({
      data: {
        name: 'Super Admin',
        email: 'admin@ao.edu',
        passwordHash,
        role: UserRole.SUPER_ADMIN,
      },
    });

    const batch = await prisma.batch.create({
      data: {
        orgId: org.id,
        departmentId: dept.id,
        name: 'CSE-2026',
        academicYear: '2026',
        facultyIds: [faculty.id],
        evaluatorIds: [faculty.id],
      },
    });
    batchId = batch.id;

    await prisma.user.createMany({
      data: [
        {
          name: 'Active Student',
          email: 's1@ao.edu',
          passwordHash,
          role: UserRole.STUDENT,
          rollNumber: 'CS01',
          orgId: org.id,
          departmentId: dept.id,
          batchId: batch.id,
        },
        {
          name: 'Non Attempter',
          email: 's2@ao.edu',
          passwordHash,
          role: UserRole.STUDENT,
          rollNumber: 'CS02',
          orgId: org.id,
          departmentId: dept.id,
          batchId: batch.id,
        },
      ],
    });

    const [aLog, fLog, s1Log] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'admin@ao.edu', password: 'TestPass123!', portal: PortalType.ADMIN }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'fac@ao.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 's1@ao.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE }),
    ]);
    adminToken = aLog.body.data.tokens.accessToken;
    facultyToken = fLog.body.data.tokens.accessToken;
    student1Token = s1Log.body.data.tokens.accessToken;

    await prisma.question.create({
      data: {
        questionGroupId: 'apt-1',
        version: 1,
        isLatest: true,
        roundType: RoundType.APTITUDE,
        subType: QuestionSubType.APTITUDE,
        title: 'Ratio Question',
        prompt: '2 * 5 = ?',
        section: 'QUANT',
        difficulty: DifficultyLevel.EASY,
        options: ['8', '10', '12'],
        correctOptionIndex: 1,
        marks: 10,
      },
    });
  });

  it('auto-submits attempt when proctoring maxViolations threshold is reached', async () => {
    await request(app)
      .put('/api/v1/configs/proctoring/6')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullscreenRequired: true,
        tabSwitchLimit: 2,
        blockCopyPaste: true,
        webcamSnapshotIntervalSec: 30,
        multiFaceDetection: true,
        autoSubmitOnViolation: true,
        maxViolations: 2,
      });

    const startRes = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ roundType: RoundType.APTITUDE });
    const attemptId = startRes.body.data.id;

    // SNAPSHOT does not count toward violation threshold
    const snapRes = await request(app)
      .post(`/api/v1/proctoring/${attemptId}/event`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ type: 'SNAPSHOT' });
    expect(snapRes.status).toBe(201);
    expect(snapRes.body.data.violationCount).toBe(0);

    // Violation 1
    const v1 = await request(app)
      .post(`/api/v1/proctoring/${attemptId}/event`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ type: 'TAB_SWITCH' });
    expect(v1.body.data.violationCount).toBe(1);
    expect(v1.body.data.autoSubmitted).toBe(false);

    // Violation 2 triggers auto-submit
    const v2 = await request(app)
      .post(`/api/v1/proctoring/${attemptId}/event`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ type: 'FULLSCREEN_EXIT' });
    expect(v2.body.data.violationCount).toBe(2);
    expect(v2.body.data.autoSubmitted).toBe(true);

    const dbAtt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    expect(dbAtt?.status).toBe(AttemptStatus.AUTO_SUBMITTED);
  });

  it('runs Full Mock sequence, computes analytics/leaderboards, overrides score, and generates PDF/Excel', async () => {
    // Configure Full Mock with Round 6 only (100% weight) for concise test progression
    await request(app)
      .put('/api/v1/configs/full-mock')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roundOrder: [RoundType.APTITUDE],
        breakSecondsBetweenRounds: 0,
        weights: { '6': 100 },
        passThreshold: 60,
        readinessBands: [
          { label: 'Placement Ready', minScore: 80 },
          { label: 'Needs Practice', minScore: 0 },
        ],
      });

    const mockStart = await request(app)
      .post('/api/v1/attempts/mock-sessions/start')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(mockStart.status).toBe(201);
    const mockSessionId = mockStart.body.data.id;
    const firstAttemptId = mockStart.body.data.roundAttemptIds[0];

    // Answer correctly & submit round
    const attRes = await request(app)
      .get(`/api/v1/attempts/${firstAttemptId}`)
      .set('Authorization', `Bearer ${student1Token}`);
    const qId = attRes.body.data.questions[0].id;

    await request(app)
      .put(`/api/v1/attempts/${firstAttemptId}/autosave`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        answers: [{ questionId: qId, selectedOptionIndex: 1, timeSpentSec: 15, visited: true }],
      });
    await request(app)
      .post(`/api/v1/attempts/${firstAttemptId}/submit`)
      .set('Authorization', `Bearer ${student1Token}`);

    const mockDone = await request(app)
      .post(`/api/v1/attempts/mock-sessions/${mockSessionId}/next`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(mockDone.status).toBe(200);
    expect(mockDone.body.data.status).toBe('COMPLETED');
    expect(mockDone.body.data.finalWeightedScore).toBe(100);
    expect(mockDone.body.data.readinessRating).toBe('Placement Ready');

    // Faculty overrides score while preserving originalScore AND syncing MockSession.finalWeightedScore
    const overrideRes = await request(app)
      .patch(`/api/v1/evaluations/attempts/${firstAttemptId}/override`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ overriddenScore: 9, reason: 'Manual review adjustment' });
    expect(overrideRes.status).toBe(200);
    expect(overrideRes.body.data.originalScore).toBe(10);
    expect(overrideRes.body.data.overriddenScore).toBe(9);

    const syncedMockRes = await request(app)
      .get(`/api/v1/attempts/mock-sessions/${mockSessionId}`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(syncedMockRes.status).toBe(200);
    expect(syncedMockRes.body.data.finalWeightedScore).toBe(90);

    // Unassigned student must receive empty scoped leaderboard (no cross-college leak)
    const pwHash = await bcrypt.hash('TestPass123!', 10);
    await prisma.user.create({
      data: {
        name: 'NoBatch Student',
        email: 'nobatch@ao.edu',
        passwordHash: pwHash,
        role: UserRole.STUDENT,
      },
    });
    const noBatchLog = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobatch@ao.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE });
    const emptyLbRes = await request(app)
      .get('/api/v1/analytics/leaderboard?scope=batch')
      .set('Authorization', `Bearer ${noBatchLog.body.data.tokens.accessToken}`);
    expect(emptyLbRes.status).toBe(200);
    expect(emptyLbRes.body.data).toEqual([]);

    // Student dashboard + leaderboard
    const dashRes = await request(app)
      .get('/api/v1/analytics/student/dashboard')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.readinessScore).toBe(90);

    const lbRes = await request(app)
      .get('/api/v1/analytics/leaderboard?scope=batch')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.data[0].name).toBe('Active Student');

    // Faculty batch analytics (identifies Non Attempter)
    const facBatchRes = await request(app)
      .get(`/api/v1/analytics/faculty/batch/${batchId}`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(facBatchRes.status).toBe(200);
    expect(facBatchRes.body.data.nonAttempters).toHaveLength(1);
    expect(facBatchRes.body.data.nonAttempters[0].name).toBe('Non Attempter');

    // Admin overview
    const adminOverview = await request(app)
      .get('/api/v1/analytics/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOverview.status).toBe(200);
    expect(adminOverview.body.data.questionDifficultyAccuracy).toHaveLength(1);

    // PDF Scorecard & Excel Batch Exports
    const pdfRes = await request(app)
      .get(`/api/v1/analytics/reports/student-scorecard/${firstAttemptId}/pdf`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(Buffer.from(pdfRes.body).toString('utf8', 0, 5)).toBe('%PDF-');

    const xlsxRes = await request(app)
      .get(`/api/v1/analytics/reports/faculty-batch/${batchId}/excel`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml.sheet');
    expect(Buffer.from(xlsxRes.body).toString('utf8', 0, 2)).toBe('PK');
  });

  it('allows assigned Faculty and Admin to monitor student round scores, evaluate/override, and export Excel/CSV/PDF', async () => {
    const asgRes = await request(app)
      .post('/api/v1/assignments/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Faculty Assessment Manage Drive',
        mode: AssignmentMode.SINGLE,
        roundType: RoundType.APTITUDE,
        batchId,
        startWindow: new Date(Date.now() - 3600_000).toISOString(),
        endWindow: new Date(Date.now() + 86400_000).toISOString(),
        attemptLimit: 1,
        doubleEvaluation: false,
      });
    expect(asgRes.status).toBe(201);
    const assignmentId = asgRes.body.data.id;

    // Student starts, answers, and submits attempt
    const startRes = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ assignmentId });
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.data.id;
    const qId = startRes.body.data.questions[0].id;

    await request(app)
      .put(`/api/v1/attempts/${attemptId}/autosave`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        answers: [{ questionId: qId, selectedOptionIndex: 1, timeSpentSec: 12, visited: true }],
      });
    const subRes = await request(app)
      .post(`/api/v1/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(subRes.status).toBe(200);

    // Assigned Faculty monitors student-wise & round-wise scores
    const facMon = await request(app)
      .get(`/api/v1/assignments/faculty/${assignmentId}/monitor`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(facMon.status).toBe(200);
    const activeStu = facMon.body.data.students.find((s: { rollNumber?: string }) => s.rollNumber === 'CS01');
    expect(activeStu).toBeDefined();
    expect(activeStu.totalScore).toBe(10);
    expect(activeStu.roundScores[0].roundType).toBe(RoundType.APTITUDE);
    expect(activeStu.roundScores[0].finalScore).toBe(10);

    // Unassigned Faculty is forbidden
    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    await prisma.user.create({
      data: {
        name: 'Other Faculty',
        email: 'other@ao.edu',
        passwordHash,
        role: UserRole.FACULTY,
      },
    });
    const otherLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'other@ao.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE });
    const otherMon = await request(app)
      .get(`/api/v1/assignments/faculty/${assignmentId}/monitor`)
      .set('Authorization', `Bearer ${otherLogin.body.data.tokens.accessToken}`);
    expect(otherMon.status).toBe(403);

    // Admin overrides score cleanly via admin endpoint
    const adminOver = await request(app)
      .patch(`/api/v1/evaluations/admin/attempts/${attemptId}/override`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ overriddenScore: 8, reason: 'Admin calibration' });
    expect(adminOver.status).toBe(200);
    expect(adminOver.body.data.finalScore).toBe(8);

    // Faculty exports CSV, Excel, and PDF
    const csvRes = await request(app)
      .get(`/api/v1/assignments/faculty/${assignmentId}/export?format=csv`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Active Student');
    expect(csvRes.text).toContain('CS01');

    const facXlsxRes = await request(app)
      .get(`/api/v1/assignments/faculty/${assignmentId}/export?format=excel`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(facXlsxRes.status).toBe(200);
    expect(Buffer.from(facXlsxRes.body).toString('utf8', 0, 2)).toBe('PK');

    const facPdfRes = await request(app)
      .get(`/api/v1/assignments/faculty/${assignmentId}/export?format=pdf`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(facPdfRes.status).toBe(200);
    expect(Buffer.from(facPdfRes.body).toString('utf8', 0, 5)).toBe('%PDF-');
  });

  it('allows Super Admin to rollback attempts (CLEAN reset and REOPEN in-progress) across single & multi-round mocks with audit logging', async () => {
    // Ensure Technical (R3) also has a question so a 2-round multi-round mock works
    await prisma.question.create({
      data: {
        questionGroupId: 'tech-rb-1',
        version: 1,
        isLatest: true,
        roundType: RoundType.TECHNICAL,
        subType: QuestionSubType.MCQ,
        title: 'Stack LIFO',
        prompt: 'Which structure is LIFO?',
        section: 'DSA',
        difficulty: DifficultyLevel.EASY,
        options: ['Queue', 'Stack'],
        correctOptionIndex: 1,
        marks: 10,
      },
    });

    const multiAsg = await request(app)
      .post('/api/v1/assignments/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Multi-Round Rollback Drive',
        mode: AssignmentMode.MULTI_ROUND,
        rounds: [RoundType.TECHNICAL, RoundType.APTITUDE],
        batchId,
        startWindow: new Date(Date.now() - 3600_000).toISOString(),
        endWindow: new Date(Date.now() + 86400_000).toISOString(),
        attemptLimit: 1,
        doubleEvaluation: false,
      });
    expect(multiAsg.status).toBe(201);
    const asgId = multiAsg.body.data.id;

    // Student completes R3 (wrong answer -> 0 marks) and R6 (right answer -> 10 marks)
    const startMock = await request(app)
      .post('/api/v1/attempts/mock-sessions/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ assignmentId: asgId });
    expect(startMock.status).toBe(201);
    const sessionId = startMock.body.data.id;
    const r3AttemptId = startMock.body.data.roundAttemptIds[0];

    const r3Fetch = await request(app)
      .get(`/api/v1/attempts/${r3AttemptId}`)
      .set('Authorization', `Bearer ${student1Token}`);
    const studentId = r3Fetch.body.data.studentId;
    const r3QId = r3Fetch.body.data.questions[0].id;

    // Wrong answer (0) + record a proctoring violation on R3
    await request(app)
      .post(`/api/v1/proctoring/${r3AttemptId}/event`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ type: 'TAB_SWITCH', severity: 'HIGH' });
    await request(app)
      .put(`/api/v1/attempts/${r3AttemptId}/autosave`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ answers: [{ questionId: r3QId, selectedOptionIndex: 0, timeSpentSec: 5, visited: true }] });
    await request(app)
      .post(`/api/v1/attempts/${r3AttemptId}/submit`)
      .set('Authorization', `Bearer ${student1Token}`);

    // Advance to R6, answer correctly (10), submit, and finalize MockSession
    const adv1 = await request(app)
      .post(`/api/v1/attempts/mock-sessions/${sessionId}/next`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ skipBreak: true });
    const r6AttemptId = adv1.body.data.roundAttemptIds[1];
    const r6Fetch = await request(app)
      .get(`/api/v1/attempts/${r6AttemptId}`)
      .set('Authorization', `Bearer ${student1Token}`);
    const r6QId = r6Fetch.body.data.questions[0].id;
    await request(app)
      .put(`/api/v1/attempts/${r6AttemptId}/autosave`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ answers: [{ questionId: r6QId, selectedOptionIndex: 1, timeSpentSec: 8, visited: true }] });
    await request(app)
      .post(`/api/v1/attempts/${r6AttemptId}/submit`)
      .set('Authorization', `Bearer ${student1Token}`);
    const done1 = await request(app)
      .post(`/api/v1/attempts/mock-sessions/${sessionId}/next`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(done1.body.data.status).toBe('COMPLETED');

    // Non-admin (Faculty) MUST NOT be able to rollback
    const facForbidden = await request(app)
      .post(`/api/v1/assignments/admin/${asgId}/rollback`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        studentId,
        scope: 'ROUND',
        mode: 'REOPEN',
        roundType: RoundType.TECHNICAL,
        reason: 'Attempt by non-admin',
      });
    expect(facForbidden.status).toBe(403);

    // Super Admin rolls back ONLY Round R3 (REOPEN), preserving R6 and clearing R3 violations
    const reopenRes = await request(app)
      .post(`/api/v1/assignments/admin/${asgId}/rollback`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        studentId,
        scope: 'ROUND',
        mode: 'REOPEN',
        roundType: RoundType.TECHNICAL,
        reason: 'Network disconnect during Round 3',
      });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.statusAfter).toBe('IN_PROGRESS');

    const [violCountAfter, sessionAfterReopen] = await Promise.all([
      prisma.proctoringEvent.count({ where: { attemptId: r3AttemptId } }),
      prisma.mockSession.findUnique({ where: { id: sessionId } }),
    ]);
    expect(violCountAfter).toBe(0);
    expect(sessionAfterReopen?.status).toBe('IN_PROGRESS');
    expect(sessionAfterReopen?.currentRoundIndex).toBe(0);

    // Student updates R3 answer to correct (1), submits, and advances: must skip R6 and re-complete!
    await request(app)
      .put(`/api/v1/attempts/${r3AttemptId}/autosave`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ answers: [{ questionId: r3QId, selectedOptionIndex: 1, timeSpentSec: 10, visited: true }] });
    await request(app)
      .post(`/api/v1/attempts/${r3AttemptId}/submit`)
      .set('Authorization', `Bearer ${student1Token}`);
    const done2 = await request(app)
      .post(`/api/v1/attempts/mock-sessions/${sessionId}/next`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(done2.status).toBe(200);
    expect(done2.body.data.status).toBe('COMPLETED');
    const r6Summary = done2.body.data.roundSummaries.find(
      (r: { roundType: number }) => r.roundType === RoundType.APTITUDE
    );
    expect(r6Summary.score).toBe(10);

    // Super Admin performs FULL CLEAN reset -> wipes MockSession + attempts, freeing 1/1 -> 0/1 tries
    const fullResetRes = await request(app)
      .post(`/api/v1/assignments/admin/${asgId}/rollback`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        studentId,
        scope: 'FULL',
        mode: 'CLEAN',
        reason: 'Full retake granted after technical outage',
      });
    expect(fullResetRes.status).toBe(200);
    expect(fullResetRes.body.data.statusAfter).toBe('NOT_STARTED');

    const auditEntry = await prisma.auditLog.findFirst({
      where: { action: 'ROLLBACK_ASSESSMENT_ATTEMPT', resourceId: asgId },
      orderBy: { createdAt: 'desc' },
    });
    expect(auditEntry).toBeTruthy();

    // Student can now restart the Full Mock cleanly (0/1 tries restored)
    const restartMock = await request(app)
      .post('/api/v1/attempts/mock-sessions/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ assignmentId: asgId });
    expect(restartMock.status).toBe(201);
  });

  it('isolates attempts across multi-round assignments (F05), closes skipped rounds (F06), preserves GD weights (F07), and holds timers during breaks (F08)', async () => {
    // Seed Round 3 question + enable 120s break
    await prisma.question.create({
      data: {
        questionGroupId: 'tech-mock-iso-1',
        version: 1,
        isLatest: true,
        roundType: RoundType.TECHNICAL,
        subType: QuestionSubType.MCQ,
        title: 'TCP vs UDP',
        prompt: 'Which protocol is connectionless?',
        section: 'CN',
        difficulty: DifficultyLevel.EASY,
        options: ['TCP', 'UDP'],
        correctOptionIndex: 1,
        marks: 10,
      },
    });

    // F05: Two separate multi-round assignments starting with Aptitude MUST NOT share attempts
    const [asgA, asgB] = await Promise.all([
      request(app)
        .post('/api/v1/assignments/admin')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Multi Drive A',
          mode: AssignmentMode.MULTI_ROUND,
          rounds: [RoundType.APTITUDE, RoundType.TECHNICAL],
          batchId,
          startWindow: new Date(Date.now() - 3600_000).toISOString(),
          endWindow: new Date(Date.now() + 86400_000).toISOString(),
          attemptLimit: 1,
        }),
      request(app)
        .post('/api/v1/assignments/admin')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Multi Drive B',
          mode: AssignmentMode.MULTI_ROUND,
          rounds: [RoundType.APTITUDE, RoundType.TECHNICAL],
          batchId,
          startWindow: new Date(Date.now() - 3600_000).toISOString(),
          endWindow: new Date(Date.now() + 86400_000).toISOString(),
          attemptLimit: 1,
        }),
    ]);

    const sessA = await request(app)
      .post('/api/v1/attempts/mock-sessions/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ assignmentId: asgA.body.data.id });
    expect(sessA.status).toBe(201);
    const attAId = sessA.body.data.roundAttemptIds[0];

    const attADetails = await request(app)
      .get(`/api/v1/attempts/${attAId}`)
      .set('Authorization', `Bearer ${student1Token}`);
    const aptQId = attADetails.body.data.questions[0].id;

    // Save an answer in Drive A
    await request(app)
      .put(`/api/v1/attempts/${attAId}/autosave`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ answers: [{ questionId: aptQId, selectedOptionIndex: 1, timeSpentSec: 5, visited: true }] });

    // Start Drive B -> must allocate a brand-new blank RoundAttempt ID
    const sessB = await request(app)
      .post('/api/v1/attempts/mock-sessions/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ assignmentId: asgB.body.data.id });
    expect(sessB.status).toBe(201);
    const attBId = sessB.body.data.roundAttemptIds[0];
    expect(attBId).toBeTruthy();
    expect(attBId).not.toBe(attAId);

    const attBDetails = await request(app)
      .get(`/api/v1/attempts/${attBId}`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(attBDetails.body.data.answers[0].selectedOptionIndex).toBeUndefined();

    // F08 + F06: Skip Round 6 in Drive B while open -> R6 must close (AUTO_SUBMITTED) and enter ON_BREAK without starting R3
    const enterBreak = await request(app)
      .post(`/api/v1/attempts/mock-sessions/${sessB.body.data.id}/next`)
      .set('Authorization', `Bearer ${student1Token}`);
    expect(enterBreak.status).toBe(200);
    expect(enterBreak.body.data.status).toBe('ON_BREAK');
    expect(enterBreak.body.data.breakEndsAt).toBeTruthy();
    expect(enterBreak.body.data.roundAttemptIds).toHaveLength(1);

    // Late edit to skipped R6 attempt must be rejected (409)
    const lateSkippedEdit = await request(app)
      .put(`/api/v1/attempts/${attBId}/autosave`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ answers: [{ questionId: aptQId, selectedOptionIndex: 0, timeSpentSec: 8, visited: true }] });
    expect(lateSkippedEdit.status).toBe(409);

    // Enter R3 after skipping break -> fresh full-duration attempt starts now
    const enterR3 = await request(app)
      .post(`/api/v1/attempts/mock-sessions/${sessB.body.data.id}/next`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ skipBreak: true });
    expect(enterR3.status).toBe(200);
    expect(enterR3.body.data.status).toBe('IN_PROGRESS');
    expect(enterR3.body.data.breakEndsAt).toBeUndefined();
    expect(enterR3.body.data.roundAttemptIds).toHaveLength(2);

    const r3Attempt = await prisma.roundAttempt.findUnique({
      where: { id: enterR3.body.data.roundAttemptIds[1] },
    });
    expect(r3Attempt).toBeTruthy();
    const durationDiff = Math.round(
      ((r3Attempt!.expiresAt.getTime() - r3Attempt!.startedAt.getTime()) / 1000)
    );
    expect(durationDiff).toBe(3600);

    // F07: Default 6-round Full Mock retains weight denominator 100 (Aptitude 100% -> 15%, not 17.65%)
    const s1User = await prisma.user.findUnique({ where: { email: 's1@ao.edu' } });
    const fullCfg = await request(app)
      .get('/api/v1/configs/full-mock')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(fullCfg.body.data.weights['2']).toBe(15);

    // Complete a faculty-evaluated GD session for s1 (24/30 = 80% -> 12% of 15% weight)
    const gdTopic = await prisma.question.create({
      data: {
        questionGroupId: 'gd-link-topic',
        version: 1,
        isLatest: true,
        roundType: RoundType.GROUP_DISCUSSION,
        subType: 'GD_TOPIC',
        title: 'AI Ethics',
        prompt: 'Discuss AI ethics',
        difficulty: DifficultyLevel.EASY,
      },
    });
    await prisma.gDSession.create({
      data: {
        title: 'Batch Final GD',
        batchId,
        topicId: gdTopic.id,
        roomName: 'gd-link-room',
        sessionCode: 'GDLINK1',
        status: 'COMPLETED',
        participantIds: [s1User!.id],
        facultyEvaluations: [
          {
            evaluatorId: s1User!.id,
            studentId: s1User!.id,
            scoresByCriterion: { content: 4, communication: 4, initiative: 4, leadership: 4, listening: 4, teamwork: 4 },
            totalScore: 24,
            submittedAt: new Date(),
          },
        ],
      },
    });

    const fullMockStart = await request(app)
      .post('/api/v1/attempts/mock-sessions/start')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(fullMockStart.status).toBe(201);
    const fullSessId = fullMockStart.body.data.id;
    const fmAptId = fullMockStart.body.data.roundAttemptIds[0];

    await request(app)
      .put(`/api/v1/attempts/${fmAptId}/autosave`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ answers: [{ questionId: aptQId, selectedOptionIndex: 1, timeSpentSec: 5, visited: true }] });
    await request(app)
      .post(`/api/v1/attempts/${fmAptId}/submit`)
      .set('Authorization', `Bearer ${student1Token}`);

    // Skip/advance remaining seeded R3 round and finalize
    await request(app)
      .post(`/api/v1/attempts/mock-sessions/${fullSessId}/next`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ skipBreak: true });
    const fullDone = await request(app)
      .post(`/api/v1/attempts/mock-sessions/${fullSessId}/next`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ skipBreak: true });
    expect(fullDone.status).toBe(200);
    expect(fullDone.body.data.status).toBe('COMPLETED');
    // Aptitude (15%) + GD (80% of 15% = 12%) = 27% out of 100 total configured weight (NEVER 15/85 inflation)
    expect(fullDone.body.data.finalWeightedScore).toBe(27);
    expect(fullDone.body.data.gdScoreSummary.pct).toBe(80);
    expect(fullDone.body.data.isProvisional).toBe(true);
    expect(fullDone.body.data.totalConfiguredWeight).toBe(100);
  });
});
