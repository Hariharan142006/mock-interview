import { User } from '@prisma/client';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  AuthTokens,
  JwtAccessPayload,
  LoginRequest,
  PortalType,
  RegisterRequest,
  UserProfile,
  UserRole,
} from '@mock/types';
import { env } from '../../config/env';
import { isValidObjectId, prisma } from '../../config/prisma';
import { AppError } from '../../utils/AppError';
import { toUserProfile } from '../../utils/prisma-mappers';
import { auditService } from '../audit/audit.service';

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function isPortalRoleAllowed(role: UserRole, portal: PortalType): boolean {
  if (portal === PortalType.ADMIN) {
    return role === UserRole.SUPER_ADMIN;
  }
  return role === UserRole.STUDENT || role === UserRole.FACULTY;
}

function parseAccessExpirySeconds(expr: string): number {
  const match = /^(\d+)([smhd])$/.exec(expr.trim());
  if (!match) return 900;
  const val = Number(match[1]);
  const unit = match[2];
  if (unit === 's') return val;
  if (unit === 'm') return val * 60;
  if (unit === 'h') return val * 3600;
  return val * 86400;
}

function signAccessToken(user: User, portal: PortalType): string {
  const payload: JwtAccessPayload = {
    sub: user.id,
    role: user.role as UserRole,
    portal,
    orgId: user.orgId ?? undefined,
    departmentId: user.departmentId ?? undefined,
    batchId: user.batchId ?? undefined,
  };

  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

async function issueTokenPair(
  user: User,
  portal: PortalType,
  familyId: string = crypto.randomUUID()
): Promise<AuthTokens> {
  const accessToken = signAccessToken(user, portal);
  const rawRefreshToken = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(rawRefreshToken),
      familyId,
      portal,
      expiresAt,
    },
  });

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    expiresInSeconds: parseAccessExpirySeconds(env.JWT_ACCESS_EXPIRES_IN),
  };
}

export const authService = {
  async registerStudent(
    input: RegisterRequest,
    meta?: { ip?: string; userAgent?: string }
  ): Promise<{ user: UserProfile; tokens: AuthTokens }> {
    const email = input.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await prisma.user.create({
      data: {
        name: input.name.trim(),
        email,
        passwordHash,
        role: UserRole.STUDENT,
        rollNumber: input.rollNumber?.trim(),
        year: input.year,
        skills: input.skills ?? [],
        isActive: true,
      },
    });

    const tokens = await issueTokenPair(user, PortalType.CANDIDATE);

    await auditService.record({
      actorId: user.id,
      actorRole: user.role as UserRole,
      action: 'AUTH_REGISTER',
      resourceType: 'User',
      resourceId: user.id,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });

    return { user: toUserProfile(user), tokens };
  },

  async login(
    input: LoginRequest,
    meta?: { ip?: string; userAgent?: string }
  ): Promise<{ user: UserProfile; tokens: AuthTokens }> {
    const email = input.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new AppError('Your account has been deactivated', 403, 'ACCOUNT_INACTIVE');
    }

    if (!isPortalRoleAllowed(user.role as UserRole, input.portal)) {
      throw new AppError(
        'Your role is not permitted to sign in to this portal',
        403,
        'PORTAL_FORBIDDEN'
      );
    }

    const isMatch = await bcrypt.compare(input.password, user.passwordHash);
    if (!isMatch) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await issueTokenPair(updatedUser, input.portal);

    await auditService.record({
      actorId: updatedUser.id,
      actorRole: updatedUser.role as UserRole,
      action: 'AUTH_LOGIN',
      resourceType: 'User',
      resourceId: updatedUser.id,
      after: { portal: input.portal },
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });

    return { user: toUserProfile(updatedUser), tokens };
  },

  async refresh(rawRefreshToken: string): Promise<{ user: UserProfile; tokens: AuthTokens }> {
    if (!rawRefreshToken) {
      throw new AppError('Refresh token is required', 401, 'REFRESH_MISSING');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });

    if (!stored) {
      throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH');
    }

    if (stored.revokedAt) {
      await prisma.refreshToken.updateMany({
        where: {
          familyId: stored.familyId,
          OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }],
        },
        data: { revokedAt: new Date() },
      });
      throw new AppError(
        'Refresh token reuse detected. Please sign in again.',
        401,
        'REFRESH_REUSE_DETECTED'
      );
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new AppError('Refresh token expired', 401, 'REFRESH_EXPIRED');
    }

    const user = await prisma.user.findUnique({ where: { id: stored.userId } });
    if (!user || !user.isActive) {
      throw new AppError('Account inactive or not found', 401, 'ACCOUNT_INACTIVE');
    }

    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await issueTokenPair(user, stored.portal as PortalType, stored.familyId);
    return { user: toUserProfile(user), tokens };
  },

  async logout(rawRefreshToken?: string): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = hashToken(rawRefreshToken);
    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (stored) {
      await prisma.refreshToken.updateMany({
        where: {
          familyId: stored.familyId,
          OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }],
        },
        data: { revokedAt: new Date() },
      });
    }
  },

  async ensureDefaultAdmin(): Promise<void> {
    if (env.NODE_ENV === 'production') {
      const existingAdminCount = await prisma.user.count({
        where: { role: UserRole.SUPER_ADMIN },
      });
      if (existingAdminCount > 0) return;

      if (!env.INITIAL_ADMIN_PASSWORD) {
        throw new AppError(
          'Super Admin provisioning required in production: set INITIAL_ADMIN_PASSWORD or create an admin user before booting.',
          500,
          'ADMIN_PROVISION_REQUIRED'
        );
      }

      const passwordHash = await bcrypt.hash(env.INITIAL_ADMIN_PASSWORD, 12);
      await prisma.user.create({
        data: {
          name: 'Super Admin',
          email: 'admin',
          passwordHash,
          role: UserRole.SUPER_ADMIN,
          isActive: true,
        },
      });
      return;
    }

    const existing = await prisma.user.findUnique({ where: { email: 'admin' } });
    if (existing) return;

    const legacyAdmin = await prisma.user.findFirst({
      where: { email: 'admin@ait.edu', role: UserRole.SUPER_ADMIN },
    });

    const devPassword = env.INITIAL_ADMIN_PASSWORD ?? 'admin123';
    const passwordHash = await bcrypt.hash(devPassword, 10);
    await prisma.user.create({
      data: {
        name: 'Super Admin',
        email: 'admin',
        passwordHash,
        role: UserRole.SUPER_ADMIN,
        orgId: legacyAdmin?.orgId ?? undefined,
        isActive: true,
      },
    });
  },

  async me(userId: string): Promise<UserProfile> {
    if (!isValidObjectId(userId)) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    return toUserProfile(user);
  },
};
