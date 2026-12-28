import crypto from 'crypto';
import { GDSession, Prisma } from '@prisma/client';
import {
  AttemptStatus,
  GDGlobalSettingsDTO,
  GDSessionDTO,
  GDSessionStatus,
  RoundType,
  UserRole,
} from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { livekitService } from '../../services/livekit.service';
import { getSocketServer } from '../../sockets';
import { AppError } from '../../utils/AppError';
import { configsService } from '../configs/configs.service';

const DEFAULT_GD_SETTINGS: GDGlobalSettingsDTO = {
  defaultPrepSeconds: 120,
  defaultDiscussSeconds: 600,
  minGroupSize: 4,
  maxGroupSize: 8,
  defaultPeerFeedbackEnabled: true,
  defaultRecordingEnabled: false,
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateSessionCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `GD-${suffix}`;
}

async function resolveUniqueSessionCode(preferred?: string): Promise<string> {
  if (preferred?.trim()) {
    const clean = preferred.trim().toUpperCase();
    const exists = await prisma.gDSession.findUnique({
      where: { sessionCode: clean },
      select: { id: true },
    });
    if (exists) {
      throw new AppError(
        `GD session code "${clean}" is already in use`,
        409,
        'DUPLICATE_SESSION_CODE'
      );
    }
    return clean;
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = generateSessionCode();
    const exists = await prisma.gDSession.findUnique({
      where: { sessionCode: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
  }
  return `GD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function mapSessionDTO(session: GDSession, includePrivate = false): Promise<GDSessionDTO> {
  const staffIds = new Set<string>(session.facultyIds.filter(isValidObjectId));
  for (const e of session.facultyEvaluations ?? []) {
    if (isValidObjectId(e.evaluatorId)) staffIds.add(e.evaluatorId);
  }
  if (includePrivate) {
    for (const n of session.privateNotes ?? []) {
      if (isValidObjectId(n.authorId)) staffIds.add(n.authorId);
    }
  }

  const validParticipantIds = session.participantIds.filter(isValidObjectId);
  const staffList = Array.from(staffIds);
  const [topic, participants, staffUsers] = await Promise.all([
    isValidObjectId(session.topicId)
      ? prisma.question.findUnique({
          where: { id: session.topicId },
          select: { title: true, prompt: true },
        })
      : null,
    validParticipantIds.length > 0
      ? prisma.user.findMany({
          where: { id: { in: validParticipantIds } },
          select: { id: true, name: true, email: true },
        })
      : [],
    staffList.length > 0
      ? prisma.user.findMany({
          where: { id: { in: staffList } },
          select: { id: true, name: true, email: true },
        })
      : [],
  ]);

  const userMap = new Map(
    participants.map((u) => [u.id, { id: u.id, name: u.name, email: u.email }])
  );
  const staffMap = new Map(
    staffUsers.map((u) => [u.id, { id: u.id, name: u.name, email: u.email }])
  );

  const peerBuckets = new Map<string, number[]>();
  for (const pf of session.peerEvaluations ?? []) {
    const arr = peerBuckets.get(pf.toStudentId) ?? [];
    arr.push(pf.totalScore);
    peerBuckets.set(pf.toStudentId, arr);
  }
  const peerAverages: Record<string, { avgScore: number; count: number }> = {};
  for (const [sid, scores] of peerBuckets.entries()) {
    const sum = scores.reduce((a, b) => a + b, 0);
    peerAverages[sid] = {
      avgScore: round2(sum / scores.length),
      count: scores.length,
    };
  }

  return {
    id: session.id,
    title: session.title,
    batchId: session.batchId,
    topicId: session.topicId,
    topicTitle: topic?.title ?? 'GD Topic',
    topicPrompt: topic?.prompt ?? '',
    roomName: session.roomName,
    sessionCode: session.sessionCode,
    status: session.status as GDSessionStatus,
    prepSeconds: session.prepSeconds,
    discussSeconds: session.discussSeconds,
    maxParticipants: session.maxParticipants ?? 8,
    phaseEndsAt: session.phaseEndsAt?.toISOString(),
    recordingEnabled: session.recordingEnabled,
    peerFeedbackEnabled: session.peerFeedbackEnabled,
    recordingAssetId: session.recordingAssetId ?? undefined,
    facultyIds: session.facultyIds,
    facultyMonitors: session.facultyIds
      .map((id) => staffMap.get(id))
      .filter((u): u is { id: string; name: string; email: string } => Boolean(u)),
    participantIds: session.participantIds,
    participants: session.participantIds
      .map((id) => userMap.get(id))
      .filter((u): u is { id: string; name: string; email: string } => Boolean(u)),
    participantMetrics: (session.participantMetrics ?? []).map((m) => ({
      studentId: m.studentId,
      studentName: userMap.get(m.studentId)?.name,
      speakingTimeSec: m.speakingTimeSec,
      joinLeaveLogs: (m.joinLeaveLogs ?? []).map((l) => ({
        action: l.action as 'JOIN' | 'LEAVE',
        timestamp: l.timestamp.toISOString(),
      })),
    })),
    facultyEvaluations: (session.facultyEvaluations ?? []).map((e) => ({
      evaluatorId: e.evaluatorId,
      evaluatorName: staffMap.get(e.evaluatorId)?.name,
      studentId: e.studentId,
      scoresByCriterion: (e.scoresByCriterion as Record<string, number>) ?? {},
      totalScore: e.totalScore,
      comment: e.comment ?? undefined,
      submittedAt: e.submittedAt.toISOString(),
    })),
    privateNotes: includePrivate
      ? [...(session.privateNotes ?? [])]
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map((n) => ({
            id: n.id,
            authorId: n.authorId,
            authorName: staffMap.get(n.authorId)?.name ?? 'Faculty',
            studentId: n.studentId ?? undefined,
            studentName: n.studentId ? userMap.get(n.studentId)?.name : undefined,
            content: n.content,
            updatedAt: n.updatedAt.toISOString(),
          }))
      : undefined,
    peerAverages,
    rubricId: session.rubricId ?? undefined,
    createdAt: session.createdAt.toISOString(),
  };
}

export const gdService = {
  async getSettings(): Promise<GDGlobalSettingsDTO> {
    let doc = await prisma.gDGlobalSettings.findFirst();
    if (!doc) {
      doc = await prisma.gDGlobalSettings.create({ data: DEFAULT_GD_SETTINGS });
    }
    return {
      defaultPrepSeconds: doc.defaultPrepSeconds,
      defaultDiscussSeconds: doc.defaultDiscussSeconds,
      minGroupSize: doc.minGroupSize,
      maxGroupSize: doc.maxGroupSize,
      defaultPeerFeedbackEnabled: doc.defaultPeerFeedbackEnabled,
      defaultRecordingEnabled: doc.defaultRecordingEnabled,
    };
  },

  async updateSettings(input: GDGlobalSettingsDTO): Promise<GDGlobalSettingsDTO> {
    let doc = await prisma.gDGlobalSettings.findFirst();
    if (!doc) {
      doc = await prisma.gDGlobalSettings.create({ data: DEFAULT_GD_SETTINGS });
    }
    const updated = await prisma.gDGlobalSettings.update({
      where: { id: doc.id },
      data: {
        defaultPrepSeconds: input.defaultPrepSeconds,
        defaultDiscussSeconds: input.defaultDiscussSeconds,
        minGroupSize: input.minGroupSize,
        maxGroupSize: Math.max(input.minGroupSize, input.maxGroupSize),
        defaultPeerFeedbackEnabled: input.defaultPeerFeedbackEnabled,
        defaultRecordingEnabled: input.defaultRecordingEnabled,
      },
    });
    return {
      defaultPrepSeconds: updated.defaultPrepSeconds,
      defaultDiscussSeconds: updated.defaultDiscussSeconds,
      minGroupSize: updated.minGroupSize,
      maxGroupSize: updated.maxGroupSize,
      defaultPeerFeedbackEnabled: updated.defaultPeerFeedbackEnabled,
      defaultRecordingEnabled: updated.defaultRecordingEnabled,
    };
  },

  async createSession(
    creatorId: string,
    input: {
      title: string;
      batchId: string;
      topicId: string;
      sessionCode?: string;
      openJoinByCode?: boolean;
      maxParticipants?: number;
      facultyIds?: string[];
      participantIds?: string[];
      randomGroupSize?: number;
      prepSeconds?: number;
      discussSeconds?: number;
      recordingEnabled?: boolean;
      peerFeedbackEnabled?: boolean;
    }
  ): Promise<GDSessionDTO> {
    if (!isValidObjectId(input.batchId)) {
      throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    }
    if (!isValidObjectId(input.topicId)) {
      throw new AppError('GD topic not found', 404, 'TOPIC_NOT_FOUND');
    }

    const [batch, topic, settings] = await Promise.all([
      prisma.batch.findUnique({ where: { id: input.batchId } }),
      prisma.question.findUnique({ where: { id: input.topicId } }),
      this.getSettings(),
    ]);

    if (!batch) throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
    if (!topic) throw new AppError('GD topic not found', 404, 'TOPIC_NOT_FOUND');

    const maxParticipants = Math.min(20, Math.max(2, input.maxParticipants ?? 8));

    let finalParticipantIds = Array.from(new Set(input.participantIds ?? [])).filter(
      isValidObjectId
    );
    const hasExplicitParticipants = input.participantIds !== undefined;

    if (finalParticipantIds.length === 0 && !hasExplicitParticipants && !input.openJoinByCode) {
      const size = Math.min(maxParticipants, input.randomGroupSize ?? 6);
      const students = await prisma.user.findMany({
        where: {
          batchId: input.batchId,
          role: UserRole.STUDENT,
          isActive: true,
        },
        select: { id: true },
      });
      if (students.length < 4) {
        throw new AppError(
          'At least 4 active students are required in the batch, or enable Join by Session Code / select students manually',
          400,
          'INSUFFICIENT_STUDENTS'
        );
      }
      finalParticipantIds = shuffle(students)
        .slice(0, size)
        .map((s) => s.id);
    }

    if (finalParticipantIds.length > maxParticipants) {
      throw new AppError(
        `GD groups can contain at most ${maxParticipants} students`,
        400,
        'INVALID_GROUP_SIZE'
      );
    }

    await configsService.listRubrics();
    const gdRubric = await prisma.rubric.findFirst({
      where: { subType: 'GD', isActive: true },
    });

    const facultyIdSet =
      input.facultyIds !== undefined
        ? new Set(input.facultyIds.filter(isValidObjectId))
        : new Set<string>(
            [creatorId, ...(batch.facultyIds ?? []), ...(batch.evaluatorIds ?? [])].filter(
              isValidObjectId
            )
          );

    const sessionCode = await resolveUniqueSessionCode(input.sessionCode);

    const doc = await prisma.gDSession.create({
      data: {
        title: input.title.trim(),
        batchId: input.batchId,
        topicId: input.topicId,
        roomName: `gd-${crypto.randomUUID()}`,
        sessionCode,
        status: GDSessionStatus.SCHEDULED,
        prepSeconds: input.prepSeconds ?? settings.defaultPrepSeconds,
        discussSeconds: input.discussSeconds ?? settings.defaultDiscussSeconds,
        maxParticipants,
        recordingEnabled: input.recordingEnabled ?? settings.defaultRecordingEnabled,
        peerFeedbackEnabled: input.peerFeedbackEnabled ?? settings.defaultPeerFeedbackEnabled,
        facultyIds: Array.from(facultyIdSet),
        participantIds: finalParticipantIds,
        rubricId: gdRubric?.id,
        participantMetrics: finalParticipantIds.map((id) => ({
          studentId: id,
          speakingTimeSec: 0,
          joinLeaveLogs: [],
        })),
      },
    });

    return mapSessionDTO(doc, true);
  },

  async updateSession(
    sessionId: string,
    actorId: string,
    actorRole: UserRole,
    input: {
      title?: string;
      batchId?: string;
      topicId?: string;
      sessionCode?: string;
      maxParticipants?: number;
      facultyIds?: string[];
      participantIds?: string[];
      prepSeconds?: number;
      discussSeconds?: number;
      recordingEnabled?: boolean;
      peerFeedbackEnabled?: boolean;
      status?: GDSessionStatus;
    }
  ): Promise<{ before: GDSessionDTO; after: GDSessionDTO }> {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    }
    const session = await prisma.gDSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');

    if (actorRole === UserRole.FACULTY && !session.facultyIds.includes(actorId)) {
      throw new AppError(
        'Only assigned faculty or Super Admin can edit this GD session',
        403,
        'FORBIDDEN'
      );
    }

    const before = await mapSessionDTO(session, true);
    const data: Prisma.GDSessionUpdateInput = {};

    if (input.batchId && input.batchId !== session.batchId) {
      if (!isValidObjectId(input.batchId)) {
        throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
      }
      const batch = await prisma.batch.findUnique({ where: { id: input.batchId } });
      if (!batch) throw new AppError('Batch not found', 404, 'BATCH_NOT_FOUND');
      data.batchId = input.batchId;
    }

    if (input.topicId && input.topicId !== session.topicId) {
      if (!isValidObjectId(input.topicId)) {
        throw new AppError('GD topic not found', 404, 'TOPIC_NOT_FOUND');
      }
      const topic = await prisma.question.findUnique({ where: { id: input.topicId } });
      if (!topic) throw new AppError('GD topic not found', 404, 'TOPIC_NOT_FOUND');
      data.topicId = input.topicId;
    }

    if (input.sessionCode?.trim()) {
      const cleanCode = input.sessionCode.trim().toUpperCase();
      if (cleanCode !== session.sessionCode) {
        const conflict = await prisma.gDSession.findFirst({
          where: {
            sessionCode: cleanCode,
            id: { not: session.id },
          },
          select: { id: true },
        });
        if (conflict) {
          throw new AppError(
            `GD session code "${cleanCode}" is already in use`,
            409,
            'DUPLICATE_SESSION_CODE'
          );
        }
        data.sessionCode = cleanCode;
      }
    }

    let nextLimit = session.maxParticipants ?? 8;
    if (actorRole === UserRole.SUPER_ADMIN) {
      if (input.maxParticipants !== undefined) {
        nextLimit = Math.min(20, Math.max(2, input.maxParticipants));
        data.maxParticipants = nextLimit;
      }
      if (input.facultyIds !== undefined) {
        data.facultyIds = Array.from(new Set(input.facultyIds)).filter(isValidObjectId);
      }
    }

    if (input.participantIds !== undefined) {
      const uniqueParticipants = Array.from(new Set(input.participantIds)).filter(isValidObjectId);
      if (uniqueParticipants.length > nextLimit) {
        throw new AppError(
          `Assigned students (${uniqueParticipants.length}) exceed GD room size limit (${nextLimit})`,
          400,
          'INVALID_GROUP_SIZE'
        );
      }
      data.participantIds = uniqueParticipants;
      const existingMetricIds = new Set(session.participantMetrics.map((m) => m.studentId));
      const nextMetrics = [...session.participantMetrics];
      for (const sid of uniqueParticipants) {
        if (!existingMetricIds.has(sid)) {
          nextMetrics.push({
            studentId: sid,
            speakingTimeSec: 0,
            joinLeaveLogs: [],
          });
        }
      }
      data.participantMetrics = nextMetrics;
    } else if (session.participantIds.length > nextLimit) {
      throw new AppError(
        `Cannot reduce GD size below current participant count (${session.participantIds.length})`,
        400,
        'INVALID_GROUP_SIZE'
      );
    }

    const prepSeconds = input.prepSeconds ?? session.prepSeconds;
    const discussSeconds = input.discussSeconds ?? session.discussSeconds;

    if (input.title !== undefined) data.title = input.title.trim();
    if (input.prepSeconds !== undefined) data.prepSeconds = input.prepSeconds;
    if (input.discussSeconds !== undefined) data.discussSeconds = input.discussSeconds;
    if (input.recordingEnabled !== undefined) data.recordingEnabled = input.recordingEnabled;
    if (input.peerFeedbackEnabled !== undefined) {
      data.peerFeedbackEnabled = input.peerFeedbackEnabled;
    }
    if (input.status !== undefined && input.status !== session.status) {
      data.status = input.status;
      if (input.status === GDSessionStatus.PREP) {
        data.phaseEndsAt = new Date(Date.now() + prepSeconds * 1000);
      } else if (input.status === GDSessionStatus.DISCUSSION) {
        data.phaseEndsAt = new Date(Date.now() + discussSeconds * 1000);
      } else if (
        input.status === GDSessionStatus.SCHEDULED ||
        input.status === GDSessionStatus.COMPLETED
      ) {
        data.phaseEndsAt = null;
      }
    }

    const updated = await prisma.gDSession.update({
      where: { id: sessionId },
      data,
    });

    const [after, publicAfter] = await Promise.all([
      mapSessionDTO(updated, true),
      mapSessionDTO(updated, false),
    ]);
    getSocketServer()?.to(`gd:${sessionId}`).emit('gd:phase-changed', publicAfter);
    return { before, after };
  },

  async deleteSession(
    sessionId: string,
    actorId: string,
    actorRole: UserRole
  ): Promise<GDSessionDTO> {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    }
    const session = await prisma.gDSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');

    if (actorRole === UserRole.FACULTY && !session.facultyIds.includes(actorId)) {
      throw new AppError(
        'Only assigned faculty or Super Admin can delete this GD session',
        403,
        'FORBIDDEN'
      );
    }

    const snapshot = await mapSessionDTO(session);
    await prisma.gDSession.delete({ where: { id: sessionId } });
    return snapshot;
  },

  async autoAllocateBatch(
    creatorId: string,
    input: {
      titlePrefix: string;
      batchId: string;
      topicId: string;
      groupSize: number;
      prepSeconds?: number;
      discussSeconds?: number;
      recordingEnabled?: boolean;
      peerFeedbackEnabled?: boolean;
    }
  ): Promise<GDSessionDTO[]> {
    if (!isValidObjectId(input.batchId)) {
      throw new AppError('Batch needs at least 4 active students for GD allocation', 400, 'INSUFFICIENT_STUDENTS');
    }
    const students = await prisma.user.findMany({
      where: {
        batchId: input.batchId,
        role: UserRole.STUDENT,
        isActive: true,
      },
      select: { id: true },
    });

    if (students.length < 4) {
      throw new AppError(
        'Batch needs at least 4 active students for GD allocation',
        400,
        'INSUFFICIENT_STUDENTS'
      );
    }

    const shuffled = shuffle(students.map((s) => s.id));
    const groups: string[][] = [];
    for (let i = 0; i < shuffled.length; i += input.groupSize) {
      const slice = shuffled.slice(i, i + input.groupSize);
      if (slice.length < 4 && groups.length > 0) {
        const last = groups[groups.length - 1];
        for (const id of slice) {
          if (last.length < 8) last.push(id);
        }
      } else if (slice.length >= 4) {
        groups.push(slice);
      }
    }

    const created: GDSessionDTO[] = [];
    for (let idx = 0; idx < groups.length; idx++) {
      created.push(
        await this.createSession(creatorId, {
          title: `${input.titlePrefix} #${idx + 1}`,
          batchId: input.batchId,
          topicId: input.topicId,
          participantIds: groups[idx],
          prepSeconds: input.prepSeconds,
          discussSeconds: input.discussSeconds,
          recordingEnabled: input.recordingEnabled,
          peerFeedbackEnabled: input.peerFeedbackEnabled,
        })
      );
    }
    return created;
  },

  async syncExpiredPhase(session: GDSession): Promise<GDSession> {
    if (!session.phaseEndsAt) return session;
    const nowMs = Date.now();
    let current = session;
    let changed = false;

    for (let step = 0; step < 3; step++) {
      if (!current.phaseEndsAt || current.phaseEndsAt.getTime() > nowMs) break;
      const endedAt = current.phaseEndsAt.getTime();
      let nextStatus: GDSessionStatus | null = null;
      let nextEndsAt: Date | null = null;

      if (current.status === GDSessionStatus.PREP) {
        nextStatus = GDSessionStatus.DISCUSSION;
        nextEndsAt = new Date(endedAt + current.discussSeconds * 1000);
      } else if (current.status === GDSessionStatus.DISCUSSION) {
        if (current.peerFeedbackEnabled) {
          nextStatus = GDSessionStatus.PEER_FEEDBACK;
          nextEndsAt = new Date(endedAt + 180 * 1000);
        } else {
          nextStatus = GDSessionStatus.COMPLETED;
          nextEndsAt = null;
        }
      } else if (current.status === GDSessionStatus.PEER_FEEDBACK) {
        nextStatus = GDSessionStatus.COMPLETED;
        nextEndsAt = null;
      }

      if (!nextStatus) break;
      current = await prisma.gDSession.update({
        where: { id: current.id },
        data: { status: nextStatus, phaseEndsAt: nextEndsAt },
      });
      changed = true;
    }

    if (changed) {
      const dto = await mapSessionDTO(current, false);
      getSocketServer()?.to(`gd:${current.id}`).emit('gd:phase-changed', dto);
    }
    return current;
  },

  async sweepExpiredPhases(): Promise<number> {
    const expired = await prisma.gDSession.findMany({
      where: {
        status: {
          in: [GDSessionStatus.PREP, GDSessionStatus.DISCUSSION, GDSessionStatus.PEER_FEEDBACK],
        },
        phaseEndsAt: { lte: new Date() },
      },
      take: 100,
    });
    let transitioned = 0;
    for (const s of expired) {
      const updated = await this.syncExpiredPhase(s);
      if (updated.status !== s.status) transitioned++;
    }
    return transitioned;
  },

  async listSessions(
    filterInput: { facultyId?: string; studentId?: string },
    includePrivate = false
  ): Promise<GDSessionDTO[]> {
    const where: Prisma.GDSessionWhereInput = {};
    if (filterInput.facultyId) {
      where.facultyIds = { has: filterInput.facultyId };
    }
    if (filterInput.studentId) {
      where.participantIds = { has: filterInput.studentId };
    }
    const docs = await prisma.gDSession.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const synced = await Promise.all(docs.map((d) => this.syncExpiredPhase(d)));
    return Promise.all(synced.map((d) => mapSessionDTO(d, includePrivate)));
  },

  async getSession(
    sessionId: string,
    includePrivate = false,
    actor?: { id: string; role: UserRole }
  ): Promise<GDSessionDTO> {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    }
    let doc = await prisma.gDSession.findUnique({ where: { id: sessionId } });
    if (!doc) throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    doc = await this.syncExpiredPhase(doc);

    if (actor && actor.role !== UserRole.SUPER_ADMIN) {
      if (actor.role === UserRole.STUDENT) {
        if (!doc.participantIds.includes(actor.id)) {
          throw new AppError('You are not assigned to this GD room', 403, 'GD_FORBIDDEN');
        }
      } else if (actor.role === UserRole.FACULTY) {
        let isAssigned = doc.facultyIds.includes(actor.id);
        if (!isAssigned && doc.batchId) {
          const batch = await prisma.batch.findUnique({
            where: { id: doc.batchId },
            select: { facultyIds: true, evaluatorIds: true },
          });
          isAssigned = Boolean(
            batch &&
              (batch.facultyIds.includes(actor.id) || batch.evaluatorIds.includes(actor.id))
          );
        }
        if (!isAssigned) {
          throw new AppError('You are not assigned to monitor this GD room', 403, 'GD_FORBIDDEN');
        }
      }
    }

    return mapSessionDTO(doc, includePrivate);
  },

  async listBatchStudents(batchId: string) {
    if (!isValidObjectId(batchId)) {
      throw new AppError('Invalid batch ID', 400, 'INVALID_BATCH');
    }
    const docs = await prisma.user.findMany({
      where: {
        batchId,
        role: UserRole.STUDENT,
        isActive: true,
      },
      select: { id: true, name: true, email: true, rollNumber: true },
      orderBy: { name: 'asc' },
    });
    return docs.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      rollNumber: u.rollNumber ?? undefined,
    }));
  },

  async listFacultyOptions() {
    const docs = await prisma.user.findMany({
      where: {
        role: UserRole.FACULTY,
        isActive: true,
      },
      select: { id: true, name: true, email: true, departmentId: true },
      orderBy: { name: 'asc' },
    });
    return docs.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      departmentId: u.departmentId ?? undefined,
    }));
  },

  async joinByCode(studentId: string, sessionCodeInput: string): Promise<GDSessionDTO> {
    const cleanCode = sessionCodeInput.trim().toUpperCase();
    const session = await prisma.gDSession.findUnique({ where: { sessionCode: cleanCode } });
    if (!session) {
      throw new AppError(`Invalid GD session code "${cleanCode}"`, 404, 'GD_CODE_NOT_FOUND');
    }
    if (session.status === GDSessionStatus.COMPLETED) {
      throw new AppError('This GD session has already completed', 400, 'GD_SESSION_COMPLETED');
    }

    const student = await prisma.user.findUnique({
      where: { id: studentId },
      select: { batchId: true },
    });
    if (session.batchId && student?.batchId !== session.batchId) {
      throw new AppError(
        'This GD session belongs to a different batch',
        403,
        'GD_BATCH_MISMATCH'
      );
    }

    const limit = session.maxParticipants ?? 8;
    let updated = session;
    const alreadyJoined = session.participantIds.includes(studentId);
    if (!alreadyJoined) {
      if (session.participantIds.length >= limit) {
        throw new AppError(
          `This GD room already has the maximum ${limit} participants`,
          400,
          'GD_ROOM_FULL'
        );
      }
      const nextParticipants = Array.from(new Set([...session.participantIds, studentId]));
      const nextMetrics = session.participantMetrics.some((m) => m.studentId === studentId)
        ? session.participantMetrics
        : [
            ...session.participantMetrics,
            { studentId, speakingTimeSec: 0, joinLeaveLogs: [] },
          ];
      updated = await prisma.gDSession.update({
        where: { id: session.id },
        data: {
          participantIds: nextParticipants,
          participantMetrics: nextMetrics,
        },
      });
    }

    const dto = await mapSessionDTO(updated);
    getSocketServer()?.to(`gd:${session.id}`).emit('gd:phase-changed', dto);
    return dto;
  },

  async getLiveKitToken(sessionId: string, userId: string, userRole: UserRole) {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    }
    const session = await prisma.gDSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });
    const isObserver = userRole === UserRole.FACULTY || userRole === UserRole.SUPER_ADMIN;

    if (!isObserver) {
      const isParticipant = session.participantIds.includes(userId);
      if (!isParticipant) {
        throw new AppError('You are not assigned to this GD room', 403, 'GD_FORBIDDEN');
      }
      const entry = { action: 'JOIN', timestamp: new Date() };
      const existingIdx = session.participantMetrics.findIndex((m) => m.studentId === userId);
      const nextMetrics = [...session.participantMetrics];
      if (existingIdx >= 0) {
        const current = nextMetrics[existingIdx];
        nextMetrics[existingIdx] = {
          ...current,
          joinLeaveLogs: [...(current.joinLeaveLogs ?? []), entry],
        };
      } else {
        nextMetrics.push({
          studentId: userId,
          speakingTimeSec: 0,
          joinLeaveLogs: [entry],
        });
      }
      await prisma.gDSession.update({
        where: { id: session.id },
        data: { participantMetrics: nextMetrics },
      });
    }

    return livekitService.mintRoomToken({
      roomName: session.roomName,
      identity: userId,
      name: user?.name ?? 'Participant',
      isObserver,
    });
  },

  async advancePhase(
    sessionId: string,
    targetStatus: GDSessionStatus,
    actor?: { id: string; role: UserRole }
  ): Promise<GDSessionDTO> {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    }
    const session = await prisma.gDSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');

    if (actor && actor.role === UserRole.FACULTY) {
      let isAssigned = session.facultyIds.includes(actor.id);
      if (!isAssigned && session.batchId) {
        const batch = await prisma.batch.findUnique({
          where: { id: session.batchId },
          select: { facultyIds: true, evaluatorIds: true },
        });
        isAssigned = Boolean(
          batch &&
            (batch.facultyIds.includes(actor.id) || batch.evaluatorIds.includes(actor.id))
        );
      }
      if (!isAssigned) {
        throw new AppError('Only assigned faculty or Super Admin can advance phase', 403, 'FORBIDDEN');
      }
    }

    let resolvedStatus = targetStatus;
    if (resolvedStatus === GDSessionStatus.PEER_FEEDBACK && !session.peerFeedbackEnabled) {
      resolvedStatus = GDSessionStatus.COMPLETED;
    }

    let phaseEndsAt: Date | null = null;
    if (resolvedStatus === GDSessionStatus.PREP) {
      phaseEndsAt = new Date(Date.now() + session.prepSeconds * 1000);
    } else if (resolvedStatus === GDSessionStatus.DISCUSSION) {
      phaseEndsAt = new Date(Date.now() + session.discussSeconds * 1000);
    } else if (resolvedStatus === GDSessionStatus.PEER_FEEDBACK) {
      phaseEndsAt = new Date(Date.now() + 180 * 1000);
    }

    const updated = await prisma.gDSession.update({
      where: { id: sessionId },
      data: {
        status: resolvedStatus,
        phaseEndsAt,
      },
    });
    const dto = await mapSessionDTO(updated);
    getSocketServer()?.to(`gd:${sessionId}`).emit('gd:phase-changed', dto);
    return dto;
  },

  async recordTelemetry(
    sessionId: string,
    studentId: string,
    input: { action: 'JOIN' | 'LEAVE' | 'SPEAKING_PULSE'; secondsDelta?: number }
  ) {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    }
    const session = await prisma.gDSession.findUnique({
      where: { id: sessionId },
      select: { participantIds: true, participantMetrics: true },
    });
    if (!session) throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    if (!session.participantIds.includes(studentId)) {
      throw new AppError('You are not a participant in this GD room', 403, 'GD_FORBIDDEN');
    }

    const metrics = [...session.participantMetrics];
    let idx = metrics.findIndex((m) => m.studentId === studentId);
    if (idx < 0) {
      metrics.push({
        studentId,
        speakingTimeSec: 0,
        joinLeaveLogs: [],
      });
      idx = metrics.length - 1;
    }

    if (input.action === 'SPEAKING_PULSE') {
      const delta = round2(input.secondsDelta ?? 1);
      metrics[idx] = {
        ...metrics[idx],
        speakingTimeSec: round2((metrics[idx].speakingTimeSec ?? 0) + delta),
      };
    } else {
      metrics[idx] = {
        ...metrics[idx],
        joinLeaveLogs: [
          ...(metrics[idx].joinLeaveLogs ?? []),
          { action: input.action, timestamp: new Date() },
        ],
      };
    }

    await prisma.gDSession.update({
      where: { id: sessionId },
      data: { participantMetrics: metrics },
    });

    const formattedMetrics = metrics.map((m) => ({
      studentId: m.studentId,
      speakingTimeSec: m.speakingTimeSec,
      joinLeaveLogs: (m.joinLeaveLogs ?? []).map((l) => ({
        action: l.action as 'JOIN' | 'LEAVE',
        timestamp: l.timestamp.toISOString(),
      })),
    }));
    const metric = formattedMetrics.find((m) => m.studentId === studentId) ?? {
      studentId,
      speakingTimeSec: 0,
      joinLeaveLogs: [],
    };
    getSocketServer()?.to(`gd:${sessionId}`).emit('gd:telemetry-updated', formattedMetrics);
    return metric;
  },

  async evaluateParticipant(
    sessionId: string,
    evaluatorId: string,
    input: { studentId: string; scoresByCriterion: Record<string, number>; comment?: string },
    actorRole: UserRole = UserRole.FACULTY
  ): Promise<GDSessionDTO> {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    }
    const session = await prisma.gDSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');

    if (actorRole === UserRole.FACULTY) {
      let isAssigned = session.facultyIds.includes(evaluatorId);
      if (!isAssigned && session.batchId) {
        const batch = await prisma.batch.findUnique({
          where: { id: session.batchId },
          select: { facultyIds: true, evaluatorIds: true },
        });
        isAssigned = Boolean(
          batch &&
            (batch.facultyIds.includes(evaluatorId) || batch.evaluatorIds.includes(evaluatorId))
        );
      }
      if (!isAssigned) {
        throw new AppError('Only assigned faculty or Super Admin can evaluate this GD', 403, 'FORBIDDEN');
      }
    }

    if (!session.participantIds.includes(input.studentId)) {
      throw new AppError('Student is not in this GD session', 400, 'INVALID_PARTICIPANT');
    }

    const rubric = session.rubricId
      ? await prisma.rubric.findUnique({ where: { id: session.rubricId } })
      : await prisma.rubric.findFirst({ where: { subType: 'GD', isActive: true } });

    let totalScore = 0;
    let maxScore = 0;
    if (rubric) {
      for (const c of rubric.criteria) {
        const val = input.scoresByCriterion[c.key] ?? 0;
        if (val < 0 || val > c.maxMarks) {
          throw new AppError(
            `Score for ${c.label} must be between 0 and ${c.maxMarks}`,
            400,
            'INVALID_CRITERION_SCORE'
          );
        }
        totalScore += val;
        maxScore += c.maxMarks;
      }
    } else {
      totalScore = Object.values(input.scoresByCriterion).reduce((a, b) => a + b, 0);
      maxScore = 30;
    }

    const existingIdx = session.facultyEvaluations.findIndex(
      (e) => e.evaluatorId === evaluatorId && e.studentId === input.studentId
    );
    const entry: Prisma.GDFacultyEvaluationCreateInput = {
      evaluatorId,
      studentId: input.studentId,
      scoresByCriterion: input.scoresByCriterion as Prisma.InputJsonValue,
      totalScore: round2(totalScore),
      comment: input.comment,
      submittedAt: new Date(),
    };

    const nextEvaluations: Prisma.GDFacultyEvaluationCreateInput[] = session.facultyEvaluations.map(
      (e) => ({
        evaluatorId: e.evaluatorId,
        studentId: e.studentId,
        scoresByCriterion: (e.scoresByCriterion ?? {}) as Prisma.InputJsonValue,
        totalScore: e.totalScore,
        comment: e.comment,
        submittedAt: e.submittedAt,
      })
    );
    if (existingIdx >= 0) {
      nextEvaluations[existingIdx] = entry;
    } else {
      nextEvaluations.push(entry);
    }

    const updated = await prisma.gDSession.update({
      where: { id: sessionId },
      data: { facultyEvaluations: nextEvaluations },
    });

    const allStudentEvals = updated.facultyEvaluations.filter(
      (e) => e.studentId === input.studentId
    );
    const avgFacultyScore = round2(
      allStudentEvals.reduce((s, e) => s + e.totalScore, 0) / allStudentEvals.length
    );

    const now = new Date();
    const attemptData = {
      batchId: updated.batchId,
      gdSessionId: updated.id,
      status: AttemptStatus.EVALUATED,
      startedAt: updated.createdAt,
      expiresAt: now,
      submittedAt: now,
      proctoringPolicy: {
        roundType: RoundType.GROUP_DISCUSSION,
        fullscreenRequired: false,
        tabSwitchLimit: 10,
        blockCopyPaste: false,
        webcamSnapshotIntervalSec: 60,
        multiFaceDetection: false,
        autoSubmitOnViolation: false,
        maxViolations: 10,
      },
      manualScore: avgFacultyScore,
      finalScore: avgFacultyScore,
      originalScore: avgFacultyScore,
      maxPossibleScore: maxScore,
      metrics: {
        totalQuestions: 1,
        attemptedCount: 1,
        correctCount: 1,
        wrongCount: 0,
        accuracyPct: maxScore > 0 ? round2((avgFacultyScore / maxScore) * 100) : 0,
        avgTimePerQuestionSec: 0,
        gdSessionId: updated.id,
      } as Prisma.InputJsonValue,
    };

    const existingAttempt = await prisma.roundAttempt.findFirst({
      where: {
        studentId: input.studentId,
        roundType: RoundType.GROUP_DISCUSSION,
        gdSessionId: updated.id,
      },
    });
    if (existingAttempt) {
      await prisma.roundAttempt.update({
        where: { id: existingAttempt.id },
        data: attemptData,
      });
    } else {
      await prisma.roundAttempt.create({
        data: {
          studentId: input.studentId,
          roundType: RoundType.GROUP_DISCUSSION,
          ...attemptData,
        },
      });
    }

    const [dto, publicDto] = await Promise.all([
      mapSessionDTO(updated, true),
      mapSessionDTO(updated, false),
    ]);
    getSocketServer()?.to(`gd:${sessionId}`).emit('gd:score-updated', publicDto);
    return dto;
  },

  async savePrivateNote(
    sessionId: string,
    authorId: string,
    authorRole: UserRole,
    input: { studentId?: string; content: string }
  ): Promise<GDSessionDTO> {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    }
    const session = await prisma.gDSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');

    if (authorRole === UserRole.FACULTY && !session.facultyIds.includes(authorId)) {
      throw new AppError(
        'Only assigned faculty or Super Admin can add private notes to this GD',
        403,
        'FORBIDDEN'
      );
    }

    if (input.studentId && !session.participantIds.includes(input.studentId)) {
      throw new AppError('Selected student is not in this GD session', 400, 'INVALID_PARTICIPANT');
    }

    const updated = await prisma.gDSession.update({
      where: { id: sessionId },
      data: {
        privateNotes: [
          ...session.privateNotes,
          {
            id: crypto.randomUUID(),
            authorId,
            studentId: input.studentId || undefined,
            content: input.content.trim(),
            updatedAt: new Date(),
          },
        ],
      },
    });

    return mapSessionDTO(updated, true);
  },

  async deletePrivateNote(
    sessionId: string,
    noteId: string,
    actorId: string,
    actorRole: UserRole
  ): Promise<GDSessionDTO> {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    }
    const session = await prisma.gDSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');

    const note = session.privateNotes.find((n) => n.id === noteId);
    if (!note) throw new AppError('Private note not found', 404, 'NOTE_NOT_FOUND');

    if (actorRole !== UserRole.SUPER_ADMIN && note.authorId !== actorId) {
      throw new AppError('You can only delete your own private notes', 403, 'FORBIDDEN');
    }

    const updated = await prisma.gDSession.update({
      where: { id: sessionId },
      data: {
        privateNotes: session.privateNotes.filter((n) => n.id !== noteId),
      },
    });

    return mapSessionDTO(updated, true);
  },

  async submitPeerFeedback(
    sessionId: string,
    fromStudentId: string,
    input: { toStudentId: string; clarity: number; teamwork: number; listening: number }
  ) {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    }
    const session = await prisma.gDSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('GD session not found', 404, 'GD_NOT_FOUND');
    if (!session.peerFeedbackEnabled) {
      throw new AppError('Peer feedback is disabled for this session', 403, 'PEER_FEEDBACK_DISABLED');
    }
    if (fromStudentId === input.toStudentId) {
      throw new AppError('You cannot rate yourself', 400, 'SELF_RATING_FORBIDDEN');
    }
    if (
      !session.participantIds.includes(fromStudentId) ||
      !session.participantIds.includes(input.toStudentId)
    ) {
      throw new AppError('Both students must be participants in this GD', 400, 'INVALID_PARTICIPANT');
    }

    const totalScore = round2((input.clarity + input.teamwork + input.listening) / 3);
    const existingIdx = session.peerEvaluations.findIndex(
      (p) => p.fromStudentId === fromStudentId && p.toStudentId === input.toStudentId
    );
    const record = {
      fromStudentId,
      toStudentId: input.toStudentId,
      clarity: input.clarity,
      teamwork: input.teamwork,
      listening: input.listening,
      totalScore,
      submittedAt: new Date(),
    };

    const nextPeer = [...session.peerEvaluations];
    if (existingIdx >= 0) {
      nextPeer[existingIdx] = record;
    } else {
      nextPeer.push(record);
    }

    await prisma.gDSession.update({
      where: { id: sessionId },
      data: { peerEvaluations: nextPeer },
    });
    return { submitted: true, toStudentId: input.toStudentId, totalScore };
  },
};
