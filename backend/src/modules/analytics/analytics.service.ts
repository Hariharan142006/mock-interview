import { Prisma } from '@prisma/client';
import {
  AdminAnalyticsDTO,
  AttemptStatus,
  DifficultyLevel,
  FacultyBatchAnalyticsDTO,
  LeaderboardEntryDTO,
  ROUND_LABELS,
  RoundType,
  StudentDashboardAnalyticsDTO,
  UserRole,
} from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { AppError } from '../../utils/AppError';
import { attemptsService } from '../attempts/attempts.service';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const ALL_ROUNDS: RoundType[] = [
  RoundType.COMMUNICATION,
  RoundType.GROUP_DISCUSSION,
  RoundType.TECHNICAL,
  RoundType.DEBUGGING,
  RoundType.AI_CODING,
  RoundType.APTITUDE,
];

export const analyticsService = {
  async getStudentDashboard(studentId: string): Promise<StudentDashboardAnalyticsDTO> {
    if (!isValidObjectId(studentId)) {
      return {
        readinessScore: null,
        roundsCompleted: 0,
        totalAttempts: 0,
        skillRadar: ALL_ROUNDS.map((r) => ({
          round: `R${r}: ${ROUND_LABELS[r].split(' ')[0]}`,
          roundType: r,
          scorePct: 0,
        })),
      };
    }

    const attempts = await prisma.roundAttempt.findMany({
      where: {
        studentId,
        status: {
          in: [AttemptStatus.EVALUATED, AttemptStatus.AUTO_SUBMITTED, AttemptStatus.PENDING_EVAL],
        },
      },
    });

    const byRound = new Map<RoundType, number[]>();
    for (const att of attempts) {
      if (att.maxPossibleScore <= 0) continue;
      const pct = (att.finalScore / att.maxPossibleScore) * 100;
      const rt = att.roundType as RoundType;
      const arr = byRound.get(rt) ?? [];
      arr.push(pct);
      byRound.set(rt, arr);
    }

    const skillRadar = ALL_ROUNDS.map((r) => {
      const scores = byRound.get(r) ?? [];
      const avg =
        scores.length > 0
          ? round2(scores.reduce((a, b) => a + b, 0) / scores.length)
          : 0;
      return {
        round: `R${r}: ${ROUND_LABELS[r].split(' ')[0]}`,
        roundType: r,
        scorePct: avg,
      };
    });

    const practicedAverages = skillRadar
      .filter((s) => (byRound.get(s.roundType)?.length ?? 0) > 0)
      .map((s) => s.scorePct);
    const readinessScore =
      practicedAverages.length > 0
        ? round2(practicedAverages.reduce((a, b) => a + b, 0) / practicedAverages.length)
        : null;

    return {
      readinessScore,
      roundsCompleted: byRound.size,
      totalAttempts: attempts.length,
      skillRadar,
    };
  },

  async getLeaderboard(
    studentId: string,
    scope: 'batch' | 'department' | 'college'
  ): Promise<LeaderboardEntryDTO[]> {
    if (!isValidObjectId(studentId)) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    const student = await prisma.user.findUnique({ where: { id: studentId } });
    if (!student) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

    const userWhere: Prisma.UserWhereInput = { role: UserRole.STUDENT, isActive: true };
    if (scope === 'batch') {
      if (!student.batchId) return [];
      userWhere.batchId = student.batchId;
    } else if (scope === 'department') {
      if (!student.departmentId) return [];
      userWhere.departmentId = student.departmentId;
    } else if (scope === 'college') {
      if (!student.orgId) return [];
      userWhere.orgId = student.orgId;
    }

    const peers = await prisma.user.findMany({
      where: userWhere,
      select: { id: true, name: true, rollNumber: true, batchId: true },
    });
    const peerIds = peers.map((p) => p.id);
    const peerBatchIds = Array.from(
      new Set(peers.map((p) => p.batchId).filter((id): id is string => Boolean(id)))
    );

    const [attempts, batches] = await Promise.all([
      peerIds.length > 0
        ? prisma.roundAttempt.findMany({
            where: {
              studentId: { in: peerIds },
              status: { in: [AttemptStatus.EVALUATED, AttemptStatus.AUTO_SUBMITTED] },
              maxPossibleScore: { gt: 0 },
            },
          })
        : [],
      peerBatchIds.length > 0
        ? prisma.batch.findMany({
            where: { id: { in: peerBatchIds } },
            select: { id: true, name: true },
          })
        : [],
    ]);

    const batchMap = new Map(batches.map((b) => [b.id, b.name]));

    const stats = new Map<string, { sumPct: number; count: number; rounds: Set<RoundType> }>();
    for (const att of attempts) {
      const s = stats.get(att.studentId) ?? { sumPct: 0, count: 0, rounds: new Set<RoundType>() };
      s.sumPct += (att.finalScore / att.maxPossibleScore) * 100;
      s.count += 1;
      s.rounds.add(att.roundType as RoundType);
      stats.set(att.studentId, s);
    }

    const entries = peers
      .map((p) => {
        const s = stats.get(p.id);
        return {
          studentId: p.id,
          name: p.name,
          rollNumber: p.rollNumber ?? undefined,
          batchName: p.batchId ? batchMap.get(p.batchId) : undefined,
          avgScorePct: s && s.count > 0 ? round2(s.sumPct / s.count) : 0,
          roundsCompleted: s?.rounds.size ?? 0,
        };
      })
      .sort((a, b) => b.avgScorePct - a.avgScorePct || b.roundsCompleted - a.roundsCompleted);

    return entries.map((e, idx) => ({ rank: idx + 1, ...e }));
  },

  async getFacultyBatchAnalytics(
    batchId: string,
    facultyId?: string
  ): Promise<FacultyBatchAnalyticsDTO> {
    if (!isValidObjectId(batchId)) {
      throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    }
    const batch = await prisma.batch.findUnique({ where: { id: batchId } });
    if (!batch) throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');

    if (
      facultyId &&
      !batch.facultyIds.includes(facultyId) &&
      !batch.evaluatorIds.includes(facultyId)
    ) {
      throw new AppError('You are not assigned to this batch', 403, 'FORBIDDEN');
    }

    const [students, attempts] = await Promise.all([
      prisma.user.findMany({
        where: { batchId, role: UserRole.STUDENT, isActive: true },
        select: { id: true, name: true, email: true, rollNumber: true },
      }),
      prisma.roundAttempt.findMany({
        where: {
          batchId,
          status: {
            in: [
              AttemptStatus.EVALUATED,
              AttemptStatus.AUTO_SUBMITTED,
              AttemptStatus.PENDING_EVAL,
            ],
          },
        },
      }),
    ]);

    const attemptedStudentSet = new Set(attempts.map((a) => a.studentId));
    const nonAttempters = students
      .filter((s) => !attemptedStudentSet.has(s.id))
      .map((s) => ({
        id: s.id,
        name: s.name,
        email: s.email,
        rollNumber: s.rollNumber ?? undefined,
      }));

    const roundBuckets = new Map<RoundType, { sumPct: number; count: number }>();
    const topicBuckets = new Map<string, { sumAcc: number; count: number }>();
    const studentBuckets = new Map<string, { sumPct: number; count: number }>();

    for (const att of attempts) {
      const rt = att.roundType as RoundType;
      if (att.maxPossibleScore > 0) {
        const pct = (att.finalScore / att.maxPossibleScore) * 100;
        const rb = roundBuckets.get(rt) ?? { sumPct: 0, count: 0 };
        rb.sumPct += pct;
        rb.count += 1;
        roundBuckets.set(rt, rb);

        const sb = studentBuckets.get(att.studentId) ?? { sumPct: 0, count: 0 };
        sb.sumPct += pct;
        sb.count += 1;
        studentBuckets.set(att.studentId, sb);
      }

      for (const sec of att.sectionBreakdown ?? []) {
        const tb = topicBuckets.get(sec.section) ?? { sumAcc: 0, count: 0 };
        tb.sumAcc += sec.accuracyPct;
        tb.count += 1;
        topicBuckets.set(sec.section, tb);
      }
    }

    const roundAverages = ALL_ROUNDS.map((r) => {
      const b = roundBuckets.get(r);
      return {
        round: ROUND_LABELS[r],
        roundType: r,
        avgPct: b && b.count > 0 ? round2(b.sumPct / b.count) : 0,
        attempts: b?.count ?? 0,
      };
    });

    const weakTopics = Array.from(topicBuckets.entries())
      .map(([topic, tb]) => ({
        topic,
        accuracyPct: round2(tb.sumAcc / tb.count),
        attempts: tb.count,
      }))
      .sort((a, b) => a.accuracyPct - b.accuracyPct)
      .slice(0, 10);

    const studentNameMap = new Map(students.map((s) => [s.id, s.name]));
    const topPerformers = Array.from(studentBuckets.entries())
      .map(([sid, sb]) => ({
        studentId: sid,
        name: studentNameMap.get(sid) ?? 'Student',
        avgScorePct: round2(sb.sumPct / sb.count),
      }))
      .sort((a, b) => b.avgScorePct - a.avgScorePct)
      .slice(0, 10);

    return {
      batchId,
      batchName: batch.name,
      totalStudents: students.length,
      attemptedStudents: attemptedStudentSet.size,
      roundAverages,
      weakTopics,
      nonAttempters,
      topPerformers,
    };
  },

  async listFacultySubmissions(facultyId: string, query: Record<string, unknown>) {
    const batches = await prisma.batch.findMany({
      where: {
        OR: [{ facultyIds: { has: facultyId } }, { evaluatorIds: { has: facultyId } }],
      },
      select: { id: true },
    });
    const batchIds = batches.map((b) => b.id);

    if (typeof query.batchId === 'string' && isValidObjectId(query.batchId)) {
      if (!batchIds.includes(query.batchId)) {
        throw new AppError('You are not assigned to this batch', 403, 'FORBIDDEN');
      }
    }

    const targetBatchFilter =
      typeof query.batchId === 'string' && isValidObjectId(query.batchId)
        ? query.batchId
        : batchIds.length > 0
        ? { in: batchIds }
        : null;

    if (!targetBatchFilter) return [];

    const where: Prisma.RoundAttemptWhereInput = {
      batchId: targetBatchFilter,
      status: { not: AttemptStatus.IN_PROGRESS },
      ...(query.roundType ? { roundType: Number(query.roundType) } : {}),
    };

    const docs = await prisma.roundAttempt.findMany({
      where,
      orderBy: { submittedAt: 'desc' },
      take: 100,
    });

    const studentIds = Array.from(new Set(docs.map((d) => d.studentId)));
    const students =
      studentIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: studentIds } },
            select: { id: true, name: true, email: true, rollNumber: true },
          })
        : [];
    const studentMap = new Map(students.map((s) => [s.id, s]));

    return docs.map((d) => {
      const stu = studentMap.get(d.studentId);
      return {
        id: d.id,
        student: stu
          ? {
              _id: stu.id,
              id: stu.id,
              name: stu.name,
              email: stu.email,
              rollNumber: stu.rollNumber ?? undefined,
            }
          : null,
        roundType: d.roundType,
        status: d.status,
        finalScore: d.finalScore,
        originalScore: d.originalScore ?? undefined,
        overriddenScore: d.overriddenScore ?? undefined,
        overrideReason: d.overrideReason ?? undefined,
        maxPossibleScore: d.maxPossibleScore,
        submittedAt: d.submittedAt?.toISOString(),
      };
    });
  },

  async getAdminOverview(): Promise<AdminAnalyticsDTO> {
    const [totalUsers, attempts, departments, questions, studentUsers] = await Promise.all([
      prisma.user.count({ where: { isActive: true } }),
      prisma.roundAttempt.findMany({
        where: {
          status: { in: [AttemptStatus.EVALUATED, AttemptStatus.AUTO_SUBMITTED] },
        },
      }),
      prisma.department.findMany(),
      prisma.question.findMany({ where: { isLatest: true }, take: 200 }),
      prisma.user.findMany({
        where: { role: UserRole.STUDENT },
        select: { id: true, departmentId: true },
      }),
    ]);

    const roundBuckets = new Map<RoundType, { sumPct: number; count: number }>();
    for (const att of attempts) {
      if (att.maxPossibleScore <= 0) continue;
      const rt = att.roundType as RoundType;
      const rb = roundBuckets.get(rt) ?? { sumPct: 0, count: 0 };
      rb.sumPct += (att.finalScore / att.maxPossibleScore) * 100;
      rb.count += 1;
      roundBuckets.set(rt, rb);
    }

    const roundAverages = ALL_ROUNDS.map((r) => {
      const b = roundBuckets.get(r);
      return {
        round: ROUND_LABELS[r],
        roundType: r,
        avgPct: b && b.count > 0 ? round2(b.sumPct / b.count) : 0,
        attempts: b?.count ?? 0,
      };
    });

    const studentDeptMap = new Map(
      studentUsers
        .filter((u): u is { id: string; departmentId: string } => Boolean(u.departmentId))
        .map((u) => [u.id, u.departmentId])
    );

    const deptBuckets = new Map<string, { sumPct: number; count: number }>();
    for (const att of attempts) {
      if (att.maxPossibleScore <= 0) continue;
      const deptId = studentDeptMap.get(att.studentId);
      if (!deptId) continue;
      const db = deptBuckets.get(deptId) ?? { sumPct: 0, count: 0 };
      db.sumPct += (att.finalScore / att.maxPossibleScore) * 100;
      db.count += 1;
      deptBuckets.set(deptId, db);
    }

    const departmentComparisons = departments.map((d) => {
      const db = deptBuckets.get(d.id);
      return {
        department: d.name,
        avgPct: db && db.count > 0 ? round2(db.sumPct / db.count) : 0,
        attempts: db?.count ?? 0,
      };
    });

    const qMap = new Map(questions.map((q) => [q.id, q]));
    const qStats = new Map<string, { correct: number; total: number }>();
    for (const att of attempts) {
      for (const ans of att.answers ?? []) {
        const q = qMap.get(ans.questionId);
        if (!q || q.correctOptionIndex === null || q.correctOptionIndex === undefined) continue;
        if (ans.selectedOptionIndex === null || ans.selectedOptionIndex === undefined) continue;
        const st = qStats.get(ans.questionId) ?? { correct: 0, total: 0 };
        st.total += 1;
        if (ans.selectedOptionIndex === q.correctOptionIndex) st.correct += 1;
        qStats.set(ans.questionId, st);
      }
    }

    const questionDifficultyAccuracy = Array.from(qStats.entries())
      .map(([questionId, st]) => {
        const q = qMap.get(questionId)!;
        return {
          questionId,
          title: q.title,
          roundType: q.roundType as RoundType,
          difficulty: q.difficulty as DifficultyLevel,
          attempts: st.total,
          accuracyPct: round2((st.correct / st.total) * 100),
        };
      })
      .sort((a, b) => a.accuracyPct - b.accuracyPct)
      .slice(0, 50);

    return {
      totalUsers,
      totalAttempts: attempts.length,
      roundAverages,
      departmentComparisons,
      questionDifficultyAccuracy,
    };
  },

  async getStudentScorecardPayload(attemptId: string, requesterId: string, isPrivileged: boolean) {
    const result = await attemptsService.getResult(attemptId, requesterId, isPrivileged);
    const student = await prisma.user.findUnique({
      where: { id: result.attempt.studentId },
      select: { name: true, email: true, rollNumber: true },
    });
    return {
      studentName: student?.name ?? 'Candidate',
      studentEmail: student?.email ?? '',
      rollNumber: student?.rollNumber ?? undefined,
      attempt: result.attempt,
    };
  },
};
