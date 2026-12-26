import { Prisma } from '@prisma/client';
import {
  AttemptStatus,
  BatchDTO,
  DepartmentDTO,
  FacultyBatchMonitorDTO,
  FacultyBatchStudentMonitorDTO,
  OrganizationDTO,
  UserRole,
} from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { AppError } from '../../utils/AppError';
import { toBatchDTO, toDepartmentDTO, toOrganizationDTO } from '../../utils/prisma-mappers';

export const orgsService = {
  async listOrganizations(): Promise<OrganizationDTO[]> {
    const docs = await prisma.organization.findMany({ orderBy: { createdAt: 'desc' } });
    return docs.map(toOrganizationDTO);
  },

  async createOrganization(input: {
    name: string;
    code: string;
    domain?: string;
    isActive?: boolean;
  }): Promise<OrganizationDTO> {
    const doc = await prisma.organization.create({
      data: {
        name: input.name.trim(),
        code: input.code.trim().toUpperCase(),
        domain: input.domain?.trim(),
        isActive: input.isActive ?? true,
      },
    });
    return toOrganizationDTO(doc);
  },

  async updateOrganization(
    id: string,
    input: Partial<{ name: string; code: string; domain?: string; isActive: boolean }>
  ): Promise<{ before: OrganizationDTO; after: OrganizationDTO }> {
    if (!isValidObjectId(id)) {
      throw new AppError('Organization not found', 404, 'ORG_NOT_FOUND');
    }
    const doc = await prisma.organization.findUnique({ where: { id } });
    if (!doc) throw new AppError('Organization not found', 404, 'ORG_NOT_FOUND');
    const before = toOrganizationDTO(doc);

    const updated = await prisma.organization.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.code !== undefined ? { code: input.code.trim().toUpperCase() } : {}),
        ...(input.domain !== undefined ? { domain: input.domain.trim() } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    return { before, after: toOrganizationDTO(updated) };
  },

  async listDepartments(orgId?: string): Promise<DepartmentDTO[]> {
    const where: Prisma.DepartmentWhereInput = {};
    if (orgId && isValidObjectId(orgId)) where.orgId = orgId;
    const docs = await prisma.department.findMany({
      where,
      orderBy: { name: 'asc' },
    });
    return docs.map(toDepartmentDTO);
  },

  async createDepartment(input: {
    orgId: string;
    name: string;
    code: string;
  }): Promise<DepartmentDTO> {
    if (!isValidObjectId(input.orgId)) {
      throw new AppError('Organization not found', 404, 'ORG_NOT_FOUND');
    }
    const org = await prisma.organization.findUnique({ where: { id: input.orgId } });
    if (!org) throw new AppError('Organization not found', 404, 'ORG_NOT_FOUND');
    const doc = await prisma.department.create({
      data: {
        orgId: input.orgId,
        name: input.name.trim(),
        code: input.code.trim().toUpperCase(),
      },
    });
    return toDepartmentDTO(doc);
  },

  async listBatches(filterInput?: {
    orgId?: string;
    departmentId?: string;
    facultyId?: string;
  }): Promise<BatchDTO[]> {
    const where: Prisma.BatchWhereInput = {};
    if (filterInput?.orgId && isValidObjectId(filterInput.orgId)) {
      where.orgId = filterInput.orgId;
    }
    if (filterInput?.departmentId && isValidObjectId(filterInput.departmentId)) {
      where.departmentId = filterInput.departmentId;
    }
    if (filterInput?.facultyId && isValidObjectId(filterInput.facultyId)) {
      where.OR = [
        { facultyIds: { has: filterInput.facultyId } },
        { evaluatorIds: { has: filterInput.facultyId } },
      ];
    }

    const docs = await prisma.batch.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    const batchIds = docs.map((d) => d.id);

    const counts =
      batchIds.length > 0
        ? await prisma.user.groupBy({
            by: ['batchId'],
            where: { batchId: { in: batchIds }, role: UserRole.STUDENT },
            _count: { _all: true },
          })
        : [];
    const countMap = new Map(
      counts.filter((c) => c.batchId !== null).map((c) => [c.batchId as string, c._count._all])
    );

    return docs.map((doc) => toBatchDTO(doc, countMap.get(doc.id) ?? 0));
  },

  async createBatch(input: {
    orgId: string;
    departmentId: string;
    name: string;
    academicYear: string;
    facultyIds?: string[];
    evaluatorIds?: string[];
    doubleEvaluation?: boolean;
  }): Promise<BatchDTO> {
    if (!isValidObjectId(input.orgId) || !isValidObjectId(input.departmentId)) {
      throw new AppError('Department not found under organization', 404, 'DEPT_NOT_FOUND');
    }
    const dept = await prisma.department.findFirst({
      where: {
        id: input.departmentId,
        orgId: input.orgId,
      },
    });
    if (!dept) {
      throw new AppError('Department not found under organization', 404, 'DEPT_NOT_FOUND');
    }

    const doc = await prisma.batch.create({
      data: {
        orgId: input.orgId,
        departmentId: input.departmentId,
        name: input.name.trim(),
        academicYear: input.academicYear.trim(),
        facultyIds: Array.from(new Set(input.facultyIds ?? [])).filter(isValidObjectId),
        evaluatorIds: Array.from(new Set(input.evaluatorIds ?? [])).filter(isValidObjectId),
        doubleEvaluation: Boolean(input.doubleEvaluation),
      },
    });
    return toBatchDTO(doc, 0);
  },

  async createBatchAsFaculty(
    facultyUserId: string,
    input: { name: string; academicYear: string; orgId?: string; departmentId?: string }
  ): Promise<BatchDTO> {
    if (!isValidObjectId(facultyUserId)) {
      throw new AppError('Faculty user not found', 404, 'USER_NOT_FOUND');
    }
    const faculty = await prisma.user.findUnique({ where: { id: facultyUserId } });
    if (!faculty) throw new AppError('Faculty user not found', 404, 'USER_NOT_FOUND');

    const orgId = input.orgId ?? faculty.orgId ?? undefined;
    const departmentId = input.departmentId ?? faculty.departmentId ?? undefined;

    if (!orgId || !departmentId) {
      throw new AppError(
        'Organization and Department are required to create a batch',
        400,
        'ORG_DEPT_REQUIRED'
      );
    }

    return this.createBatch({
      orgId,
      departmentId,
      name: input.name,
      academicYear: input.academicYear,
      facultyIds: [facultyUserId],
      evaluatorIds: [facultyUserId],
    });
  },

  async updateBatchEvaluators(
    batchId: string,
    input: { evaluatorIds: string[]; facultyIds?: string[]; doubleEvaluation?: boolean }
  ): Promise<{ before: BatchDTO; after: BatchDTO }> {
    if (!isValidObjectId(batchId)) {
      throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    }
    const batch = await prisma.batch.findUnique({ where: { id: batchId } });
    if (!batch) throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');

    const before = toBatchDTO(batch);

    const updated = await prisma.batch.update({
      where: { id: batchId },
      data: {
        evaluatorIds: Array.from(new Set(input.evaluatorIds)).filter(isValidObjectId),
        ...(input.facultyIds !== undefined
          ? { facultyIds: Array.from(new Set(input.facultyIds)).filter(isValidObjectId) }
          : {}),
        ...(input.doubleEvaluation !== undefined
          ? { doubleEvaluation: input.doubleEvaluation }
          : {}),
      },
    });
    return { before, after: toBatchDTO(updated) };
  },

  async deleteOrganization(id: string): Promise<OrganizationDTO> {
    if (!isValidObjectId(id)) {
      throw new AppError('Organization not found', 404, 'ORG_NOT_FOUND');
    }
    const doc = await prisma.organization.findUnique({ where: { id } });
    if (!doc) throw new AppError('Organization not found', 404, 'ORG_NOT_FOUND');
    const before = toOrganizationDTO(doc);

    await prisma.batch.deleteMany({ where: { orgId: doc.id } });
    await prisma.department.deleteMany({ where: { orgId: doc.id } });
    await prisma.organization.delete({ where: { id: doc.id } });
    return before;
  },

  async updateDepartment(
    id: string,
    input: Partial<{ orgId: string; name: string; code: string }>
  ): Promise<{ before: DepartmentDTO; after: DepartmentDTO }> {
    if (!isValidObjectId(id)) {
      throw new AppError('Department not found', 404, 'DEPT_NOT_FOUND');
    }
    const doc = await prisma.department.findUnique({ where: { id } });
    if (!doc) throw new AppError('Department not found', 404, 'DEPT_NOT_FOUND');
    const before = toDepartmentDTO(doc);

    const updated = await prisma.department.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.code !== undefined ? { code: input.code.trim().toUpperCase() } : {}),
      },
    });
    return { before, after: toDepartmentDTO(updated) };
  },

  async deleteDepartment(id: string): Promise<DepartmentDTO> {
    if (!isValidObjectId(id)) {
      throw new AppError('Department not found', 404, 'DEPT_NOT_FOUND');
    }
    const doc = await prisma.department.findUnique({ where: { id } });
    if (!doc) throw new AppError('Department not found', 404, 'DEPT_NOT_FOUND');
    const before = toDepartmentDTO(doc);

    await prisma.batch.deleteMany({ where: { departmentId: doc.id } });
    await prisma.department.delete({ where: { id: doc.id } });
    return before;
  },

  async updateBatch(
    id: string,
    input: Partial<{
      orgId: string;
      departmentId: string;
      name: string;
      academicYear: string;
      facultyIds: string[];
      evaluatorIds: string[];
      doubleEvaluation: boolean;
    }>
  ): Promise<{ before: BatchDTO; after: BatchDTO }> {
    if (!isValidObjectId(id)) {
      throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    }
    const doc = await prisma.batch.findUnique({ where: { id } });
    if (!doc) throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    const before = toBatchDTO(doc);

    const updated = await prisma.batch.update({
      where: { id },
      data: {
        ...(input.orgId !== undefined && isValidObjectId(input.orgId)
          ? { orgId: input.orgId }
          : {}),
        ...(input.departmentId !== undefined && isValidObjectId(input.departmentId)
          ? { departmentId: input.departmentId }
          : {}),
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.academicYear !== undefined ? { academicYear: input.academicYear.trim() } : {}),
        ...(input.doubleEvaluation !== undefined
          ? { doubleEvaluation: input.doubleEvaluation }
          : {}),
        ...(input.facultyIds !== undefined
          ? { facultyIds: Array.from(new Set(input.facultyIds)).filter(isValidObjectId) }
          : {}),
        ...(input.evaluatorIds !== undefined
          ? { evaluatorIds: Array.from(new Set(input.evaluatorIds)).filter(isValidObjectId) }
          : {}),
      },
    });
    return { before, after: toBatchDTO(updated) };
  },

  async getFacultyBatchStudentsMonitor(
    facultyId: string,
    batchId: string
  ): Promise<FacultyBatchMonitorDTO> {
    if (!isValidObjectId(batchId)) {
      throw new AppError('Invalid batch ID', 400, 'INVALID_BATCH');
    }

    const batch = await prisma.batch.findUnique({ where: { id: batchId } });
    if (!batch) throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');

    const isAssigned =
      batch.facultyIds.includes(facultyId) || batch.evaluatorIds.includes(facultyId);
    if (!isAssigned) {
      throw new AppError('You are not assigned to monitor this batch', 403, 'BATCH_FORBIDDEN');
    }

    const [org, dept, students] = await Promise.all([
      prisma.organization.findUnique({ where: { id: batch.orgId }, select: { name: true } }),
      prisma.department.findUnique({ where: { id: batch.departmentId }, select: { name: true } }),
      prisma.user.findMany({
        where: { batchId: batch.id, role: UserRole.STUDENT },
        select: {
          id: true,
          name: true,
          email: true,
          rollNumber: true,
          year: true,
          skills: true,
          isActive: true,
          lastLoginAt: true,
        },
        orderBy: [{ rollNumber: 'asc' }, { name: 'asc' }],
      }),
    ]);

    const studentIds = students.map((s) => s.id);

    const [attempts, violationCounts] = await Promise.all([
      studentIds.length > 0
        ? prisma.roundAttempt.findMany({
            where: { studentId: { in: studentIds } },
            orderBy: { updatedAt: 'desc' },
          })
        : [],
      studentIds.length > 0
        ? prisma.proctoringEvent.groupBy({
            by: ['studentId'],
            where: { studentId: { in: studentIds }, type: { not: 'SNAPSHOT' } },
            _count: { _all: true },
          })
        : [],
    ]);

    const violationMap = new Map(violationCounts.map((v) => [v.studentId, v._count._all]));
    const attemptsByStudent = new Map<string, typeof attempts>();
    for (const att of attempts) {
      const arr = attemptsByStudent.get(att.studentId) ?? [];
      arr.push(att);
      attemptsByStudent.set(att.studentId, arr);
    }

    const studentRows: FacultyBatchStudentMonitorDTO[] = students.map((st) => {
      const stuAttempts = attemptsByStudent.get(st.id) ?? [];
      const liveAttempt = stuAttempts.find((a) => a.status === AttemptStatus.IN_PROGRESS);
      const completedAttempts = stuAttempts.filter((a) => a.status !== AttemptStatus.IN_PROGRESS);

      const roundBuckets = new Map<
        number,
        { sumPct: number; count: number; latestStatus: string; latestAttemptId: string }
      >();
      let scorePctSum = 0;
      let scorePctCount = 0;
      let pendingEvalCount = 0;

      for (const att of stuAttempts) {
        if (att.status === AttemptStatus.PENDING_EVAL) pendingEvalCount++;

        const pct =
          att.maxPossibleScore > 0
            ? Math.round((att.finalScore / att.maxPossibleScore) * 10000) / 100
            : 0;

        if (att.status !== AttemptStatus.IN_PROGRESS && att.maxPossibleScore > 0) {
          scorePctSum += pct;
          scorePctCount++;
        }

        const bucket = roundBuckets.get(att.roundType);
        if (!bucket) {
          roundBuckets.set(att.roundType, {
            sumPct: att.status !== AttemptStatus.IN_PROGRESS && att.maxPossibleScore > 0 ? pct : 0,
            count: 1,
            latestStatus: att.status,
            latestAttemptId: att.id,
          });
        } else {
          if (att.status !== AttemptStatus.IN_PROGRESS && att.maxPossibleScore > 0) {
            bucket.sumPct += pct;
          }
          bucket.count++;
        }
      }

      const roundScores: FacultyBatchStudentMonitorDTO['roundScores'] = {};
      const roundsCompleted: number[] = [];
      for (const [rt, b] of roundBuckets.entries()) {
        roundScores[String(rt)] = {
          avgPct: Math.round((b.sumPct / Math.max(1, b.count)) * 100) / 100,
          attempts: b.count,
          latestStatus: b.latestStatus,
          latestAttemptId: b.latestAttemptId,
        };
        if (b.latestStatus !== AttemptStatus.IN_PROGRESS) {
          roundsCompleted.push(rt);
        }
      }

      const lastAttTime = stuAttempts[0]?.submittedAt ?? stuAttempts[0]?.startedAt;
      const lastActiveAt = lastAttTime?.toISOString() ?? st.lastLoginAt?.toISOString();

      return {
        id: st.id,
        name: st.name,
        email: st.email,
        rollNumber: st.rollNumber ?? undefined,
        year: st.year ?? undefined,
        skills: st.skills ?? [],
        isActive: st.isActive,
        totalAttempts: stuAttempts.length,
        inProgressAttemptId: liveAttempt?.id,
        inProgressRound: liveAttempt?.roundType,
        roundsCompleted: roundsCompleted.sort((a, b) => a - b),
        avgScorePct:
          completedAttempts.length > 0 && scorePctCount > 0
            ? Math.round((scorePctSum / scorePctCount) * 100) / 100
            : null,
        pendingEvalCount,
        violationsCount: violationMap.get(st.id) ?? 0,
        lastActiveAt,
        roundScores,
      };
    });

    const scoredStudents = studentRows.filter((s) => s.avgScorePct !== null);
    const batchAvgPct =
      scoredStudents.length > 0
        ? Math.round(
            (scoredStudents.reduce((s, r) => s + (r.avgScorePct ?? 0), 0) /
              scoredStudents.length) *
              100
          ) / 100
        : 0;

    return {
      batch: {
        ...toBatchDTO(batch, students.length),
        orgName: org?.name,
        deptName: dept?.name,
      },
      totalStudents: students.length,
      activeStudentsCount: studentRows.filter((s) => s.totalAttempts > 0).length,
      inProgressCount: studentRows.filter((s) => Boolean(s.inProgressAttemptId)).length,
      batchAvgPct,
      totalViolations: studentRows.reduce((sum, s) => sum + s.violationsCount, 0),
      students: studentRows,
    };
  },

  async deleteBatch(id: string): Promise<BatchDTO> {
    if (!isValidObjectId(id)) {
      throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    }
    const doc = await prisma.batch.findUnique({ where: { id } });
    if (!doc) throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    const before = toBatchDTO(doc);

    await prisma.user.updateMany({
      where: { batchId: doc.id },
      data: { batchId: null },
    });
    await prisma.batch.delete({ where: { id: doc.id } });
    return before;
  },
};
