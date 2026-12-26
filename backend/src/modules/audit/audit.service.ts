import { Prisma } from '@prisma/client';
import { UserRole } from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';

export interface RecordAuditInput {
  actorId?: string;
  actorRole?: UserRole;
  action: string;
  resourceType: string;
  resourceId?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
}

export const auditService = {
  async record(input: RecordAuditInput): Promise<void> {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId && isValidObjectId(input.actorId) ? input.actorId : undefined,
        actorRole: input.actorRole,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        before: input.before ? (input.before as Prisma.InputJsonValue) : undefined,
        after: input.after ? (input.after as Prisma.InputJsonValue) : undefined,
        ip: input.ip,
        userAgent: input.userAgent,
      },
    });
  },

  async list(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.AuditLogWhereInput = {};
    if (typeof query.resourceType === 'string' && query.resourceType) {
      where.resourceType = query.resourceType;
    }
    if (typeof query.action === 'string' && query.action) {
      where.action = query.action;
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    const actorIds = Array.from(
      new Set(logs.map((l) => l.actorId).filter((id): id is string => Boolean(id)))
    );
    const actors =
      actorIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: { id: true, name: true, email: true, role: true },
          })
        : [];
    const actorMap = new Map(actors.map((a) => [a.id, a]));

    const items = logs.map((log) => {
      const actor = log.actorId ? actorMap.get(log.actorId) : undefined;
      return {
        _id: log.id,
        actorId: actor
          ? {
              _id: actor.id,
              name: actor.name,
              email: actor.email,
              role: actor.role,
            }
          : undefined,
        actorRole: log.actorRole ?? undefined,
        action: log.action,
        resourceType: log.resourceType,
        resourceId: log.resourceId ?? undefined,
        before: (log.before as Record<string, unknown> | null) ?? undefined,
        after: (log.after as Record<string, unknown> | null) ?? undefined,
        ip: log.ip ?? undefined,
        createdAt: log.createdAt.toISOString(),
      };
    });

    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  },
};
