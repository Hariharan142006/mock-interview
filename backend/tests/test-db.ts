import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../src/config/db';
import { prisma } from '../src/config/prisma';

export interface TestDbContext {
  stop: () => Promise<void>;
}

async function ensureUniqueIndexes(): Promise<void> {
  const indexCommands: Array<Record<string, unknown>> = [
    {
      createIndexes: 'users',
      indexes: [{ key: { email: 1 }, name: 'users_email_key', unique: true }],
    },
    {
      createIndexes: 'refreshtokens',
      indexes: [{ key: { tokenHash: 1 }, name: 'refreshtokens_tokenHash_key', unique: true }],
    },
    {
      createIndexes: 'organizations',
      indexes: [{ key: { code: 1 }, name: 'organizations_code_key', unique: true }],
    },
    {
      createIndexes: 'departments',
      indexes: [
        { key: { orgId: 1, code: 1 }, name: 'departments_orgId_code_key', unique: true },
      ],
    },
    {
      createIndexes: 'batches',
      indexes: [
        {
          key: { departmentId: 1, name: 1, academicYear: 1 },
          name: 'batches_departmentId_name_academicYear_key',
          unique: true,
        },
      ],
    },
    {
      createIndexes: 'questions',
      indexes: [
        {
          key: { questionGroupId: 1, version: 1 },
          name: 'questions_questionGroupId_version_key',
          unique: true,
        },
      ],
    },
    {
      createIndexes: 'roundconfigs',
      indexes: [{ key: { roundType: 1 }, name: 'roundconfigs_roundType_key', unique: true }],
    },
    {
      createIndexes: 'mediaassets',
      indexes: [{ key: { storageKey: 1 }, name: 'mediaassets_storageKey_key', unique: true }],
    },
    {
      createIndexes: 'aisessionlogs',
      indexes: [{ key: { attemptId: 1 }, name: 'aisessionlogs_attemptId_key', unique: true }],
    },
    {
      createIndexes: 'gdsessions',
      indexes: [
        { key: { roomName: 1 }, name: 'gdsessions_roomName_key', unique: true },
        { key: { sessionCode: 1 }, name: 'gdsessions_sessionCode_key', unique: true },
      ],
    },
  ];

  for (const cmd of indexCommands) {
    await prisma.$runCommandRaw(cmd as never).catch(() => {});
  }
}

export async function startTestDb(): Promise<TestDbContext> {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  await connectDatabase(replSet.getUri('mock_interview_test'));
  await ensureUniqueIndexes();
  return {
    stop: async () => {
      await disconnectDatabase();
      await replSet.stop();
    },
  };
}

export async function clearTestDb(): Promise<void> {
  await Promise.all([
    prisma.user.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.organization.deleteMany(),
    prisma.department.deleteMany(),
    prisma.batch.deleteMany(),
    prisma.question.deleteMany(),
    prisma.roundConfig.deleteMany(),
    prisma.fullMockConfig.deleteMany(),
    prisma.rubric.deleteMany(),
    prisma.aIConfig.deleteMany(),
    prisma.testAssignment.deleteMany(),
    prisma.mediaAsset.deleteMany(),
    prisma.roundAttempt.deleteMany(),
    prisma.mockSession.deleteMany(),
    prisma.evaluationTask.deleteMany(),
    prisma.aISessionLog.deleteMany(),
    prisma.aIUsageLog.deleteMany(),
    prisma.proctoringEvent.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.gDGlobalSettings.deleteMany(),
    prisma.gDSession.deleteMany(),
    prisma.$runCommandRaw({ delete: 'attempt_locks', deletes: [{ q: {}, limit: 0 }] }).catch(() => undefined),
  ]);
}
