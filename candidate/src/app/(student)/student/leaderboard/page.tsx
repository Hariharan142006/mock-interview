'use client';

import React, { useEffect, useState } from 'react';
import { Award, Medal, Trophy } from 'lucide-react';
import { LeaderboardEntryDTO } from '@mock/types';
import { Badge, Card, CardSkeleton, DataTable, SegmentedControl, useToast } from '@mock/ui';
import { cn } from '@mock/utils';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { analyticsService } from '@/services/analytics.service';

export default function StudentLeaderboardPage() {
  const { pushToast } = useToast();
  const [scope, setScope] = useState<'batch' | 'department' | 'college'>('batch');
  const [entries, setEntries] = useState<LeaderboardEntryDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    analyticsService
      .getLeaderboard(scope)
      .then(setEntries)
      .catch((err) =>
        pushToast(err instanceof Error ? err.message : 'Failed to load leaderboard', 'error')
      )
      .finally(() => setLoading(false));
  }, [scope, pushToast]);

  const podium = entries.slice(0, 3);

  return (
    <PortalShellLayout
      title="Placement Leaderboard"
      subtitle="Compare performance across your batch, department, and college"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Cohort Standings</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ranked by weighted average accuracy and rounds completed
            </p>
          </div>
          <SegmentedControl
            value={scope}
            onChange={setScope}
            options={[
              { value: 'batch', label: 'My Batch' },
              { value: 'department', label: 'Department' },
              { value: 'college', label: 'College Wide' },
            ]}
          />
        </div>

        {/* Top 3 Champions Podium */}
        {loading ? (
          <div className="grid gap-4 md:grid-cols-3">
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
          </div>
        ) : (
          podium.length > 0 && (
          <div className="grid gap-4 md:grid-cols-3">
            {podium.map((entry, idx) => {
              const isFirst = idx === 0;
              return (
                <Card
                  key={entry.studentId}
                  className={cn(
                    'relative overflow-hidden',
                    isFirst && 'border-amber-400/70 bg-gradient-to-b from-amber-50/70 to-white dark:border-amber-500/40 dark:from-amber-950/20 dark:to-zinc-900/90'
                  )}
                >
                  <div className="flex items-start justify-between">
                    <span
                      className={cn(
                        'inline-flex h-9 w-9 items-center justify-center rounded-xl',
                        idx === 0
                          ? 'bg-amber-500/15 text-amber-500'
                          : idx === 1
                            ? 'bg-zinc-500/15 text-zinc-500 dark:text-zinc-300'
                            : 'bg-orange-500/15 text-orange-500'
                      )}
                    >
                      {idx === 0 ? (
                        <Trophy className="h-4 w-4" />
                      ) : idx === 1 ? (
                        <Medal className="h-4 w-4" />
                      ) : (
                        <Award className="h-4 w-4" />
                      )}
                    </span>
                    <Badge tone={isFirst ? 'warning' : 'neutral'}>#{entry.rank}</Badge>
                  </div>

                  <p className="mt-4 truncate text-base font-bold text-zinc-950 dark:text-white">
                    {entry.name}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {entry.rollNumber ?? entry.batchName ?? 'Candidate'}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-zinc-200/70 pt-3 dark:border-zinc-800">
                    <span className="text-xs text-zinc-500">{entry.roundsCompleted} / 6 rounds</span>
                    <span className="font-mono text-lg font-extrabold text-emerald-600 tabular-nums dark:text-emerald-400">
                      {entry.avgScorePct}%
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        )
        )}

        <DataTable
          data={entries}
          loading={loading}
          rowKey={(e) => e.studentId}
          emptyMessage="No leaderboard rankings available yet."
          columns={[
            {
              key: 'rank',
              header: 'Rank',
              render: (e) => (
                <span className="inline-flex items-center gap-1.5 font-mono font-bold tabular-nums">
                  {e.rank <= 3 && <Trophy className="h-4 w-4 text-amber-500" />}#{e.rank}
                </span>
              ),
            },
            {
              key: 'name',
              header: 'Candidate',
              render: (e) => (
                <div>
                  <p className="font-semibold text-zinc-950 dark:text-white">{e.name}</p>
                  <p className="font-mono text-xs text-zinc-500">{e.rollNumber ?? ''}</p>
                </div>
              ),
            },
            { key: 'batch', header: 'Batch', render: (e) => e.batchName ?? '—' },
            {
              key: 'rounds',
              header: 'Rounds',
              render: (e) => <Badge tone="info">{e.roundsCompleted} / 6</Badge>,
            },
            {
              key: 'score',
              header: 'Avg Score',
              render: (e) => <Badge tone="success">{e.avgScorePct}%</Badge>,
            },
          ]}
        />
      </div>
    </PortalShellLayout>
  );
}
