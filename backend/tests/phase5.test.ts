import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AttemptStatus,
  DifficultyLevel,
  EvaluationStatus,
  PortalType,
  QuestionSubType,
  RoundType,
  UserRole,
} from '@mock/types';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { clearTestDb, startTestDb, TestDbContext } from './test-db';

describe('Phase 5: Communication (LSRW), Audio Limits & Faculty Double-Evaluation', () => {
  let dbCtx: TestDbContext;
  const app = createApp();
  let studentToken = '';
  let faculty1Token = '';
  let faculty2Token = '';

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
      data: { name: 'Comm College', code: 'CC' },
    });
    const dept = await prisma.department.create({
      data: { orgId: org.id, name: 'ECE', code: 'ECE' },
    });

    const [f1, f2] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Evaluator 1',
          email: 'eval1@cc.edu',
          passwordHash,
          role: UserRole.FACULTY,
          orgId: org.id,
          departmentId: dept.id,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Evaluator 2',
          email: 'eval2@cc.edu',
          passwordHash,
          role: UserRole.FACULTY,
          orgId: org.id,
          departmentId: dept.id,
        },
      }),
    ]);

    const batch = await prisma.batch.create({
      data: {
        orgId: org.id,
        departmentId: dept.id,
        name: 'ECE-A',
        academicYear: '2026',
        facultyIds: [f1.id, f2.id],
        evaluatorIds: [f1.id, f2.id],
        doubleEvaluation: true,
      },
    });

    await prisma.user.create({
      data: {
        name: 'Student Comm',
        email: 'student@cc.edu',
        passwordHash,
        role: UserRole.STUDENT,
        orgId: org.id,
        departmentId: dept.id,
        batchId: batch.id,
      },
    });

    const [sLog, f1Log, f2Log] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'student@cc.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'eval1@cc.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'eval2@cc.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE }),
    ]);

    studentToken = sLog.body.data.tokens.accessToken;
    faculty1Token = f1Log.body.data.tokens.accessToken;
    faculty2Token = f2Log.body.data.tokens.accessToken;

    await prisma.question.createMany({
      data: [
        {
          questionGroupId: 'r1-listen-1',
          version: 1,
          isLatest: true,
          roundType: RoundType.COMMUNICATION,
          subType: QuestionSubType.LISTENING,
          title: 'Team Standup Audio',
          prompt: 'Listen carefully and answer.',
          difficulty: DifficultyLevel.EASY,
          maxPlays: 2,
          marks: 4,
          subQuestions: [
            {
              id: 'lq1',
              prompt: 'What is the sprint deadline?',
              questionKind: 'MCQ',
              options: ['Monday', 'Friday'],
              correctAnswer: 'Friday',
              marks: 2,
            },
            {
              id: 'lq2',
              prompt: 'Fill in the missing word: Deploy to ___',
              questionKind: 'FILL_BLANK',
              options: [],
              correctAnswer: 'staging',
              marks: 2,
            },
          ],
        },
        {
          questionGroupId: 'r1-read-1',
          version: 1,
          isLatest: true,
          roundType: RoundType.COMMUNICATION,
          subType: QuestionSubType.READING,
          title: 'Cloud Architecture Passage',
          prompt: 'Read the passage.',
          passage: 'Stateless services scale horizontally.',
          difficulty: DifficultyLevel.EASY,
          marks: 2,
          subQuestions: [
            {
              id: 'rq1',
              prompt: 'Stateless services scale horizontally.',
              questionKind: 'TRUE_FALSE',
              options: ['True', 'False'],
              correctAnswer: 'True',
              marks: 2,
            },
          ],
        },
        {
          questionGroupId: 'r1-speak-1',
          version: 1,
          isLatest: true,
          roundType: RoundType.COMMUNICATION,
          subType: QuestionSubType.SPEAKING,
          title: 'Self Introduction',
          prompt: 'Introduce yourself and your final year project.',
          prepSeconds: 15,
          durationSeconds: 60,
          marks: 25,
        },
        {
          questionGroupId: 'r1-write-1',
          version: 1,
          isLatest: true,
          roundType: RoundType.COMMUNICATION,
          subType: QuestionSubType.WRITING,
          title: 'Client Follow-up Email',
          prompt: 'Write a concise status email to a client.',
          wordLimitMin: 10,
          wordLimitMax: 200,
          marks: 25,
        },
      ],
    });
  });

  it('enforces listening play limits, auto-grades L/R, and completes double-evaluation for S/W', async () => {
    const startRes = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ roundType: RoundType.COMMUNICATION });
    expect(startRes.status).toBe(201);
    const attempt = startRes.body.data;
    expect(attempt.questions).toHaveLength(4);

    const qListen = attempt.questions.find(
      (q: { subType: string }) => q.subType === QuestionSubType.LISTENING
    );
    const qRead = attempt.questions.find(
      (q: { subType: string }) => q.subType === QuestionSubType.READING
    );
    const qSpeak = attempt.questions.find(
      (q: { subType: string }) => q.subType === QuestionSubType.SPEAKING
    );
    const qWrite = attempt.questions.find(
      (q: { subType: string }) => q.subType === QuestionSubType.WRITING
    );

    // Play limit enforcement: maxPlays = 2
    const play1 = await request(app)
      .post(`/api/v1/attempts/${attempt.id}/audio-play`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ questionId: qListen.id });
    expect(play1.status).toBe(200);
    expect(play1.body.data.playCount).toBe(1);

    const play2 = await request(app)
      .post(`/api/v1/attempts/${attempt.id}/audio-play`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ questionId: qListen.id });
    expect(play2.status).toBe(200);
    expect(play2.body.data.playCount).toBe(2);

    const play3 = await request(app)
      .post(`/api/v1/attempts/${attempt.id}/audio-play`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ questionId: qListen.id });
    expect(play3.status).toBe(403);
    expect(play3.body.code).toBe('PLAY_LIMIT_REACHED');

    // Upload speaking audio
    const uploadRes = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${studentToken}`)
      .field('category', 'SPEAKING_RECORDING')
      .attach('file', Buffer.from('FAKE_WEBM_AUDIO'), {
        filename: 'speech.webm',
        contentType: 'audio/webm',
      });
    expect(uploadRes.status).toBe(201);
    const audioAssetId = uploadRes.body.data.id;

    // Autosave all LSRW responses
    await request(app)
      .put(`/api/v1/attempts/${attempt.id}/autosave`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [
          {
            questionId: qListen.id,
            subAnswers: { lq1: 'Friday', lq2: 'STAGING' },
            timeSpentSec: 30,
            visited: true,
          },
          {
            questionId: qRead.id,
            subAnswers: { rq1: 'true' },
            timeSpentSec: 20,
            visited: true,
          },
          {
            questionId: qSpeak.id,
            audioAssetId,
            timeSpentSec: 45,
            visited: true,
          },
          {
            questionId: qWrite.id,
            textAnswer: 'Dear client, our sprint release is scheduled for Friday on staging.',
            timeSpentSec: 60,
            visited: true,
          },
        ],
      });

    // Submit Round 1 -> L (4) + R (2) = 6 autoScore, status PENDING_EVAL
    const submitRes = await request(app)
      .post(`/api/v1/attempts/${attempt.id}/submit`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe(AttemptStatus.PENDING_EVAL);
    expect(submitRes.body.data.autoScore).toBe(6);

    // Faculty 1 opens evaluation queue
    const queueRes = await request(app)
      .get('/api/v1/evaluations/faculty/queue')
      .set('Authorization', `Bearer ${faculty1Token}`);
    expect(queueRes.status).toBe(200);
    expect(queueRes.body.data).toHaveLength(2);

    const speakTask = queueRes.body.data.find((t: { subType: string }) => t.subType === 'SPEAKING');
    const writeTask = queueRes.body.data.find((t: { subType: string }) => t.subType === 'WRITING');
    expect(speakTask.doubleEvaluation).toBe(true);
    expect(speakTask.audioAssetId).toBe(audioAssetId);

    // Faculty 1 scores Speaking (all 4/5 -> 20/25) & Writing (all 4/5 -> 20/25) -> IN_REVIEW
    const f1Speak = await request(app)
      .post(`/api/v1/evaluations/faculty/${speakTask.id}/review`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        scoresByCriterion: {
          fluency: 4,
          pronunciation: 4,
          vocabulary: 4,
          confidence: 4,
          relevance: 4,
        },
        comment: 'Clear delivery',
      });
    expect(f1Speak.status).toBe(200);
    expect(f1Speak.body.data.status).toBe(EvaluationStatus.IN_REVIEW);

    await request(app)
      .post(`/api/v1/evaluations/faculty/${writeTask.id}/review`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        scoresByCriterion: { grammar: 4, structure: 4, relevance: 4, vocabulary: 4, tone: 4 },
        comment: 'Concise email',
      });

    // Faculty 2 scores Speaking (all 5/5 -> 25/25) & Writing (all 2/5 -> 10/25) -> COMPLETED & averaged!
    const f2Speak = await request(app)
      .post(`/api/v1/evaluations/faculty/${speakTask.id}/review`)
      .set('Authorization', `Bearer ${faculty2Token}`)
      .send({
        scoresByCriterion: {
          fluency: 5,
          pronunciation: 5,
          vocabulary: 5,
          confidence: 5,
          relevance: 5,
        },
        comment: 'Excellent confidence',
      });
    expect(f2Speak.status).toBe(200);
    expect(f2Speak.body.data.status).toBe(EvaluationStatus.COMPLETED);
    expect(f2Speak.body.data.finalAveragedScore).toBe(22.5);

    const f2Write = await request(app)
      .post(`/api/v1/evaluations/faculty/${writeTask.id}/review`)
      .set('Authorization', `Bearer ${faculty2Token}`)
      .send({
        scoresByCriterion: { grammar: 2, structure: 2, relevance: 2, vocabulary: 2, tone: 2 },
        comment: 'Too brief',
      });
    expect(f2Write.status).toBe(200);
    expect(f2Write.body.data.finalAveragedScore).toBe(15);

    // Student result now EVALUATED with 6 (L+R) + 22.5 (S) + 15 (W) = 43.5
    const resultRes = await request(app)
      .get(`/api/v1/attempts/${attempt.id}/result`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(resultRes.status).toBe(200);
    expect(resultRes.body.data.attempt.status).toBe(AttemptStatus.EVALUATED);
    expect(resultRes.body.data.attempt.finalScore).toBe(43.5);
    expect(resultRes.body.data.evaluationTasks).toHaveLength(2);

    const listenReview = resultRes.body.data.reviews.find(
      (r: { subType?: string }) => r.subType === QuestionSubType.LISTENING
    );
    expect(listenReview?.isCorrect).toBe(true);
    expect(listenReview?.marksAwarded).toBe(4);
    expect(listenReview?.subQuestionReviews).toHaveLength(2);
    expect(listenReview?.subQuestionReviews[0].correctAnswer).toBe('Friday');

    const speakReview = resultRes.body.data.reviews.find(
      (r: { subType?: string }) => r.subType === QuestionSubType.SPEAKING
    );
    expect(speakReview?.evaluationStatus).toBe(EvaluationStatus.COMPLETED);
    expect(speakReview?.marksAwarded).toBe(22.5);
  });
});
