import http from 'http';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AttemptStatus,
  EvaluationStatus,
  PortalType,
  RoundType,
  UserRole,
} from '@mock/types';
import { createApp } from '../src/app';
import { resolveKeepAliveUrls } from '../src/config/env';
import { prisma } from '../src/config/prisma';
import {
  pingKeepAliveTargets,
  startKeepAliveJob,
  stopKeepAliveJob,
} from '../src/jobs/keepalive.job';
import { pdfService } from '../src/services/pdf.service';
import { clearTestDb, startTestDb, TestDbContext } from './test-db';

describe('Phase 5 Reliability: Request Error Mapping & Unicode PDF Export', () => {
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

  it('returns 403 CORS_ORIGIN_FORBIDDEN for unlisted origins and allows listed origins', async () => {
    const forbidden = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.untrusted.example');

    expect(forbidden.status).toBe(403);
    expect(forbidden.body.success).toBe(false);
    expect(forbidden.body.code).toBe('CORS_ORIGIN_FORBIDDEN');

    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:3000');

    expect(allowed.status).toBe(200);
    expect(allowed.body.data?.status).toBe('ok');
  });

  it('returns 400 INVALID_JSON on malformed JSON and 413 PAYLOAD_TOO_LARGE on oversized JSON', async () => {
    const malformed = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":"broken@example.com",');

    expect(malformed.status).toBe(400);
    expect(malformed.body.code).toBe('INVALID_JSON');

    const oversized = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a'.repeat(2_200_000), password: 'x' }));

    expect(oversized.status).toBe(413);
    expect(oversized.body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('returns 413 PAYLOAD_TOO_LARGE when an uploaded CSV exceeds Multer size limit', async () => {
    const passwordHash = await bcrypt.hash('AdminPass123!', 10);
    await prisma.user.create({
      data: {
        name: 'Super Admin',
        email: 'admin@test.edu',
        passwordHash,
        role: UserRole.SUPER_ADMIN,
      },
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@test.edu',
      password: 'AdminPass123!',
      portal: PortalType.ADMIN,
    });
    expect(loginRes.status).toBe(200);
    const adminToken = loginRes.body.data.tokens.accessToken as string;

    // csvUpload limit is 5 MiB; send 5.2 MiB CSV buffer
    const bigCsv = Buffer.from('name,email\n' + 'x,y@test.edu\n'.repeat(420_000));
    expect(bigCsv.byteLength).toBeGreaterThan(5 * 1024 * 1024);

    const uploadRes = await request(app)
      .post('/api/v1/users/admin/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', bigCsv, { filename: 'too-big.csv', contentType: 'text/csv' });

    expect(uploadRes.status).toBe(413);
    expect(uploadRes.body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('generates valid Unicode PDF scorecards and admin reports for non-Latin scripts (Tamil)', async () => {
    const pdfBuf = await pdfService.buildStudentScorecardPdf({
      studentName: 'தமிழ் வேட்பாளர் (Tamil Candidate)',
      studentEmail: 'tamil@candidate.edu',
      rollNumber: '2026TAM01',
      attempt: {
        id: 'att-unicode-1',
        userId: 'user-unicode-1',
        roundType: RoundType.APTITUDE,
        status: AttemptStatus.EVALUATED,
        evaluationStatus: EvaluationStatus.COMPLETED,
        startedAt: new Date('2026-12-26T00:00:00Z').toISOString(),
        submittedAt: new Date('2026-12-26T00:25:00Z').toISOString(),
        expiresAt: new Date('2026-12-26T00:45:00Z').toISOString(),
        autoScore: 18,
        finalScore: 18,
        maxPossibleScore: 20,
        questions: [],
        answers: [],
        sectionBreakdown: [
          {
            section: 'QUANT',
            score: 18,
            maxScore: 20,
            correctCount: 18,
            wrongCount: 2,
            accuracyPct: 90,
          },
        ],
        metrics: {
          accuracyPct: 90,
          avgTimePerQuestionSec: 42,
          batchPercentile: 95,
        },
        violationsCount: 0,
      },
    });

    expect(Buffer.isBuffer(pdfBuf)).toBe(true);
    expect(pdfBuf.byteLength).toBeGreaterThan(2000);
    expect(pdfBuf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    // Verify custom TrueType Unicode font subset was embedded rather than lossy WinAnsi Helvetica
    expect(pdfBuf.toString('latin1')).toContain('NirmalaUI');

    const adminReportBuf = await pdfService.buildAdminReportPdf({
      totalUsers: 120,
      totalAttempts: 45,
      roundAverages: [{ round: 'Aptitude', roundType: 6, avgPct: 82.5, attempts: 45 }],
      departmentComparisons: [{ department: 'தமிழ் கணினி (Tamil CS)', avgPct: 84, attempts: 20 }],
    });
    expect(adminReportBuf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('resolves deployment keep-alive targets cleanly and pings targets without throwing on failures', async () => {
    expect(
      resolveKeepAliveUrls({
        NODE_ENV: 'test',
        KEEPALIVE_ENABLED: 'auto',
        INSTABOX_URL: 'https://api.instabox.example.com',
        CANDIDATE_ORIGIN: 'https://portal.instabox.example.com',
        ADMIN_ORIGIN: 'http://localhost:3001',
      })
    ).toEqual([]);

    expect(
      resolveKeepAliveUrls({
        NODE_ENV: 'production',
        KEEPALIVE_ENABLED: 'auto',
        INSTABOX_URL: 'https://api.instabox.example.com',
        CANDIDATE_ORIGIN: 'https://portal.instabox.example.com',
        ADMIN_ORIGIN: 'http://localhost:3001',
      })
    ).toEqual([
      'https://api.instabox.example.com/api/v1/health',
      'https://portal.instabox.example.com/',
    ]);

    expect(
      resolveKeepAliveUrls({
        NODE_ENV: 'production',
        KEEPALIVE_ENABLED: 'false',
        KEEPALIVE_URLS: 'https://api.instabox.example.com/api/v1/health',
        CANDIDATE_ORIGIN: 'https://portal.instabox.example.com',
        ADMIN_ORIGIN: 'https://admin.instabox.example.com',
      })
    ).toEqual([]);

    const server = http.createServer((req, res) => {
      if (req.url === '/api/v1/health') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('{"status":"ok"}');
      } else {
        res.writeHead(503);
        res.end('busy');
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const okUrl = `http://127.0.0.1:${port}/api/v1/health`;
      const warnUrl = `http://127.0.0.1:${port}/down`;

      const pingRes = await pingKeepAliveTargets([okUrl, warnUrl]);
      expect(pingRes).toEqual([
        { url: okUrl, ok: true, status: 200 },
        { url: warnUrl, ok: false, status: 503 },
      ]);

      const started = startKeepAliveJob([okUrl], 300_000);
      expect(started).toEqual([okUrl]);
      stopKeepAliveJob();
    } finally {
      stopKeepAliveJob();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
