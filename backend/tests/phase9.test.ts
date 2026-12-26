import fs from 'fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cn,
  computeCodeSimHash,
  computeSimHashSimilarityPct,
  formatDuration,
  parseSkillsInput,
} from '@mock/utils';
import { QuestionSubType, RoundType, UserRole } from '@mock/types';
import { prisma } from '../src/config/prisma';
import { runSeed } from '../src/seeds/seed';
import { storageService } from '../src/services/storage.service';
import { startTestDb, TestDbContext } from './test-db';

describe('Phase 9: Idempotent Seed Data & Shared Utility Unit Tests', () => {
  let dbCtx: TestDbContext;
  let seededWaveKey: string | undefined;

  beforeAll(async () => {
    dbCtx = await startTestDb();
  });

  afterAll(async () => {
    if (seededWaveKey) {
      await fs.unlink(storageService.resolveKey(seededWaveKey)).catch(() => undefined);
    }
    await dbCtx.stop();
  });

  it('seeds all roles, batches, and 6-round questions idempotently', async () => {
    const first = await runSeed();
    expect(first.orgCode).toBe('AIT');
    expect(first.batchesCount).toBe(3);
    expect(first.studentsCount).toBe(30);
    expect(first.questionsCount).toBe(14);

    // Run seed a second time — must be 100% idempotent
    await runSeed();

    const [orgs, depts, batches, admins, faculty, students, questions, evalTasks, gdSessions] =
      await Promise.all([
        prisma.organization.count(),
        prisma.department.count(),
        prisma.batch.count(),
        prisma.user.count({ where: { role: UserRole.SUPER_ADMIN } }),
        prisma.user.count({ where: { role: UserRole.FACULTY } }),
        prisma.user.count({ where: { role: UserRole.STUDENT } }),
        prisma.question.count(),
        prisma.evaluationTask.count(),
        prisma.gDSession.count(),
      ]);

    expect(orgs).toBe(1);
    expect(depts).toBe(2);
    expect(batches).toBe(3);
    expect(admins).toBe(1);
    expect(faculty).toBe(4);
    expect(students).toBe(30);
    expect(questions).toBe(14);
    expect(evalTasks).toBe(1);
    expect(gdSessions).toBe(1);

    // Ensure every round (1..6) has at least one question seeded
    for (const r of [1, 2, 3, 4, 5, 6] as RoundType[]) {
      const count = await prisma.question.count({ where: { roundType: r } });
      expect(count).toBeGreaterThan(0);
    }

    // F09: Seeded Listening question has a real playable WAV media asset on disk
    const listeningQ = await prisma.question.findFirst({
      where: { subType: QuestionSubType.LISTENING, isLatest: true },
    });
    expect(listeningQ?.audioAssetId).toBeTruthy();
    const asset = await prisma.mediaAsset.findUnique({ where: { id: listeningQ!.audioAssetId! } });
    expect(asset?.mimeType).toBe('audio/wav');
    seededWaveKey = asset?.storageKey;
    const wavBytes = await fs.readFile(storageService.resolveKey(asset!.storageKey));
    expect(wavBytes.toString('ascii', 0, 4)).toBe('RIFF');
  });

  it('computes SimHash similarity, skill parsing, and time formatting accurately', () => {
    const h1 = computeCodeSimHash('def solve(a, b):\n    # add\n    return a + b');
    const h2 = computeCodeSimHash('def solve(a, b): return a + b');
    expect(computeSimHashSimilarityPct(h1, h2)).toBe(100);

    const h3 = computeCodeSimHash(
      'class Graph { constructor() { this.adj = new Map(); } bfs(start) { return []; } }'
    );
    expect(computeSimHashSimilarityPct(h1, h3)).toBeLessThan(85);

    expect(parseSkillsInput('DSA, python, dsa, React ,  ')).toEqual(['DSA', 'python', 'React']);
    expect(formatDuration(125)).toBe('02:05');
    expect(formatDuration(3665)).toBe('01:01:05');

    // Tailwind class conflict resolution via cn()
    expect(cn('w-full max-w-lg rounded-2xl p-5', 'max-w-6xl p-3')).toBe(
      'w-full rounded-2xl max-w-6xl p-3'
    );
    expect(cn('bg-white text-sm text-zinc-900 dark:bg-zinc-900', 'bg-slate-50 text-zinc-500')).toBe(
      'text-sm dark:bg-zinc-900 bg-slate-50 text-zinc-500'
    );
    expect(cn('border border-zinc-200', 'border-teal-500')).toBe('border border-teal-500');
  });
});
