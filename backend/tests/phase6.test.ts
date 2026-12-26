import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AIProvider,
  DifficultyLevel,
  PortalType,
  ProgrammingLanguage,
  QuestionSubType,
  RoundType,
  UserRole,
} from '@mock/types';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { aiRound5Service } from '../src/services/ai-round5.service';
import { compilerService } from '../src/services/compiler.service';
import { clearTestDb, startTestDb, TestDbContext } from './test-db';

describe('Phase 6: Round 5 AI-Assisted Coding, Encrypted Keys & Timeline Replay', () => {
  let dbCtx: TestDbContext;
  const app = createApp();
  let adminToken = '';
  let studentToken = '';

  beforeAll(async () => {
    dbCtx = await startTestDb();
  });

  afterAll(async () => {
    await dbCtx.stop();
  });

  afterEach(() => {
    aiRound5Service.resetAdapter();
    compilerService.resetExecutor();
  });

  beforeEach(async () => {
    await clearTestDb();

    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    await prisma.user.createMany({
      data: [
        {
          name: 'Admin User',
          email: 'admin@r5.edu',
          passwordHash,
          role: UserRole.SUPER_ADMIN,
        },
        {
          name: 'Student R5',
          email: 'student@r5.edu',
          passwordHash,
          role: UserRole.STUDENT,
        },
      ],
    });

    const aLog = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@r5.edu',
      password: 'TestPass123!',
      portal: PortalType.ADMIN,
    });
    adminToken = aLog.body.data.tokens.accessToken;

    const sLog = await request(app).post('/api/v1/auth/login').send({
      email: 'student@r5.edu',
      password: 'TestPass123!',
      portal: PortalType.CANDIDATE,
    });
    studentToken = sLog.body.data.tokens.accessToken;
  });

  it('encrypts Round 5 API key at rest, restricts AI to Round 5, and logs timeline + usage', async () => {
    // 1. Admin configures Round 5 AI key
    const rawKey = 'sk-test-secret-key-7890';
    const cfgRes = await request(app)
      .put('/api/v1/configs/ai-round5')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        provider: AIProvider.OPENAI,
        model: 'gpt-4o-mini',
        apiKey: rawKey,
        systemPromptTemplate: 'Help the candidate reason through edge cases.',
        evaluationRubricPrompt: 'Check prompt clarity, refinement, and verification.',
        temperature: 0.2,
        maxTokensPerSession: 10000,
        costPer1kInputUsd: 0.001,
        costPer1kOutputUsd: 0.002,
        isActive: true,
      });
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.data.maskedApiKey).toBe('sk-t...7890');
    expect(cfgRes.body.data.hasApiKey).toBe(true);

    // Verify stored key in DB is AES-256-GCM encrypted (not plaintext)
    const dbCfg = await prisma.aIConfig.findFirst();
    expect(dbCfg?.encryptedApiKey).toBeDefined();
    expect(dbCfg?.encryptedApiKey).not.toContain(rawKey);
    expect(dbCfg?.encryptedApiKey?.split(':')).toHaveLength(3);

    // 2. Seed Round 3 MCQ & Round 5 AI Coding task
    const r3Q = await prisma.question.create({
      data: {
        questionGroupId: 'r3-q1',
        version: 1,
        isLatest: true,
        roundType: RoundType.TECHNICAL,
        subType: QuestionSubType.MCQ,
        title: 'R3 MCQ',
        prompt: 'Pick A',
        options: ['A', 'B'],
        correctOptionIndex: 0,
        difficulty: DifficultyLevel.EASY,
        marks: 1,
      },
    });

    await prisma.question.create({
      data: {
        questionGroupId: 'r5-q1',
        version: 1,
        isLatest: true,
        roundType: RoundType.AI_CODING,
        subType: QuestionSubType.AI_CODING,
        title: 'Rate Limiter Bucket',
        prompt: 'Implement token bucket rate limiter.',
        specText: 'Handle burst=0 edge case carefully.',
        hasDeliberateTrap: true,
        trapDescription: 'AI often divides by zero when burst=0.',
        difficulty: DifficultyLevel.MEDIUM,
        marks: 100,
        sampleCases: [{ input: '5 10', expectedOutput: 'OK', isHidden: false }],
        hiddenCases: [{ input: '0 10', expectedOutput: 'REJECT', isHidden: true }],
      },
    });

    // Block AI assistant on Round 3 attempt
    const r3Start = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ roundType: RoundType.TECHNICAL });
    const r3Blocked = await request(app)
      .post(`/api/v1/ai-coding/${r3Start.body.data.id}/prompt`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ questionId: r3Q.id, prompt: 'Solve this MCQ' });
    expect(r3Blocked.status).toBe(403);
    expect(r3Blocked.body.code).toBe('AI_ROUND5_ONLY');

    // Mock AI & Compiler adapters
    aiRound5Service.setAdapter(async () => ({
      text: 'Here is an initial implementation handling edge cases:\n```python\ndef check(burst, req):\n    return "OK" if burst > 0 else "REJECT"\n```',
      promptTokens: 500,
      completionTokens: 250,
    }));

    compilerService.setExecutor(async ({ cases }) => ({
      compileError: null,
      results: cases.map((c) => ({
        stdout: c.input.startsWith('0') ? 'REJECT\n' : 'OK\n',
        stderr: '',
        exitCode: 0,
        timedOut: false,
        durationMs: 10,
      })),
    }));

    // 3. Start Round 5 and run collaborative workflow
    const r5Start = await request(app)
      .post('/api/v1/attempts/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ roundType: RoundType.AI_CODING });
    expect(r5Start.status).toBe(201);
    const attemptId = r5Start.body.data.id;
    const qId = r5Start.body.data.questions[0].id;

    // Prompt 1
    const p1 = await request(app)
      .post(`/api/v1/ai-coding/${attemptId}/prompt`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        questionId: qId,
        prompt: 'What edge cases should I handle for burst=0 input constraints?',
        currentCode: '',
        language: 'python',
      });
    expect(p1.status).toBe(200);
    expect(p1.body.data.suggestedCode).toContain('def check');

    // Accept AI code + manually edit code (avoids over-reliance penalty)
    await request(app)
      .post(`/api/v1/ai-coding/${attemptId}/event`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        questionId: qId,
        type: 'CODE_ACCEPT',
        codeSnapshot: p1.body.data.suggestedCode,
        language: 'python',
      });

    const editedCode = `${p1.body.data.suggestedCode}\nb, r = map(int, input().split())\nprint(check(b, r))`;
    await request(app)
      .post(`/api/v1/ai-coding/${attemptId}/event`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        questionId: qId,
        type: 'CODE_EDIT',
        codeSnapshot: editedCode,
        language: 'python',
      });

    // Prompt 2 (iterative refinement)
    await request(app)
      .post(`/api/v1/ai-coding/${attemptId}/prompt`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        questionId: qId,
        prompt: 'Can you verify time complexity O(1) and test boundary input?',
        currentCode: editedCode,
        language: 'python',
      });

    // Submit code via Docker sandbox
    const codeSub = await request(app)
      .post(`/api/v1/attempts/${attemptId}/code/submit`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        questionId: qId,
        language: ProgrammingLanguage.PYTHON,
        code: editedCode,
      });
    expect(codeSub.status).toBe(200);
    expect(codeSub.body.data.passedCount).toBe(2);

    // Finalize attempt
    const finishRes = await request(app)
      .post(`/api/v1/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(finishRes.status).toBe(200);

    const resultRes = await request(app)
      .get(`/api/v1/attempts/${attemptId}/result`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(resultRes.status).toBe(200);
    const log = resultRes.body.data.aiSessionLog;
    expect(log).toBeDefined();
    expect(log.outcomeScore).toBe(100);
    expect(log.collabScore).toBeGreaterThan(60);
    expect(log.collaborationMetrics.overReliancePenalty).toBe(0);
    expect(log.events.map((e: { type: string }) => e.type)).toEqual([
      'PROMPT',
      'AI_RESPONSE',
      'CODE_ACCEPT',
      'CODE_EDIT',
      'PROMPT',
      'AI_RESPONSE',
      'RUN',
    ]);

    // Super Admin usage dashboard reflects tokens & USD cost
    const usageRes = await request(app)
      .get('/api/v1/ai-coding/admin/usage')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(usageRes.status).toBe(200);
    expect(usageRes.body.data.totalRequests).toBe(2);
    expect(usageRes.body.data.totalPromptTokens).toBe(1000);
    expect(usageRes.body.data.totalCostUsd).toBeGreaterThan(0);
  });
});
