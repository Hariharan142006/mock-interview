import { Prisma } from '@prisma/client';
import {
  AssessmentMonitorDTO,
  AssessmentProctoringConfig,
  AssessmentRoundScoreDTO,
  AssessmentStudentStatusDTO,
  AssignmentMode,
  AttemptStatus,
  EvaluationStatus,
  RollbackAttemptRequestDTO,
  RollbackAttemptResponseDTO,
  RoundType,
  TestAssignmentDTO,
  UserRole,
} from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import {
  buildAssessmentReportCsv,
  buildAssessmentReportExcel,
  StudentProctoringTypeCounts,
} from '../../services/excel.service';
import { pdfService } from '../../services/pdf.service';
import { AppError } from '../../utils/AppError';
import { toAssignmentDTO } from '../../utils/prisma-mappers';
import { attemptsService } from '../attempts/attempts.service';
import { configsService } from '../configs/configs.service';
import { evaluationsService } from '../evaluations/evaluations.service';

function normalizeRoundsInput(input: {
  mode?: AssignmentMode;
  roundType?: RoundType;
  rounds?: RoundType[];
}): { roundType?: RoundType; rounds?: RoundType[] } {
  const uniqueRounds = input.rounds ? Array.from(new Set(input.rounds)) : undefined;
  if (input.mode === AssignmentMode.SINGLE) {
    const rt = input.roundType ?? uniqueRounds?.[0];
    return {
      roundType: rt,
      rounds: rt ? [rt] : undefined,
    };
  }
  if (input.mode === AssignmentMode.MULTI_ROUND) {
    return {
      roundType: uniqueRounds?.[0],
      rounds: uniqueRounds,
    };
  }
  return {
    roundType: undefined,
    rounds: uniqueRounds,
  };
}

export const assignmentsService = {
  async create(
    actorId: string,
    input: {
      title: string;
      mode: AssignmentMode;
      roundType?: RoundType;
      rounds?: RoundType[];
      roundQuestionMap?: Record<string, string[]>;
      batchId: string;
      startWindow: string;
      endWindow: string;
      attemptLimit: number;
      doubleEvaluation: boolean;
      proctoring?: AssessmentProctoringConfig | null;
    },
    options?: { skipFacultyBatchCheck?: boolean }
  ): Promise<TestAssignmentDTO> {
    if (!isValidObjectId(input.batchId)) {
      throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    }
    const batch = await prisma.batch.findUnique({ where: { id: input.batchId } });
    if (!batch) {
      throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    }

    if (!options?.skipFacultyBatchCheck) {
      const isAssigned =
        batch.facultyIds.includes(actorId) || batch.evaluatorIds.includes(actorId);
      if (!isAssigned) {
        throw new AppError('You are not assigned to this batch', 403, 'BATCH_FORBIDDEN');
      }
    }

    const normalized = normalizeRoundsInput(input);

    const doc = await prisma.testAssignment.create({
      data: {
        title: input.title.trim(),
        mode: input.mode,
        roundType: normalized.roundType,
        rounds: normalized.rounds ?? [],
        roundQuestionMap: (input.roundQuestionMap ?? {}) as Prisma.InputJsonValue,
        batchId: input.batchId,
        startWindow: new Date(input.startWindow),
        endWindow: new Date(input.endWindow),
        attemptLimit: input.attemptLimit,
        doubleEvaluation: input.doubleEvaluation,
        ...(input.proctoring !== undefined ? { proctoring: input.proctoring } : {}),
        createdBy: actorId,
      },
    });

    return toAssignmentDTO(doc);
  },

  async listAllAdmin(filters?: {
    batchId?: string;
    mode?: string;
    search?: string;
  }): Promise<TestAssignmentDTO[]> {
    const where: Prisma.TestAssignmentWhereInput = {};
    if (filters?.batchId && isValidObjectId(filters.batchId)) {
      where.batchId = filters.batchId;
    }
    if (filters?.mode) {
      where.mode = filters.mode;
    }
    if (filters?.search?.trim()) {
      where.title = { contains: filters.search.trim(), mode: 'insensitive' };
    }

    const docs = await prisma.testAssignment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    return docs.map(toAssignmentDTO);
  },

  async getByIdAdmin(id: string): Promise<TestAssignmentDTO> {
    if (!isValidObjectId(id)) {
      throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
    }
    const doc = await prisma.testAssignment.findUnique({ where: { id } });
    if (!doc) throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
    return toAssignmentDTO(doc);
  },

  async updateAdmin(
    id: string,
    input: Partial<{
      title: string;
      mode: AssignmentMode;
      roundType: RoundType;
      rounds: RoundType[];
      roundQuestionMap: Record<string, string[]>;
      batchId: string;
      startWindow: string;
      endWindow: string;
      attemptLimit: number;
      doubleEvaluation: boolean;
      proctoring: AssessmentProctoringConfig | null;
    }>
  ): Promise<{ before: TestAssignmentDTO; after: TestAssignmentDTO }> {
    if (!isValidObjectId(id)) {
      throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
    }
    const doc = await prisma.testAssignment.findUnique({ where: { id } });
    if (!doc) {
      throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
    }
    const before = toAssignmentDTO(doc);

    if (input.batchId) {
      if (!isValidObjectId(input.batchId)) {
        throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
      }
      const batch = await prisma.batch.findUnique({ where: { id: input.batchId } });
      if (!batch) throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    }

    const nextStart = input.startWindow ? new Date(input.startWindow) : doc.startWindow;
    const nextEnd = input.endWindow ? new Date(input.endWindow) : doc.endWindow;
    if (nextEnd.getTime() <= nextStart.getTime()) {
      throw new AppError('endWindow must be after startWindow', 400, 'INVALID_WINDOW');
    }

    const nextMode = (input.mode ?? doc.mode) as AssignmentMode;
    let nextRoundType = doc.roundType;
    let nextRounds = doc.rounds;

    if (input.mode !== undefined || input.roundType !== undefined || input.rounds !== undefined) {
      const normalized = normalizeRoundsInput({
        mode: nextMode,
        roundType: input.roundType ?? ((doc.roundType as RoundType | null) ?? undefined),
        rounds: input.rounds ?? (doc.rounds as RoundType[]),
      });
      nextRoundType = normalized.roundType ?? null;
      nextRounds = normalized.rounds ?? [];
    }

    const updated = await prisma.testAssignment.update({
      where: { id },
      data: {
        ...(input.batchId ? { batchId: input.batchId } : {}),
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.mode !== undefined ? { mode: input.mode } : {}),
        ...(input.roundQuestionMap !== undefined
          ? { roundQuestionMap: input.roundQuestionMap as Prisma.InputJsonValue }
          : {}),
        ...(input.attemptLimit !== undefined ? { attemptLimit: input.attemptLimit } : {}),
        ...(input.doubleEvaluation !== undefined
          ? { doubleEvaluation: input.doubleEvaluation }
          : {}),
        ...(input.proctoring !== undefined ? { proctoring: input.proctoring } : {}),
        startWindow: nextStart,
        endWindow: nextEnd,
        roundType: nextRoundType,
        rounds: nextRounds,
      },
    });

    return { before, after: toAssignmentDTO(updated) };
  },

  async assignQuestionsAdmin(
    id: string,
    roundQuestionMap: Record<string, string[]>
  ): Promise<{ before: TestAssignmentDTO; after: TestAssignmentDTO }> {
    if (!isValidObjectId(id)) {
      throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
    }
    const doc = await prisma.testAssignment.findUnique({ where: { id } });
    if (!doc) throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
    const before = toAssignmentDTO(doc);

    const sanitized: Record<string, string[]> = {};
    for (const [k, ids] of Object.entries(roundQuestionMap)) {
      sanitized[k] = Array.from(new Set(ids.filter((qid) => isValidObjectId(qid))));
    }

    const updated = await prisma.testAssignment.update({
      where: { id },
      data: {
        roundQuestionMap: sanitized as Prisma.InputJsonValue,
      },
    });
    return { before, after: toAssignmentDTO(updated) };
  },

  async monitorAdmin(
    id: string,
    options?: { facultyScopeId?: string }
  ): Promise<AssessmentMonitorDTO> {
    if (!isValidObjectId(id)) {
      throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
    }
    const doc = await prisma.testAssignment.findUnique({ where: { id } });
    if (!doc) throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
    const assignment = toAssignmentDTO(doc);

    const batch = await prisma.batch.findUnique({ where: { id: doc.batchId } });
    if (!batch) throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');

    if (options?.facultyScopeId) {
      const authorized =
        doc.createdBy === options.facultyScopeId ||
        batch.facultyIds.includes(options.facultyScopeId) ||
        batch.evaluatorIds.includes(options.facultyScopeId);
      if (!authorized) {
        throw new AppError('You are not assigned to this assessment batch', 403, 'BATCH_FORBIDDEN');
      }
    }

    const [org, dept, students, mockSessions] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: batch.orgId },
        select: { name: true, code: true },
      }),
      prisma.department.findUnique({
        where: { id: batch.departmentId },
        select: { name: true, code: true },
      }),
      prisma.user.findMany({
        where: { batchId: batch.id, role: UserRole.STUDENT, isActive: true },
        select: { id: true, name: true, email: true, rollNumber: true, year: true, skills: true },
        orderBy: { name: 'asc' },
      }),
      prisma.mockSession.findMany({
        where: { assignmentId: doc.id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const includesGd =
      (doc.rounds && doc.rounds.includes(RoundType.GROUP_DISCUSSION)) ||
      doc.roundType === RoundType.GROUP_DISCUSSION;

    const mockSessionIds = mockSessions.map((m) => m.id);
    const attempts = await prisma.roundAttempt.findMany({
      where: {
        OR: [
          { assignmentId: doc.id },
          ...(mockSessionIds.length > 0 ? [{ mockSessionId: { in: mockSessionIds } }] : []),
          ...(includesGd
            ? [
                {
                  batchId: batch.id,
                  roundType: RoundType.GROUP_DISCUSSION,
                  gdSessionId: { isSet: true },
                  startedAt: { gte: doc.startWindow, lte: doc.endWindow },
                },
              ]
            : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
    });

    const attemptIds = attempts.map((a) => a.id);
    const [violationCountsRaw, evaluationTasks] = await Promise.all([
      attemptIds.length > 0
        ? prisma.proctoringEvent.groupBy({
            by: ['attemptId'],
            where: { attemptId: { in: attemptIds }, type: { not: 'SNAPSHOT' } },
            _count: { _all: true },
          })
        : [],
      evaluationsService.listTasksForAttemptIds(attemptIds),
    ]);
    const violByAttempt = new Map(violationCountsRaw.map((v) => [v.attemptId, v._count._all]));

    const pendingEvalByAttempt = new Map<string, number>();
    let totalPendingEvals = 0;
    for (const task of evaluationTasks) {
      if (task.status === EvaluationStatus.PENDING || task.status === EvaluationStatus.IN_REVIEW) {
        totalPendingEvals++;
        pendingEvalByAttempt.set(
          task.attemptId,
          (pendingEvalByAttempt.get(task.attemptId) ?? 0) + 1
        );
      }
    }

    const configuredRounds: RoundType[] =
      assignment.rounds && assignment.rounds.length > 0
        ? assignment.rounds
        : assignment.roundType
          ? [assignment.roundType]
          : [
              RoundType.COMMUNICATION,
              RoundType.TECHNICAL,
              RoundType.DEBUGGING,
              RoundType.AI_CODING,
              RoundType.APTITUDE,
            ];

    const isMulti =
      assignment.mode === AssignmentMode.FULL_MOCK ||
      assignment.mode === AssignmentMode.MULTI_ROUND;

    let startedStudents = 0;
    let inProgressCount = 0;
    let completedCount = 0;
    let totalViolations = 0;
    const scorePcts: number[] = [];

    const studentRows: AssessmentStudentStatusDTO[] = students.map((stu) => {
      const sid = stu.id;
      const stuAttempts = attempts.filter((a) => a.studentId === sid);
      const stuSessions = mockSessions.filter((m) => m.studentId === sid);
      const violations = stuAttempts.reduce(
        (sum, att) => sum + (violByAttempt.get(att.id) ?? 0),
        0
      );
      totalViolations += violations;

      // Build round-wise score summary per configured round
      const roundScores: AssessmentRoundScoreDTO[] = configuredRounds.map((rt) => {
        const matching = stuAttempts.filter((a) => a.roundType === rt);
        const chosen =
          matching.find((a) => a.status !== AttemptStatus.IN_PROGRESS) ?? matching[0];
        if (!chosen) {
          return {
            roundType: rt,
            status: 'NOT_STARTED',
            violationsCount: 0,
            pendingEvalCount: 0,
          };
        }
        const pct =
          chosen.maxPossibleScore > 0
            ? Math.round((chosen.finalScore / chosen.maxPossibleScore) * 1000) / 10
            : 0;
        return {
          roundType: rt,
          attemptId: chosen.id,
          status: chosen.status as AttemptStatus,
          finalScore: chosen.finalScore,
          maxPossibleScore: chosen.maxPossibleScore,
          originalScore: chosen.originalScore ?? undefined,
          overriddenScore: chosen.overriddenScore ?? undefined,
          overrideReason: chosen.overrideReason ?? undefined,
          pct,
          violationsCount: violByAttempt.get(chosen.id) ?? 0,
          pendingEvalCount: pendingEvalByAttempt.get(chosen.id) ?? 0,
          startedAt: chosen.startedAt?.toISOString(),
          submittedAt: chosen.submittedAt?.toISOString(),
        };
      });

      const gradedRounds = roundScores.filter(
        (rs) => rs.status !== 'NOT_STARTED' && rs.status !== AttemptStatus.IN_PROGRESS
      );
      const sumScore =
        gradedRounds.length > 0
          ? Math.round(gradedRounds.reduce((s, r) => s + (r.finalScore ?? 0), 0) * 100) / 100
          : undefined;
      const sumMax =
        gradedRounds.length > 0
          ? Math.round(gradedRounds.reduce((s, r) => s + (r.maxPossibleScore ?? 0), 0) * 100) /
            100
          : undefined;
      const stuPendingEvalCount = roundScores.reduce((s, r) => s + r.pendingEvalCount, 0);

      const latestAttempt = stuAttempts[0];
      const latestSession = stuSessions[0];
      const hasStarted = stuAttempts.length > 0 || stuSessions.length > 0;

      let status: AssessmentStudentStatusDTO['status'] = 'NOT_STARTED';
      let scorePct: number | undefined;
      let finalScore: number | undefined = sumScore;
      let maxPossibleScore: number | undefined = sumMax;

      if (hasStarted) {
        startedStudents++;
        if (isMulti && latestSession) {
          if (latestSession.status !== 'COMPLETED') {
            status = 'IN_PROGRESS';
            inProgressCount++;
            if (sumMax && sumMax > 0 && sumScore !== undefined) {
              scorePct = Math.round((sumScore / sumMax) * 1000) / 10;
            }
          } else {
            status = 'COMPLETED';
            completedCount++;
            if (
              latestSession.finalWeightedScore !== null &&
              latestSession.finalWeightedScore !== undefined
            ) {
              scorePct = latestSession.finalWeightedScore;
            } else if (sumMax && sumMax > 0 && sumScore !== undefined) {
              scorePct = Math.round((sumScore / sumMax) * 1000) / 10;
            }
            if (scorePct !== undefined) scorePcts.push(scorePct);
          }
        } else if (latestAttempt) {
          if (latestAttempt.status === AttemptStatus.IN_PROGRESS) {
            status = 'IN_PROGRESS';
            inProgressCount++;
          } else {
            status = 'COMPLETED';
            completedCount++;
            finalScore = latestAttempt.finalScore;
            maxPossibleScore = latestAttempt.maxPossibleScore;
            scorePct =
              latestAttempt.maxPossibleScore > 0
                ? Math.round(
                    (latestAttempt.finalScore / latestAttempt.maxPossibleScore) * 1000
                  ) / 10
                : 0;
            scorePcts.push(scorePct);
          }
        }
      }

      return {
        studentId: sid,
        name: stu.name,
        email: stu.email,
        rollNumber: stu.rollNumber ?? undefined,
        year: stu.year ?? undefined,
        skills: stu.skills ?? [],
        status,
        attemptsUsed: isMulti ? stuSessions.length : stuAttempts.length,
        currentRound: latestAttempt?.roundType as RoundType | undefined,
        latestAttemptId: latestAttempt?.id,
        latestAttemptStatus: latestAttempt?.status as AttemptStatus | undefined,
        mockSessionId: latestSession?.id,
        totalScore: sumScore ?? finalScore,
        totalMaxScore: sumMax ?? maxPossibleScore,
        scorePct,
        readinessRating: latestSession?.readinessRating ?? undefined,
        finalScore,
        maxPossibleScore,
        violationsCount: violations,
        pendingEvalCount: stuPendingEvalCount,
        roundScores,
        startedAt:
          latestAttempt?.startedAt?.toISOString() ?? latestSession?.startedAt?.toISOString(),
        submittedAt:
          latestAttempt?.submittedAt?.toISOString() ?? latestSession?.completedAt?.toISOString(),
      };
    });

    const avgScorePct =
      scorePcts.length > 0
        ? Math.round((scorePcts.reduce((a, b) => a + b, 0) / scorePcts.length) * 10) / 10
        : 0;

    return {
      assignment,
      batch: {
        id: batch.id,
        name: batch.name,
        academicYear: batch.academicYear,
        orgName: org ? `${org.name} (${org.code})` : undefined,
        deptName: dept ? `${dept.name} (${dept.code})` : undefined,
      },
      totalStudents: students.length,
      startedStudents,
      inProgressCount,
      completedCount,
      avgScorePct,
      totalViolations,
      pendingEvalCount: totalPendingEvals,
      evaluationTasks,
      students: studentRows,
    };
  },

  async monitorFaculty(id: string, facultyId: string): Promise<AssessmentMonitorDTO> {
    return this.monitorAdmin(id, { facultyScopeId: facultyId });
  },

  async exportAdmin(
    id: string,
    format: 'excel' | 'csv' | 'pdf',
    options?: { facultyScopeId?: string }
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const monitor = await this.monitorAdmin(id, options);
    const attemptIds = monitor.students.flatMap((s) =>
      s.roundScores.map((rs) => rs.attemptId).filter((aid): aid is string => Boolean(aid))
    );

    const violByStudentType = new Map<string, StudentProctoringTypeCounts>();
    if (attemptIds.length > 0) {
      const grouped = await prisma.proctoringEvent.groupBy({
        by: ['studentId', 'type'],
        where: { attemptId: { in: attemptIds }, type: { not: 'SNAPSHOT' } },
        _count: { _all: true },
      });
      for (const row of grouped) {
        const entry = violByStudentType.get(row.studentId) ?? {};
        entry[row.type] = (entry[row.type] ?? 0) + row._count._all;
        violByStudentType.set(row.studentId, entry);
      }
    }

    const safeTitle =
      monitor.assignment.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'assessment';

    if (format === 'csv') {
      const csv = buildAssessmentReportCsv(monitor, violByStudentType);
      return {
        buffer: Buffer.from(csv, 'utf8'),
        mimeType: 'text/csv; charset=utf-8',
        filename: `${safeTitle}-student-scores.csv`,
      };
    }

    if (format === 'pdf') {
      const pdf = await pdfService.buildAssessmentReportPdf(monitor);
      return {
        buffer: pdf,
        mimeType: 'application/pdf',
        filename: `${safeTitle}-student-scores.pdf`,
      };
    }

    const xlsx = await buildAssessmentReportExcel(monitor, violByStudentType);
    return {
      buffer: xlsx,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `${safeTitle}-student-scores.xlsx`,
    };
  },

  async exportFaculty(
    id: string,
    facultyId: string,
    format: 'excel' | 'csv' | 'pdf'
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    return this.exportAdmin(id, format, { facultyScopeId: facultyId });
  },

  async forceSubmitAttemptAdmin(assignmentId: string, attemptId: string) {
    if (!isValidObjectId(attemptId)) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');

    let belongs = attempt.assignmentId === assignmentId;
    if (!belongs && attempt.mockSessionId) {
      const ms = await prisma.mockSession.findUnique({
        where: { id: attempt.mockSessionId },
        select: { assignmentId: true },
      });
      belongs = ms?.assignmentId === assignmentId;
    }
    if (!belongs) {
      throw new AppError('Attempt does not belong to this assessment', 400, 'INVALID_ATTEMPT');
    }

    return attemptsService.finalizeAttempt(attempt, AttemptStatus.AUTO_SUBMITTED);
  },

  async rollbackAdmin(
    assignmentId: string,
    input: RollbackAttemptRequestDTO
  ): Promise<{
    summary: RollbackAttemptResponseDTO;
    before: Record<string, unknown>;
    after: Record<string, unknown>;
  }> {
    if (!isValidObjectId(assignmentId) || !isValidObjectId(input.studentId)) {
      throw new AppError('Assessment or student not found', 404, 'ASSIGNMENT_NOT_FOUND');
    }

    const doc = await prisma.testAssignment.findUnique({ where: { id: assignmentId } });
    if (!doc) throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');

    const student = await prisma.user.findUnique({
      where: { id: input.studentId },
      select: { id: true, name: true, email: true, batchId: true },
    });
    if (!student || student.batchId !== doc.batchId) {
      throw new AppError('Student does not belong to this assessment batch', 404, 'STUDENT_NOT_FOUND');
    }

    const mockSessions = await prisma.mockSession.findMany({
      where: { studentId: input.studentId, assignmentId: doc.id },
      orderBy: { createdAt: 'desc' },
    });
    const mockSessionIds = mockSessions.map((m) => m.id);

    const attempts = await prisma.roundAttempt.findMany({
      where: {
        studentId: input.studentId,
        OR: [
          { assignmentId: doc.id },
          ...(mockSessionIds.length > 0 ? [{ mockSessionId: { in: mockSessionIds } }] : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
    });

    if (attempts.length === 0 && mockSessions.length === 0) {
      throw new AppError('No attempts found for this student in this assessment', 404, 'ATTEMPT_NOT_FOUND');
    }

    const clearDependencies = async (attemptIds: string[], clearAiLogs: boolean) => {
      if (attemptIds.length === 0) return;
      await Promise.all([
        prisma.evaluationTask.deleteMany({ where: { attemptId: { in: attemptIds } } }),
        prisma.proctoringEvent.deleteMany({ where: { attemptId: { in: attemptIds } } }),
        ...(clearAiLogs
          ? [
              prisma.aISessionLog.deleteMany({ where: { attemptId: { in: attemptIds } } }),
              prisma.aIUsageLog.deleteMany({ where: { attemptId: { in: attemptIds } } }),
            ]
          : []),
      ]);
    };

    const roundConfigs = await configsService.listRoundConfigs();
    const resolveFreshExpiry = (roundType: number) => {
      const cfg = roundConfigs.find((c) => c.roundType === roundType);
      const sec = cfg?.durationSeconds && cfg.durationSeconds > 0 ? cfg.durationSeconds : 1800;
      return new Date(Date.now() + sec * 1000);
    };

    const latestSession = mockSessions[0];
    const isSingleMode = doc.mode === AssignmentMode.SINGLE && !latestSession;

    // 1. FULL ASSESSMENT RESET
    if (input.scope === 'FULL') {
      if (latestSession) {
        const targetAttempts = attempts.filter(
          (a) =>
            a.mockSessionId === latestSession.id || latestSession.roundAttemptIds.includes(a.id)
        );
        const targetIds = targetAttempts.map((a) => a.id);
        const before = {
          mockSessionId: latestSession.id,
          sessionStatus: latestSession.status,
          finalWeightedScore: latestSession.finalWeightedScore,
          attempts: targetAttempts.map((a) => ({
            id: a.id,
            roundType: a.roundType,
            status: a.status,
            finalScore: a.finalScore,
          })),
        };

        await clearDependencies(targetIds, true);
        if (targetIds.length > 0) {
          await prisma.roundAttempt.deleteMany({ where: { id: { in: targetIds } } });
        }
        await prisma.mockSession.delete({ where: { id: latestSession.id } });

        return {
          summary: {
            studentId: input.studentId,
            scope: 'FULL',
            mode: input.mode,
            rolledBackAttemptIds: targetIds,
            mockSessionId: latestSession.id,
            statusAfter: 'NOT_STARTED',
          },
          before,
          after: {
            deletedMockSessionId: latestSession.id,
            deletedAttemptIds: targetIds,
            statusAfter: 'NOT_STARTED',
            reason: input.reason,
          },
        };
      }

      const targetAttempt = attempts[0];
      const before = {
        attemptId: targetAttempt.id,
        roundType: targetAttempt.roundType,
        status: targetAttempt.status,
        finalScore: targetAttempt.finalScore,
      };

      if (input.mode === 'CLEAN') {
        await clearDependencies([targetAttempt.id], true);
        await prisma.roundAttempt.delete({ where: { id: targetAttempt.id } });
        return {
          summary: {
            studentId: input.studentId,
            scope: 'FULL',
            mode: 'CLEAN',
            roundType: targetAttempt.roundType as RoundType,
            rolledBackAttemptIds: [targetAttempt.id],
            statusAfter: 'NOT_STARTED',
          },
          before,
          after: {
            deletedAttemptId: targetAttempt.id,
            statusAfter: 'NOT_STARTED',
            reason: input.reason,
          },
        };
      }

      // REOPEN latest single attempt in-place
      await clearDependencies([targetAttempt.id], false);
      const freshExpires = resolveFreshExpiry(targetAttempt.roundType);
      await prisma.roundAttempt.update({
        where: { id: targetAttempt.id },
        data: {
          status: AttemptStatus.IN_PROGRESS,
          expiresAt: freshExpires,
          submittedAt: null,
          autoScore: 0,
          manualScore: null,
          finalScore: 0,
          originalScore: null,
          overriddenScore: null,
          overrideBy: null,
          overrideReason: null,
          overriddenAt: null,
          sectionBreakdown: [],
          metrics: null,
        },
      });
      return {
        summary: {
          studentId: input.studentId,
          scope: 'FULL',
          mode: 'REOPEN',
          roundType: targetAttempt.roundType as RoundType,
          rolledBackAttemptIds: [targetAttempt.id],
          statusAfter: 'IN_PROGRESS',
        },
        before,
        after: {
          reopenedAttemptId: targetAttempt.id,
          statusAfter: 'IN_PROGRESS',
          expiresAt: freshExpires.toISOString(),
          reason: input.reason,
        },
      };
    }

    // 2. SPECIFIC ROUND ROLLBACK
    const targetRound = input.roundType!;
    const targetAttempt = latestSession
      ? attempts.find(
          (a) =>
            (a.mockSessionId === latestSession.id ||
              latestSession.roundAttemptIds.includes(a.id)) &&
            a.roundType === targetRound
        ) ?? attempts.find((a) => a.roundType === targetRound)
      : attempts.find((a) => a.roundType === targetRound);

    if (!targetAttempt) {
      throw new AppError(
        `No attempt found for Round R${targetRound} on this student`,
        404,
        'ATTEMPT_NOT_FOUND'
      );
    }

    const before = {
      attemptId: targetAttempt.id,
      roundType: targetAttempt.roundType,
      status: targetAttempt.status,
      finalScore: targetAttempt.finalScore,
      mockSessionId: latestSession?.id,
      sessionStatus: latestSession?.status,
    };

    if (isSingleMode && input.mode === 'CLEAN') {
      await clearDependencies([targetAttempt.id], true);
      await prisma.roundAttempt.delete({ where: { id: targetAttempt.id } });
      return {
        summary: {
          studentId: input.studentId,
          scope: 'ROUND',
          mode: 'CLEAN',
          roundType: targetRound,
          rolledBackAttemptIds: [targetAttempt.id],
          statusAfter: 'NOT_STARTED',
        },
        before,
        after: {
          deletedAttemptId: targetAttempt.id,
          statusAfter: 'NOT_STARTED',
          reason: input.reason,
        },
      };
    }

    const isClean = input.mode === 'CLEAN';
    await clearDependencies([targetAttempt.id], isClean);
    const freshExpires = resolveFreshExpiry(targetAttempt.roundType);

    const blankAnswers = targetAttempt.questionIds.map((qId) => ({
      questionId: qId,
      audioPlayCount: 0,
      markedForReview: false,
      timeSpentSec: 0,
      visited: false,
    }));

    await prisma.roundAttempt.update({
      where: { id: targetAttempt.id },
      data: {
        status: AttemptStatus.IN_PROGRESS,
        ...(isClean
          ? {
              startedAt: new Date(),
              answers: blankAnswers,
              codeSubmissions: [],
              hintsUsed: [],
            }
          : {}),
        expiresAt: freshExpires,
        submittedAt: null,
        autoScore: 0,
        manualScore: null,
        finalScore: 0,
        originalScore: null,
        overriddenScore: null,
        overrideBy: null,
        overrideReason: null,
        overriddenAt: null,
        sectionBreakdown: [],
        metrics: null,
      },
    });

    if (latestSession && targetAttempt.mockSessionId === latestSession.id) {
      const roundIdx = Math.max(0, latestSession.roundOrder.indexOf(targetAttempt.roundType));
      await prisma.mockSession.update({
        where: { id: latestSession.id },
        data: {
          currentRoundIndex: roundIdx,
          status: 'IN_PROGRESS',
          completedAt: null,
          finalWeightedScore: null,
          readinessRating: null,
          breakEndsAt: null,
        },
      });
    }

    return {
      summary: {
        studentId: input.studentId,
        scope: 'ROUND',
        mode: input.mode,
        roundType: targetRound,
        rolledBackAttemptIds: [targetAttempt.id],
        mockSessionId: latestSession?.id,
        statusAfter: 'IN_PROGRESS',
      },
      before,
      after: {
        rolledBackAttemptId: targetAttempt.id,
        roundType: targetRound,
        mode: input.mode,
        statusAfter: 'IN_PROGRESS',
        expiresAt: freshExpires.toISOString(),
        reason: input.reason,
      },
    };
  },

  async deleteAdmin(id: string): Promise<TestAssignmentDTO> {
    if (!isValidObjectId(id)) {
      throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
    }
    const doc = await prisma.testAssignment.findUnique({ where: { id } });
    if (!doc) {
      throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
    }
    const snapshot = toAssignmentDTO(doc);
    await prisma.testAssignment.delete({ where: { id } });
    return snapshot;
  },

  async listForFaculty(facultyId: string): Promise<TestAssignmentDTO[]> {
    const batches = await prisma.batch.findMany({
      where: {
        OR: [{ facultyIds: { has: facultyId } }, { evaluatorIds: { has: facultyId } }],
      },
      select: { id: true },
    });
    const batchIds = batches.map((b) => b.id);

    const docs = await prisma.testAssignment.findMany({
      where: {
        OR: [
          { createdBy: facultyId },
          ...(batchIds.length > 0 ? [{ batchId: { in: batchIds } }] : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
    });

    return docs.map(toAssignmentDTO);
  },

  async listForStudent(studentId: string): Promise<TestAssignmentDTO[]> {
    if (!isValidObjectId(studentId)) return [];
    const student = await prisma.user.findUnique({
      where: { id: studentId },
      select: { batchId: true },
    });
    if (!student?.batchId) {
      return [];
    }

    const assignments = await prisma.testAssignment.findMany({
      where: { batchId: student.batchId },
      orderBy: { startWindow: 'asc' },
    });

    const assignmentIds = assignments.map((a) => a.id);
    if (assignmentIds.length === 0) return [];

    const [attempts, mockSessions] = await Promise.all([
      prisma.roundAttempt.findMany({
        where: {
          studentId,
          assignmentId: { in: assignmentIds },
        },
        select: { id: true, assignmentId: true, status: true },
      }),
      prisma.mockSession.findMany({
        where: {
          studentId,
          assignmentId: { in: assignmentIds },
        },
        select: { id: true, assignmentId: true, status: true },
      }),
    ]);

    return assignments.map((a) => {
      const dto = toAssignmentDTO(a);
      const isMulti =
        dto.mode === AssignmentMode.FULL_MOCK || dto.mode === AssignmentMode.MULTI_ROUND;
      if (isMulti) {
        const matchingSessions = mockSessions.filter((s) => s.assignmentId === dto.id);
        const activeSession = matchingSessions.find((s) => s.status !== 'COMPLETED');
        dto.attemptsUsed = matchingSessions.length;
        dto.activeMockSessionId = activeSession?.id;
      } else {
        const matching = attempts.filter((att) => att.assignmentId === dto.id);
        const active = matching.find((att) => att.status === AttemptStatus.IN_PROGRESS);
        dto.attemptsUsed = matching.length;
        dto.activeAttemptId = active?.id;
      }
      return dto;
    });
  },

  async getForStudentById(studentId: string, assignmentId: string): Promise<TestAssignmentDTO> {
    const list = await this.listForStudent(studentId);
    const found = list.find((a) => a.id === assignmentId);
    if (!found) {
      throw new AppError('Assessment not found for your batch', 404, 'ASSIGNMENT_NOT_FOUND');
    }
    return found;
  },
};
