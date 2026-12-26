import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { UpdateProfileRequest, UserProfile, UserRole } from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { parseCsvRecords } from '../../services/excel.service';
import { AppError } from '../../utils/AppError';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { toUserProfile } from '../../utils/prisma-mappers';

export interface BulkImportSummary {
  createdCount: number;
  updatedCount: number;
  failedRows: Array<{ row: number; email?: string; reason: string }>;
}

export const usersService = {
  async getProfile(userId: string): Promise<UserProfile> {
    if (!isValidObjectId(userId)) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    return toUserProfile(user);
  },

  async updateProfile(userId: string, payload: UpdateProfileRequest): Promise<UserProfile> {
    if (!isValidObjectId(userId)) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
        ...(payload.rollNumber !== undefined ? { rollNumber: payload.rollNumber.trim() } : {}),
        ...(payload.year !== undefined ? { year: payload.year } : {}),
        ...(payload.skills !== undefined ? { skills: payload.skills } : {}),
      },
    });

    return toUserProfile(updated);
  },

  async listUsers(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query, 25);
    const where: Prisma.UserWhereInput = {};

    if (typeof query.role === 'string' && query.role) where.role = query.role;
    if (typeof query.orgId === 'string' && isValidObjectId(query.orgId)) {
      where.orgId = query.orgId;
    }
    if (typeof query.departmentId === 'string' && isValidObjectId(query.departmentId)) {
      where.departmentId = query.departmentId;
    }
    if (typeof query.batchId === 'string' && isValidObjectId(query.batchId)) {
      where.batchId = query.batchId;
    }
    if (query.isActive === 'true') where.isActive = true;
    if (query.isActive === 'false') where.isActive = false;

    if (typeof query.search === 'string' && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { rollNumber: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [docs, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);

    return {
      items: docs.map(toUserProfile),
      meta: buildPaginationMeta(page, limit, total),
    };
  },

  async adminCreateUser(input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    rollNumber?: string;
    orgId?: string;
    departmentId?: string;
    batchId?: string;
    year?: number;
    skills?: string[];
    isActive?: boolean;
  }): Promise<UserProfile> {
    const email = input.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError('User with this email already exists', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const doc = await prisma.user.create({
      data: {
        name: input.name.trim(),
        email,
        passwordHash,
        role: input.role,
        rollNumber: input.rollNumber?.trim(),
        orgId: input.orgId && isValidObjectId(input.orgId) ? input.orgId : undefined,
        departmentId:
          input.departmentId && isValidObjectId(input.departmentId)
            ? input.departmentId
            : undefined,
        batchId: input.batchId && isValidObjectId(input.batchId) ? input.batchId : undefined,
        year: input.year,
        skills: input.skills ?? [],
        isActive: input.isActive ?? true,
      },
    });

    return toUserProfile(doc);
  },

  async adminUpdateUser(
    userId: string,
    input: {
      name?: string;
      email?: string;
      password?: string;
      role?: UserRole;
      rollNumber?: string | null;
      orgId?: string | null;
      departmentId?: string | null;
      batchId?: string | null;
      year?: number | null;
      skills?: string[];
      isActive?: boolean;
    }
  ): Promise<{ before: UserProfile; after: UserProfile }> {
    if (!isValidObjectId(userId)) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

    const before = toUserProfile(user);
    const data: Prisma.UserUpdateInput = {};

    if (input.email !== undefined) {
      const normalized = input.email.trim().toLowerCase();
      if (normalized !== user.email) {
        const dup = await prisma.user.findUnique({ where: { email: normalized } });
        if (dup) {
          throw new AppError('Another user already uses this email', 409, 'EMAIL_EXISTS');
        }
        data.email = normalized;
      }
    }
    if (input.password !== undefined) {
      data.passwordHash = await bcrypt.hash(input.password, 10);
    }
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.role !== undefined) data.role = input.role;
    if (input.rollNumber !== undefined) {
      data.rollNumber = input.rollNumber ? input.rollNumber.trim() : null;
    }
    if (input.orgId !== undefined) {
      data.orgId = input.orgId && isValidObjectId(input.orgId) ? input.orgId : null;
    }
    if (input.departmentId !== undefined) {
      data.departmentId =
        input.departmentId && isValidObjectId(input.departmentId) ? input.departmentId : null;
    }
    if (input.batchId !== undefined) {
      data.batchId = input.batchId && isValidObjectId(input.batchId) ? input.batchId : null;
    }
    if (input.year !== undefined) {
      data.year = input.year ?? null;
    }
    if (input.skills !== undefined) data.skills = input.skills;
    if (input.isActive !== undefined) data.isActive = input.isActive;

    const updated = await prisma.user.update({
      where: { id: userId },
      data,
    });
    return { before, after: toUserProfile(updated) };
  },

  async adminDeleteUser(userId: string, actorId: string): Promise<UserProfile> {
    if (userId === actorId) {
      throw new AppError(
        'You cannot delete your own active admin account',
        400,
        'CANNOT_DELETE_SELF'
      );
    }
    if (!isValidObjectId(userId)) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

    const snapshot = toUserProfile(user);
    await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
    return snapshot;
  },

  async bulkImportFromCsv(
    csvText: string,
    defaults?: {
      role?: UserRole;
      orgId?: string;
      departmentId?: string;
      batchId?: string;
      forceStudentRole?: boolean;
    }
  ): Promise<BulkImportSummary> {
    const records = parseCsvRecords(csvText);
    if (records.length === 0) {
      throw new AppError(
        'CSV must contain a header row and at least one data row',
        400,
        'EMPTY_CSV'
      );
    }

    const defaultPasswordHash = await bcrypt.hash('Welcome@123', 10);
    let createdCount = 0;
    let updatedCount = 0;
    const failedRows: Array<{ row: number; email?: string; reason: string }> = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const rowNumber = i + 2;
      const email = (row.email ?? '').trim().toLowerCase();
      const name = (row.name ?? '').trim();

      if (!email || !email.includes('@') || !name) {
        failedRows.push({
          row: rowNumber,
          email: email || undefined,
          reason: 'Missing valid email or name',
        });
        continue;
      }

      const rawRole = (row.role ?? '').trim().toUpperCase();
      const resolvedRole = defaults?.forceStudentRole
        ? UserRole.STUDENT
        : Object.values(UserRole).includes(rawRole as UserRole)
        ? (rawRole as UserRole)
        : defaults?.role ?? UserRole.STUDENT;

      const yearNum = row.year ? Number(row.year) : undefined;
      const skills = row.skills
        ? row.skills
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      const orgId = row.orgId || defaults?.orgId;
      const departmentId = row.departmentId || defaults?.departmentId;
      const batchId = row.batchId || defaults?.batchId;

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        await prisma.user.update({
          where: { id: existing.id },
          data: {
            name,
            ...(row.rollNumber ? { rollNumber: row.rollNumber.trim() } : {}),
            ...(yearNum && yearNum >= 1 && yearNum <= 6 ? { year: yearNum } : {}),
            ...(skills.length > 0 ? { skills } : {}),
            ...(orgId && isValidObjectId(orgId) ? { orgId } : {}),
            ...(departmentId && isValidObjectId(departmentId) ? { departmentId } : {}),
            ...(batchId && isValidObjectId(batchId) ? { batchId } : {}),
          },
        });
        updatedCount++;
      } else {
        const passwordHash = row.password
          ? await bcrypt.hash(row.password.trim(), 10)
          : defaultPasswordHash;
        await prisma.user.create({
          data: {
            email,
            name,
            passwordHash,
            role: resolvedRole,
            rollNumber: row.rollNumber?.trim() || undefined,
            year: yearNum && yearNum >= 1 && yearNum <= 6 ? yearNum : undefined,
            skills,
            orgId: orgId && isValidObjectId(orgId) ? orgId : undefined,
            departmentId:
              departmentId && isValidObjectId(departmentId) ? departmentId : undefined,
            batchId: batchId && isValidObjectId(batchId) ? batchId : undefined,
            isActive: true,
          },
        });
        createdCount++;
      }
    }

    return { createdCount, updatedCount, failedRows };
  },

  async facultyImportBatchStudents(
    facultyId: string,
    batchId: string,
    csvText: string
  ): Promise<BulkImportSummary> {
    if (!isValidObjectId(batchId)) {
      throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    }
    const batch = await prisma.batch.findUnique({ where: { id: batchId } });
    if (!batch) {
      throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    }

    const isAssigned =
      batch.facultyIds.includes(facultyId) || batch.evaluatorIds.includes(facultyId);

    if (!isAssigned) {
      throw new AppError('You are not assigned to this batch', 403, 'BATCH_FORBIDDEN');
    }

    return this.bulkImportFromCsv(csvText, {
      forceStudentRole: true,
      orgId: batch.orgId,
      departmentId: batch.departmentId,
      batchId: batch.id,
    });
  },
};
