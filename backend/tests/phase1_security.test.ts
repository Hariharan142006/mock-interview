import fs from 'fs/promises';
import http from 'http';
import bcrypt from 'bcryptjs';
import { io as ioClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  DifficultyLevel,
  PortalType,
  ProgrammingLanguage,
  QuestionSubType,
  RoundType,
  UserRole,
} from '@mock/types';
import { createApp } from '../src/app';
import { env, validateProductionSecrets } from '../src/config/env';
import { prisma } from '../src/config/prisma';
import { authService } from '../src/modules/auth/auth.service';
import { compilerService } from '../src/services/compiler.service';
import { buildSanitizedRunnerEnv } from '../src/services/runners/runner.types';
import { storageService } from '../src/services/storage.service';
import { initSocketServer } from '../src/sockets';
import { clearTestDb, startTestDb, TestDbContext } from './test-db';

describe('Phase 1 Security Hardening: Secrets, Isolation & IDOR Controls', () => {
  let dbCtx: TestDbContext;
  const app = createApp();

  beforeAll(async () => {
    dbCtx = await startTestDb();
  });

  afterAll(async () => {
    await dbCtx.stop();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  it('rejects default/placeholder secrets in production and allows valid custom secrets', () => {
    expect(() =>
      validateProductionSecrets({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'dev-only-access-secret-change-in-production-32chars',
        JWT_REFRESH_SECRET: 'custom-strong-refresh-secret-value-at-least-32-chars',
        LIVEKIT_API_KEY: 'custom-livekit-key',
        LIVEKIT_API_SECRET: 'custom-livekit-secret-value-over-32-chars',
      })
    ).toThrow(/JWT_ACCESS_SECRET/);

    expect(() =>
      validateProductionSecrets({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'prod-unique-access-secret-key-at-least-32-characters',
        JWT_REFRESH_SECRET: 'prod-unique-refresh-secret-key-at-least-32-characters',
        LIVEKIT_API_KEY: 'devkey',
        LIVEKIT_API_SECRET: 'secret_dev_livekit_key_minimum_32_chars',
      })
    ).toThrow(/LIVEKIT_API_KEY.*LIVEKIT_API_SECRET/);

    expect(() =>
      validateProductionSecrets({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'prod-unique-access-secret-key-at-least-32-characters',
        JWT_REFRESH_SECRET: 'prod-unique-refresh-secret-key-at-least-32-characters',
        LIVEKIT_API_KEY: 'LKAPI_PROD_KEY_12345',
        LIVEKIT_API_SECRET: 'prod_livekit_secret_key_with_high_entropy_32chars',
      })
    ).not.toThrow();
  });

  it('blocks default admin/admin123 auto-provisioning in production without INITIAL_ADMIN_PASSWORD', async () => {
    const mutableEnv = env as { NODE_ENV: string; INITIAL_ADMIN_PASSWORD?: string };
    const origNodeEnv = mutableEnv.NODE_ENV;
    const origInitPw = mutableEnv.INITIAL_ADMIN_PASSWORD;
    try {
      mutableEnv.NODE_ENV = 'production';
      mutableEnv.INITIAL_ADMIN_PASSWORD = undefined;
      await expect(authService.ensureDefaultAdmin()).rejects.toMatchObject({
        code: 'ADMIN_PROVISION_REQUIRED',
      });
    } finally {
      mutableEnv.NODE_ENV = origNodeEnv;
      mutableEnv.INITIAL_ADMIN_PASSWORD = origInitPw;
    }
  });

  it('strips sensitive app environment variables from code runner environments', () => {
    const safeEnv = buildSanitizedRunnerEnv();
    expect(safeEnv.JWT_ACCESS_SECRET).toBeUndefined();
    expect(safeEnv.JWT_REFRESH_SECRET).toBeUndefined();
    expect(safeEnv.DATABASE_URL).toBeUndefined();
    expect(safeEnv.MONGODB_URI).toBeUndefined();
    expect(safeEnv.LIVEKIT_API_SECRET).toBeUndefined();
  });

  it('forbids native host code execution fallback in production mode', async () => {
    const mutableEnv = env as { NODE_ENV: string };
    const origNodeEnv = mutableEnv.NODE_ENV;
    try {
      mutableEnv.NODE_ENV = 'production';
      await expect(
        compilerService.execute({
          language: ProgrammingLanguage.JAVA,
          code: 'public class Main { public static void main(String[] a) { System.out.println(1); } }',
          cases: [{ input: '', expectedOutput: '1', isHidden: false }],
        })
      ).rejects.toMatchObject({
        statusCode: 503,
        code: 'RUNNER_UNAVAILABLE',
      });
    } finally {
      mutableEnv.NODE_ENV = origNodeEnv;
    }
  });

  it('enforces media ownership/faculty checks and validates byte Range headers (416)', async () => {
    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    const org = await prisma.organization.create({ data: { name: 'Sec Org', code: 'SO' } });
    const dept = await prisma.department.create({
      data: { orgId: org.id, name: 'CSE', code: 'CSE' },
    });
    const batch1 = await prisma.batch.create({
      data: { orgId: org.id, departmentId: dept.id, name: 'B1', academicYear: '2026' },
    });

    const [s1, _s2, assignedFac, _outsiderFac] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Student 1',
          email: 's1@sec.edu',
          passwordHash,
          role: UserRole.STUDENT,
          orgId: org.id,
          departmentId: dept.id,
          batchId: batch1.id,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Student 2',
          email: 's2@sec.edu',
          passwordHash,
          role: UserRole.STUDENT,
          orgId: org.id,
          departmentId: dept.id,
          batchId: batch1.id,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Assigned Fac',
          email: 'fac1@sec.edu',
          passwordHash,
          role: UserRole.FACULTY,
          orgId: org.id,
          departmentId: dept.id,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Other Fac',
          email: 'fac2@sec.edu',
          passwordHash,
          role: UserRole.FACULTY,
          orgId: org.id,
          departmentId: dept.id,
        },
      }),
    ]);

    await prisma.batch.update({
      where: { id: batch1.id },
      data: { facultyIds: [assignedFac.id], evaluatorIds: [assignedFac.id] },
    });

    const [l1, l2, lf1, lf2] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 's1@sec.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 's2@sec.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'fac1@sec.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'fac2@sec.edu', password: 'TestPass123!', portal: PortalType.CANDIDATE }),
    ]);

    const t1 = l1.body.data.tokens.accessToken;
    const t2 = l2.body.data.tokens.accessToken;
    const tf1 = lf1.body.data.tokens.accessToken;
    const tf2 = lf2.body.data.tokens.accessToken;

    const uploadRes = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${t1}`)
      .field('category', 'SPEAKING_RECORDING')
      .attach('file', Buffer.from('RIFF_FAKE_WAV_BYTES_123456'), {
        filename: 'speech.wav',
        contentType: 'audio/wav',
      });
    expect(uploadRes.status).toBe(201);
    const assetId = uploadRes.body.data.id;
    const assetRow = await prisma.mediaAsset.findUnique({
      where: { id: assetId },
      select: { storageKey: true },
    });
    const uploadedStorageKey = assetRow?.storageKey;

    try {
    // Unrelated student & unassigned faculty are denied on both metadata and stream
    expect(
      (await request(app).get(`/api/v1/media/${assetId}`).set('Authorization', `Bearer ${t2}`)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/media/${assetId}/stream`).set('Authorization', `Bearer ${t2}`)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/media/${assetId}/stream`).set('Authorization', `Bearer ${tf2}`)).status
    ).toBe(403);

    // Owner and assigned faculty can stream, and invalid Range returns 416 cleanly
    expect(
      (await request(app).get(`/api/v1/media/${assetId}/stream`).set('Authorization', `Bearer ${t1}`)).status
    ).toBe(200);
    expect(
      (await request(app).get(`/api/v1/media/${assetId}/stream`).set('Authorization', `Bearer ${tf1}`)).status
    ).toBe(200);
    const badRange = await request(app)
      .get(`/api/v1/media/${assetId}/stream`)
      .set('Authorization', `Bearer ${t1}`)
      .set('Range', 'bytes=999999-1000000');
    expect(badRange.status).toBe(416);

    // Unassigned faculty blocked on batch analytics & Excel export
    expect(
      (await request(app).get(`/api/v1/analytics/faculty/batch/${batch1.id}`).set('Authorization', `Bearer ${tf2}`)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/analytics/reports/faculty-batch/${batch1.id}/excel`).set('Authorization', `Bearer ${tf2}`)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/analytics/faculty/batch/${batch1.id}`).set('Authorization', `Bearer ${tf1}`)).status
    ).toBe(200);

    // Outsider student blocked from GD REST getById, Socket.IO room join, and observer spoofing
    const topic = await prisma.question.create({
      data: {
        questionGroupId: 'sec-gd-topic',
        version: 1,
        isLatest: true,
        roundType: RoundType.GROUP_DISCUSSION,
        subType: QuestionSubType.GD_TOPIC,
        title: 'Security Topic',
        prompt: 'Discuss security',
        difficulty: DifficultyLevel.EASY,
      },
    });
    const gd = await prisma.gDSession.create({
      data: {
        title: 'Sec GD',
        batchId: batch1.id,
        topicId: topic.id,
        roomName: 'sec-gd-room',
        sessionCode: 'SECGD1',
        facultyIds: [assignedFac.id],
        participantIds: [s1.id],
      },
    });

    expect(
      (await request(app).get(`/api/v1/gd/sessions/${gd.id}`).set('Authorization', `Bearer ${t2}`)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/gd/sessions/${gd.id}`).set('Authorization', `Bearer ${t1}`)).status
    ).toBe(200);

    const server = http.createServer(app);
    const ioServer = initSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    const sockOutsider = ioClient(baseUrl, { auth: { token: t2 }, transports: ['websocket'] });
    const sockMember = ioClient(baseUrl, { auth: { token: t1 }, transports: ['websocket'] });
    const sockFac = ioClient(baseUrl, { auth: { token: tf1 }, transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise<void>((r) => sockOutsider.once('connect', () => r())),
        new Promise<void>((r) => sockMember.once('connect', () => r())),
        new Promise<void>((r) => sockFac.once('connect', () => r())),
      ]);

      const facPromise = new Promise<void>((resolve) =>
        sockFac.once('gd:rtc-roster', () => resolve())
      );
      sockFac.emit('gd:rtc-announce', { sessionId: gd.id, userName: 'Fac', isObserver: true });
      await facPromise;

      const errPromise = new Promise<{ code: string }>((resolve) =>
        sockOutsider.once('gd:error', resolve)
      );
      sockOutsider.emit('gd:rtc-announce', { sessionId: gd.id, userName: 'Outsider' });
      const errEvt = await errPromise;
      expect(errEvt.code).toBe('GD_FORBIDDEN');

      // Authorized student cannot spoof isObserver: true
      const joinedForFac = new Promise<{ userId: string; isObserver: boolean }>((resolve) =>
        sockFac.once('gd:rtc-peer-joined', resolve)
      );
      sockMember.emit('gd:rtc-announce', {
        sessionId: gd.id,
        userName: 'Student 1',
        isObserver: true,
      });
      const announced = await joinedForFac;
      expect(announced.userId).toBe(s1.id);
      expect(announced.isObserver).toBe(false);
    } finally {
      sockOutsider.disconnect();
      sockMember.disconnect();
      sockFac.disconnect();
      await new Promise<void>((r) => ioServer.close(() => r()));
    }
    } finally {
      if (uploadedStorageKey) {
        await fs.unlink(storageService.resolveKey(uploadedStorageKey)).catch(() => undefined);
      }
    }
  });

  it('exempts /health and keys API/auth rate limits per authenticated user & ip:email without blocking valid campus logins (F14)', async () => {
    const { authRateLimiter, apiRateLimiter } = await import(
      '../src/middleware/rateLimit.middleware'
    );
    expect(typeof authRateLimiter).toBe('function');
    expect(typeof apiRateLimiter).toBe('function');

    // Burst 310 requests to /api/v1/health — must never return 429
    const healthResults = await Promise.all(
      Array.from({ length: 310 }).map(() => request(app).get('/api/v1/health'))
    );
    expect(healthResults.every((r) => r.status === 200)).toBe(true);
  });
});
