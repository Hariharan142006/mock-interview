import fs from 'fs/promises';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AssignmentMode,
  DifficultyLevel,
  PortalType,
  ProgrammingLanguage,
  QuestionSubType,
  RoundType,
  UserRole,
} from '@mock/types';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { storageService } from '../src/services/storage.service';
import { clearTestDb, startTestDb, TestDbContext } from './test-db';

describe('Phase 2: Org Management, Question Bank, Configs, Rubrics & Faculty CSV Import', () => {
  let dbCtx: TestDbContext;
  const app = createApp();
  let adminToken = '';
  let facultyToken = '';
  let facultyId = '';

  beforeAll(async () => {
    dbCtx = await startTestDb();
  });

  afterAll(async () => {
    await dbCtx.stop();
  });

  beforeEach(async () => {
    await clearTestDb();

    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    await prisma.user.create({
      data: {
        name: 'Super Admin',
        email: 'super@college.edu',
        passwordHash,
        role: UserRole.SUPER_ADMIN,
        isActive: true,
      },
    });

    const faculty = await prisma.user.create({
      data: {
        name: 'Prof. Sharma',
        email: 'sharma@college.edu',
        passwordHash,
        role: UserRole.FACULTY,
        isActive: true,
      },
    });
    facultyId = faculty.id;

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'super@college.edu',
      password: 'TestPass123!',
      portal: PortalType.ADMIN,
    });
    adminToken = adminLogin.body.data.tokens.accessToken;

    const facultyLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'sharma@college.edu',
      password: 'TestPass123!',
      portal: PortalType.CANDIDATE,
    });
    facultyToken = facultyLogin.body.data.tokens.accessToken;
  });

  it('creates org, department, batch, imports CSV users, and assigns evaluators', async () => {
    const orgRes = await request(app)
      .post('/api/v1/orgs/organizations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Apex Institute of Technology', code: 'AIT', domain: 'ait.edu' });
    expect(orgRes.status).toBe(201);
    const orgId = orgRes.body.data.id;

    const deptRes = await request(app)
      .post('/api/v1/orgs/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orgId, name: 'Computer Science', code: 'CSE' });
    expect(deptRes.status).toBe(201);
    const departmentId = deptRes.body.data.id;

    const batchRes = await request(app)
      .post('/api/v1/orgs/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        orgId,
        departmentId,
        name: 'CSE-2026-A',
        academicYear: '2025-2026',
        facultyIds: [facultyId],
      });
    expect(batchRes.status).toBe(201);
    const batchId = batchRes.body.data.id;

    // Faculty imports students via CSV into their assigned batch
    const csvText = [
      'name,email,rollNumber,year,skills',
      'Student One,s1@ait.edu,CS01,4,DSA|Python',
      'Student Two,s2@ait.edu,CS02,4,Java|SQL',
    ].join('\n');

    const importRes = await request(app)
      .post(`/api/v1/users/faculty/batches/${batchId}/import-students`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ csvText });
    expect(importRes.status).toBe(201);
    expect(importRes.body.data.createdCount).toBe(2);

    // Super Admin assigns evaluator & enables double-evaluation
    const evalRes = await request(app)
      .patch(`/api/v1/orgs/batches/${batchId}/evaluators`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ evaluatorIds: [facultyId], doubleEvaluation: true });
    expect(evalRes.status).toBe(200);
    expect(evalRes.body.data.doubleEvaluation).toBe(true);
    expect(evalRes.body.data.evaluatorIds).toContain(facultyId);

    // Audit log recorded
    const auditRes = await request(app)
      .get('/api/v1/audit?resourceType=Batch')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(2);
  });

  it('versions questions on update and supports JSON/CSV bulk imports', async () => {
    const createRes = await request(app)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roundType: RoundType.TECHNICAL,
        subType: QuestionSubType.MCQ,
        title: 'Binary Search Complexity',
        prompt: 'What is the worst-case time complexity of binary search?',
        difficulty: DifficultyLevel.EASY,
        topics: ['DSA', 'Searching'],
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
        correctOptionIndex: 1,
        marks: 2,
        negativeMarks: 0.5,
      });
    expect(createRes.status).toBe(201);
    const v1 = createRes.body.data;
    expect(v1.version).toBe(1);
    expect(v1.isLatest).toBe(true);

    const updateRes = await request(app)
      .put(`/api/v1/questions/${v1.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ marks: 3, title: 'Binary Search Complexity (Updated)' });
    expect(updateRes.status).toBe(200);
    const v2 = updateRes.body.data;
    expect(v2.version).toBe(2);
    expect(v2.isLatest).toBe(true);
    expect(v2.marks).toBe(3);

    const versionsRes = await request(app)
      .get(`/api/v1/questions/group/${v1.questionGroupId}/versions`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(versionsRes.status).toBe(200);
    expect(versionsRes.body.data).toHaveLength(2);
    expect(versionsRes.body.data[0].version).toBe(2);
    expect(versionsRes.body.data[1].isLatest).toBe(false);

    const csvQuestions = [
      'roundType,subType,title,prompt,difficulty,section,optionA,optionB,optionC,optionD,correctOptionIndex,marks',
      '6,APTITUDE,Percentage Quick Math,What is 25% of 200?,EASY,QUANT,25,50,75,100,1,1',
    ].join('\n');

    const csvImportRes = await request(app)
      .post('/api/v1/questions/import/csv')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csvText: csvQuestions });
    expect(csvImportRes.status).toBe(201);
    expect(csvImportRes.body.data.importedCount).toBe(1);
  });

  it('validates FullMockConfig 100% weightage sum and manages Rubrics & Proctoring', async () => {
    const invalidMockRes = await request(app)
      .put('/api/v1/configs/full-mock')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roundOrder: [6, 1, 3, 4, 5, 2],
        breakSecondsBetweenRounds: 60,
        weights: { '1': 10, '2': 10, '3': 10, '4': 10, '5': 10, '6': 10 },
        passThreshold: 60,
        readinessBands: [{ label: 'Ready', minScore: 70 }],
      });
    expect(invalidMockRes.status).toBe(400);

    const validMockRes = await request(app)
      .put('/api/v1/configs/full-mock')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roundOrder: [6, 1, 3, 4, 5, 2],
        breakSecondsBetweenRounds: 90,
        weights: { '1': 15, '2': 15, '3': 25, '4': 15, '5': 15, '6': 15 },
        passThreshold: 60,
        readinessBands: [
          { label: 'Placement Ready', minScore: 80 },
          { label: 'Developing', minScore: 0 },
        ],
      });
    expect(validMockRes.status).toBe(200);
    expect(validMockRes.body.data.breakSecondsBetweenRounds).toBe(90);

    const procRes = await request(app)
      .put('/api/v1/configs/proctoring/3')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullscreenRequired: true,
        tabSwitchLimit: 2,
        blockCopyPaste: true,
        webcamSnapshotIntervalSec: 20,
        multiFaceDetection: true,
        autoSubmitOnViolation: true,
        maxViolations: 4,
      });
    expect(procRes.status).toBe(200);
    expect(procRes.body.data.tabSwitchLimit).toBe(2);

    const rubricRes = await request(app)
      .post('/api/v1/configs/rubrics')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Custom GD Rubric',
        roundType: RoundType.GROUP_DISCUSSION,
        subType: 'GD',
        criteria: [
          { key: 'clarity', label: 'Clarity', maxMarks: 5, weightage: 50 },
          { key: 'teamwork', label: 'Teamwork', maxMarks: 5, weightage: 50 },
        ],
      });
    expect(rubricRes.status).toBe(201);
    expect(rubricRes.body.data.criteria).toHaveLength(2);
  });

  it('creates, edits, and deletes users via admin endpoints', async () => {
    const createRes = await request(app)
      .post('/api/v1/users/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Hari Haran K',
        email: 'hari@ait.edu',
        password: 'Password@123',
        role: UserRole.STUDENT,
        rollNumber: 'AIT-99',
        year: 4,
      });
    expect(createRes.status).toBe(201);
    const userId = createRes.body.data.id;

    const updateRes = await request(app)
      .patch(`/api/v1/users/admin/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Hari Haran K Updated',
        rollNumber: 'AIT-100',
        password: 'NewPassword@123',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Hari Haran K Updated');
    expect(updateRes.body.data.rollNumber).toBe('AIT-100');

    const delRes = await request(app)
      .delete(`/api/v1/users/admin/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    const found = await prisma.user.findUnique({ where: { id: userId } });
    expect(found).toBeNull();
  });

  it('allows Super Admin to create, update, delete multi-round assessments and lets students start them', async () => {
    const org = await prisma.organization.create({
      data: { name: 'Test College', code: 'TC1' },
    });
    const dept = await prisma.department.create({
      data: { orgId: org.id, name: 'CSE', code: 'CSE' },
    });
    const batch = await prisma.batch.create({
      data: {
        orgId: org.id,
        departmentId: dept.id,
        name: 'CSE-2026',
        academicYear: '2025-2026',
      },
    });

    const studentRes = await request(app)
      .post('/api/v1/users/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Candidate One',
        email: 'cand1@ait.edu',
        password: 'Password@123',
        role: UserRole.STUDENT,
        orgId: org.id,
        departmentId: dept.id,
        batchId: batch.id,
      });
    expect(studentRes.status).toBe(201);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'cand1@ait.edu',
      password: 'Password@123',
      portal: PortalType.CANDIDATE,
    });
    expect(loginRes.status).toBe(200);
    const studentToken = loginRes.body.data.tokens.accessToken;

    const now = new Date();
    const later = new Date(now.getTime() + 3600 * 1000);
    const createAsgRes = await request(app)
      .post('/api/v1/assignments/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Multi-Round Campus Drive',
        mode: AssignmentMode.MULTI_ROUND,
        rounds: [RoundType.APTITUDE, RoundType.TECHNICAL],
        batchId: batch.id,
        startWindow: new Date(now.getTime() - 60000).toISOString(),
        endWindow: later.toISOString(),
        attemptLimit: 2,
        doubleEvaluation: false,
      });
    expect(createAsgRes.status).toBe(201);
    expect(createAsgRes.body.data.rounds).toEqual([RoundType.APTITUDE, RoundType.TECHNICAL]);
    const asgId = createAsgRes.body.data.id;

    const listStudentRes = await request(app)
      .get('/api/v1/assignments/student')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(listStudentRes.status).toBe(200);
    expect(listStudentRes.body.data).toHaveLength(1);
    expect(listStudentRes.body.data[0].rounds).toEqual([RoundType.APTITUDE, RoundType.TECHNICAL]);

    const startMockRes = await request(app)
      .post('/api/v1/attempts/mock-sessions/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ assignmentId: asgId });
    expect(startMockRes.status).toBe(201);
    expect(startMockRes.body.data.roundOrder).toEqual([RoundType.APTITUDE, RoundType.TECHNICAL]);

    const updateAsgRes = await request(app)
      .patch(`/api/v1/assignments/admin/${asgId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Updated Multi-Round Drive',
        rounds: [RoundType.COMMUNICATION, RoundType.APTITUDE, RoundType.TECHNICAL],
      });
    expect(updateAsgRes.status).toBe(200);
    expect(updateAsgRes.body.data.rounds).toEqual([
      RoundType.COMMUNICATION,
      RoundType.APTITUDE,
      RoundType.TECHNICAL,
    ]);

    const delAsgRes = await request(app)
      .delete(`/api/v1/assignments/admin/${asgId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delAsgRes.status).toBe(200);
  });

  it('supports college/department/batch-scoped questions, filtering, in-place edit, and delete', async () => {
    const org = await prisma.organization.create({
      data: { name: 'Q Bank College', code: 'QBC' },
    });
    const dept = await prisma.department.create({
      data: { orgId: org.id, name: 'ECE', code: 'ECE' },
    });
    const batch = await prisma.batch.create({
      data: {
        orgId: org.id,
        departmentId: dept.id,
        name: 'ECE-2026',
        academicYear: '2025-2026',
      },
    });

    const createRes = await request(app)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roundType: RoundType.APTITUDE,
        subType: QuestionSubType.APTITUDE,
        title: 'ECE Batch Aptitude Question',
        prompt: 'What is 12 * 12?',
        difficulty: DifficultyLevel.EASY,
        options: ['120', '144', '132', '156'],
        correctOptionIndex: 1,
        orgId: org.id,
        departmentId: dept.id,
        batchId: batch.id,
      });
    expect(createRes.status).toBe(201);
    const qId = createRes.body.data.id;
    expect(createRes.body.data.batchId).toBe(batch.id);

    const filterRes = await request(app)
      .get(
        `/api/v1/questions?orgId=${org.id}&departmentId=${dept.id}&batchId=${batch.id}`
      )
      .set('Authorization', `Bearer ${adminToken}`);
    expect(filterRes.status).toBe(200);
    expect(filterRes.body.data).toHaveLength(1);
    expect(filterRes.body.data[0].id).toBe(qId);

    const patchRes = await request(app)
      .patch(`/api/v1/questions/${qId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'ECE Updated Aptitude Question', batchId: null });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.title).toBe('ECE Updated Aptitude Question');
    expect(patchRes.body.data.batchId).toBeUndefined();

    const delRes = await request(app)
      .delete(`/api/v1/questions/${qId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    const found = await prisma.question.findUnique({ where: { id: qId } });
    expect(found).toBeNull();
  });

  it('assigns specific questions per round in assessments and monitors/force-submits active attempts', async () => {
    const org = await prisma.organization.create({
      data: { name: 'Monitor College', code: 'MNC' },
    });
    const dept = await prisma.department.create({
      data: { orgId: org.id, name: 'CSE', code: 'CSE' },
    });
    const batch = await prisma.batch.create({
      data: {
        orgId: org.id,
        departmentId: dept.id,
        name: 'CSE-M1',
        academicYear: '2026',
      },
    });

    await request(app)
      .post('/api/v1/users/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Monitored Student',
        email: 'monstu@ait.edu',
        password: 'Password@123',
        role: UserRole.STUDENT,
        orgId: org.id,
        departmentId: dept.id,
        batchId: batch.id,
      });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'monstu@ait.edu',
      password: 'Password@123',
      portal: PortalType.CANDIDATE,
    });
    const stuToken = loginRes.body.data.tokens.accessToken;

    const qRes = await request(app)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roundType: RoundType.APTITUDE,
        subType: QuestionSubType.APTITUDE,
        title: 'Pinned Question Alpha',
        prompt: 'What is 10 + 15?',
        difficulty: DifficultyLevel.EASY,
        options: ['20', '25', '30'],
        correctOptionIndex: 1,
        marks: 2,
      });
    const pinnedQId = qRes.body.data.id;

    const now = new Date();
    const asgRes = await request(app)
      .post('/api/v1/assignments/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Pinned Aptitude Assessment',
        mode: AssignmentMode.SINGLE,
        roundType: RoundType.APTITUDE,
        batchId: batch.id,
        startWindow: new Date(now.getTime() - 60000).toISOString(),
        endWindow: new Date(now.getTime() + 3600000).toISOString(),
        attemptLimit: 1,
      });
    const asgId = asgRes.body.data.id;

    const assignQRes = await request(app)
      .put(`/api/v1/assignments/admin/${asgId}/questions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ roundQuestionMap: { '6': [pinnedQId] } });
    expect(assignQRes.status).toBe(200);
    expect(assignQRes.body.data.roundQuestionMap['6']).toEqual([pinnedQId]);

    const startRes = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${stuToken}`)
      .send({ assignmentId: asgId });
    expect(startRes.status).toBe(201);
    expect(startRes.body.data.questions).toHaveLength(1);
    expect(startRes.body.data.questions[0].id).toBe(pinnedQId);
    const attemptId = startRes.body.data.id;

    const monBefore = await request(app)
      .get(`/api/v1/assignments/admin/${asgId}/monitor`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(monBefore.status).toBe(200);
    expect(monBefore.body.data.inProgressCount).toBe(1);
    expect(monBefore.body.data.students[0].status).toBe('IN_PROGRESS');

    const forceRes = await request(app)
      .post(`/api/v1/assignments/admin/${asgId}/force-submit/${attemptId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(forceRes.status).toBe(200);

    const monAfter = await request(app)
      .get(`/api/v1/assignments/admin/${asgId}/monitor`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(monAfter.status).toBe(200);
    expect(monAfter.body.data.completedCount).toBe(1);
    expect(monAfter.body.data.students[0].status).toBe('COMPLETED');
  });

  it('supports round+subType question validation, audio/image media uploads, clearing media, and starterCodeByLang', async () => {
    // 1. Reject invalid (roundType, subType) pairing
    const invalidRes = await request(app)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roundType: RoundType.COMMUNICATION,
        subType: QuestionSubType.CODING,
        title: 'Mismatched Question',
        prompt: 'Should fail validation',
      });
    expect(invalidRes.status).toBe(400);

    // 2. Upload listening audio & fetch metadata
    const audioUploadRes = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('category', 'LISTENING_AUDIO')
      .attach('file', Buffer.from('ID3dummy-mp3-content'), {
        filename: 'briefing.mp3',
        contentType: 'audio/mpeg',
      });
    expect(audioUploadRes.status).toBe(201);
    const audioId = audioUploadRes.body.data.id;

    const metaRes = await request(app)
      .get(`/api/v1/media/${audioId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.data.originalName).toBe('briefing.mp3');
    expect(metaRes.body.data.mimeType).toBe('audio/mpeg');

    // 3. Create R1 Listening question with uploaded audioAssetId
    const listeningRes = await request(app)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roundType: RoundType.COMMUNICATION,
        subType: QuestionSubType.LISTENING,
        title: 'Sprint Standup Audio Comprehension',
        prompt: 'Listen to the standup update and answer.',
        audioAssetId: audioId,
        maxPlays: 3,
        marks: 4,
        subQuestions: [
          {
            id: 'sq-1',
            prompt: 'Which release blocker was mentioned?',
            questionKind: 'MCQ',
            options: ['DB migration', 'DNS rollout'],
            correctAnswer: 'DB migration',
            marks: 4,
          },
        ],
      });
    expect(listeningRes.status).toBe(201);
    expect(listeningRes.body.data.audioAssetId).toBe(audioId);

    // 4. Clear uploaded audio via PATCH (audioAssetId: null)
    const clearedRes = await request(app)
      .patch(`/api/v1/questions/${listeningRes.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ audioAssetId: null });
    expect(clearedRes.status).toBe(200);
    expect(clearedRes.body.data.audioAssetId).toBeUndefined();

    // 5. Upload prompt image for R1 Speaking & create R3 Coding with starterCodeByLang
    const imgUploadRes = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('category', 'PROMPT_IMAGE')
      .attach('file', Buffer.from('fake-png-bytes'), {
        filename: 'arch-diagram.png',
        contentType: 'image/png',
      });
    expect(imgUploadRes.status).toBe(201);
    const imgId = imgUploadRes.body.data.id;

    const speakingRes = await request(app)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roundType: RoundType.COMMUNICATION,
        subType: QuestionSubType.SPEAKING,
        title: 'Architecture Diagram Walkthrough',
        prompt: 'Describe the system architecture shown in the image.',
        imageAssetId: imgId,
        prepSeconds: 20,
        durationSeconds: 90,
        marks: 25,
      });
    expect(speakingRes.status).toBe(201);
    expect(speakingRes.body.data.imageAssetId).toBe(imgId);

    const codingRes = await request(app)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roundType: RoundType.TECHNICAL,
        subType: QuestionSubType.CODING,
        title: 'Two Sum Variants',
        prompt: 'Find pair indices summing to target.',
        marks: 20,
        starterCodeByLang: {
          [ProgrammingLanguage.PYTHON]: 'def solve():\n    pass\n',
          [ProgrammingLanguage.JAVA]: 'public class Main {}\n',
          [ProgrammingLanguage.CSHARP]: 'public class Program {}\n',
        },
        sampleCases: [{ input: '2 7 11 15\n9', expectedOutput: '0 1', isHidden: false }],
      });
    expect(codingRes.status).toBe(201);
    expect(codingRes.body.data.starterCodeByLang?.python).toContain('def solve()');

    // Clean up test media files on disk
    const assets = await prisma.mediaAsset.findMany({ where: { id: { in: [audioId, imgId] } } });
    for (const asset of assets) {
      await fs.unlink(storageService.resolveKey(asset.storageKey)).catch(() => undefined);
    }
    await prisma.mediaAsset.deleteMany({ where: { id: { in: [audioId, imgId] } } });
  });

  it('allows Admin to assign faculty to a batch and allows assigned faculty to monitor batch students', async () => {
    const org = await prisma.organization.create({
      data: { name: 'Monitor College', code: 'MC' },
    });
    const dept = await prisma.department.create({
      data: { orgId: org.id, name: 'ECE', code: 'ECE' },
    });

    const createBatchRes = await request(app)
      .post('/api/v1/orgs/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        orgId: org.id,
        departmentId: dept.id,
        name: 'ECE-2026-M',
        academicYear: '2025-2026',
      });
    expect(createBatchRes.status).toBe(201);
    const batchId = createBatchRes.body.data.id;

    // Faculty NOT yet assigned cannot monitor batch
    const forbiddenMonitor = await request(app)
      .get(`/api/v1/orgs/faculty/batches/${batchId}/students`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(forbiddenMonitor.status).toBe(403);

    // Admin assigns faculty to the batch via PATCH /orgs/batches/:id
    const assignRes = await request(app)
      .patch(`/api/v1/orgs/batches/${batchId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ facultyIds: [facultyId] });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.facultyIds).toEqual([facultyId]);

    // Add a student to the batch
    const passwordHash = await bcrypt.hash('StudentPass123!', 10);
    const student = await prisma.user.create({
      data: {
        name: 'Monitored Student',
        email: 'mstu@college.edu',
        passwordHash,
        role: UserRole.STUDENT,
        rollNumber: 'ECE-01',
        batchId,
        isActive: true,
      },
    });

    // Assigned faculty now lists batch & monitors student status
    const listBatchesRes = await request(app)
      .get('/api/v1/orgs/faculty/batches')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(listBatchesRes.status).toBe(200);
    expect(listBatchesRes.body.data.some((b: { id: string }) => b.id === batchId)).toBe(true);

    const monitorRes = await request(app)
      .get(`/api/v1/orgs/faculty/batches/${batchId}/students`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(monitorRes.status).toBe(200);
    expect(monitorRes.body.data.totalStudents).toBe(1);
    expect(monitorRes.body.data.students[0].id).toBe(student.id);
    expect(monitorRes.body.data.students[0].rollNumber).toBe('ECE-01');
  });
});
