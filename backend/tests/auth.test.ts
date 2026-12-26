import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PortalType, UserRole } from '@mock/types';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { authService } from '../src/modules/auth/auth.service';
import { clearTestDb, startTestDb, TestDbContext } from './test-db';

describe('Phase 1: Auth, Refresh Rotation & RBAC', () => {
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

  it('registers a student, fetches /me, and updates profile', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Student',
      email: 'alice@college.edu',
      password: 'Password123!',
      rollNumber: 'CS2026-01',
      year: 4,
      skills: ['TypeScript', 'DSA'],
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.role).toBe(UserRole.STUDENT);
    const { accessToken } = regRes.body.data.tokens;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('alice@college.edu');

    const updateRes = await request(app)
      .patch('/api/v1/users/profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ skills: ['TypeScript', 'DSA', 'MongoDB'], year: 4 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.skills).toContain('MongoDB');
  });

  it('rotates refresh tokens and revokes family on token reuse', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Bob Student',
      email: 'bob@college.edu',
      password: 'Password123!',
    });

    const firstRefresh = regRes.body.data.tokens.refreshToken;

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(refreshRes.status).toBe(200);
    const secondRefresh = refreshRes.body.data.tokens.refreshToken;
    expect(secondRefresh).not.toBe(firstRefresh);

    // Replaying firstRefresh must trigger reuse detection and revoke secondRefresh too
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.code).toBe('REFRESH_REUSE_DETECTED');

    const revokedFollowUp = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: secondRefresh });
    expect(revokedFollowUp.status).toBe(401);
  });

  it('enforces strict portal & role RBAC isolation', async () => {
    const adminPasswordHash = await bcrypt.hash('AdminPass123!', 10);
    await prisma.user.create({
      data: {
        name: 'Platform Admin',
        email: 'admin@college.edu',
        passwordHash: adminPasswordHash,
        role: UserRole.SUPER_ADMIN,
        isActive: true,
      },
    });

    // Student cannot log in to ADMIN portal
    await request(app).post('/api/v1/auth/register').send({
      name: 'Charlie Student',
      email: 'charlie@college.edu',
      password: 'Password123!',
    });

    const studentOnAdminPortal = await request(app).post('/api/v1/auth/login').send({
      email: 'charlie@college.edu',
      password: 'Password123!',
      portal: PortalType.ADMIN,
    });
    expect(studentOnAdminPortal.status).toBe(403);

    // Student token cannot access /api/v1/audit
    const studentLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'charlie@college.edu',
      password: 'Password123!',
      portal: PortalType.CANDIDATE,
    });
    const studentAccess = studentLogin.body.data.tokens.accessToken;

    const studentAuditAttempt = await request(app)
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${studentAccess}`);
    expect(studentAuditAttempt.status).toBe(403);

    // Super Admin cannot log in to CANDIDATE portal, only ADMIN portal
    const adminOnCandidatePortal = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@college.edu',
      password: 'AdminPass123!',
      portal: PortalType.CANDIDATE,
    });
    expect(adminOnCandidatePortal.status).toBe(403);

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@college.edu',
      password: 'AdminPass123!',
      portal: PortalType.ADMIN,
    });
    expect(adminLogin.status).toBe(200);
    const adminAccess = adminLogin.body.data.tokens.accessToken;

    const adminAuditAttempt = await request(app)
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${adminAccess}`);
    expect(adminAuditAttempt.status).toBe(200);
    expect(adminAuditAttempt.body.data.length).toBeGreaterThan(0);
  });

  it('supports default admin login with id "admin" and password "admin123"', async () => {
    await authService.ensureDefaultAdmin();

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin',
      password: 'admin123',
      portal: PortalType.ADMIN,
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.data.user.email).toBe('admin');
    expect(adminLogin.body.data.user.role).toBe(UserRole.SUPER_ADMIN);

    // Non-email identifier still rejected on Candidate portal
    const candidateNonEmail = await request(app).post('/api/v1/auth/login').send({
      email: 'admin',
      password: 'admin123',
      portal: PortalType.CANDIDATE,
    });
    expect(candidateNonEmail.status).toBe(400);
  });
});
