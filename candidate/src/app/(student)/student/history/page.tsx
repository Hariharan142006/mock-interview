'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, History, TrendingUp } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ROUND_LABELS } from '@mock/types';
import { Badge, Button, Card, DataTable, MetricTile, MetricTileSkeleton, Skeleton, useToast } from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { AttemptHistoryItem, attemptService } from '@/services/attempt.service';

export default function StudentHistoryPage() {
  const { pushToast } = useToast();
  const [history, setHistory] = useState<AttemptHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    attemptService
      .listHistory()
      .then(setHistory)
      .catch((err) => pushToast(err instanceof Error ? err.message : 'Failed to load history', 'error'))
      .finally(() => setLoading(false));
  }, [pushToast]);

  const chartData = [...history]
    .reverse()
    .map((h, i) => ({
      attempt: `#${i + 1} (R${h.roundType})`,
      scorePct:
        h.maxPossibleScore > 0 ? Math.round((h.finalScore / h.maxPossibleScore) * 100) : 0,
    }));

  const evaluatedCount = history.filter((h) => h.status === 'EVALUATED').length;
  const avgPct =
    chartData.length > 0
      ? Math.round(chartData.reduce((sum, d) => sum + d.scorePct, 0) / chartData.length)
      : 0;

  return (
    <PortalShellLayout
      title="Attempt History & Score Trends"
      subtitle="Review past round submissions and performance progression"
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {loading ? (
            <>
              <MetricTileSkeleton />
              <MetricTileSkeleton />
              <MetricTileSkeleton />
            </>
          ) : (
            <>
              <MetricTile
                label="Total Attempts"
                value={history.length}
                icon={<History className="h-4 w-4" />}
              />
              <MetricTile
                label="Evaluated Rounds"
                value={evaluatedCount}
                tone="teal"
                icon={<CheckCircle2 className="h-4 w-4" />}
              />
              <MetricTile
                label="Mean Score Rate"
                value={`${avgPct}%`}
                tone="brand"
                icon={<TrendingUp className="h-4 w-4" />}
              />
            </>
          )}
        </div>

        {loading && (
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div className="space-y-2">
                <Skeleton className="h-4 w-40 rounded-md" />
                <Skeleton variant="text" className="h-3 w-56" />
              </div>
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <Skeleton className="h-64 w-full rounded-xl" />
          </Card>
        )}

        {!loading && chartData.length > 0 && (
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold tracking-tight">Score Progression (%)</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Chronological accuracy trend across submitted rounds
                </p>
              </div>
              <Badge tone="info">{chartData.length} Data Points</Badge>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#71717a" strokeOpacity={0.2} />
                  <XAxis dataKey="attempt" tick={{ fill: '#71717a', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#71717a', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      borderColor: '#27272a',
                      borderRadius: '0.75rem',
                      color: '#fafafa',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="scorePct"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#2563eb' }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        <DataTable
          data={history}
          loading={loading}
          rowKey={(h) => h.id}
          emptyMessage="You have not attempted any rounds yet."
          columns={[
            {
              key: 'round',
              header: 'Round',
              render: (h) => (
                <span className="font-semibold text-zinc-950 dark:text-white">
                  R{h.roundType}: {ROUND_LABELS[h.roundType]}
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (h) => (
                <Badge tone={h.status === 'EVALUATED' ? 'success' : 'warning'}>
                  {h.status}
                </Badge>
              ),
            },
            {
              key: 'score',
              header: 'Score',
              render: (h) => (
                <span className="font-mono font-semibold tabular-nums">
                  {h.finalScore} / {h.maxPossibleScore}
                </span>
              ),
            },
            {
              key: 'acc',
              header: 'Accuracy',
              render: (h) =>
                h.metrics?.accuracyPct !== undefined ? (
                  <span className="font-mono tabular-nums">{h.metrics.accuracyPct}%</span>
                ) : (
                  '—'
                ),
            },
            {
              key: 'date',
              header: 'Date',
              render: (h) => (
                <span className="text-xs text-zinc-500">
                  {new Date(h.startedAt).toLocaleString()}
                </span>
              ),
            },
            {
              key: 'action',
              header: 'Action',
              render: (h) =>
                h.status === 'IN_PROGRESS' ? (
                  <Link href={`/student/exam/round${h.roundType}/${h.id}`}>
                    <Button size="sm">Resume</Button>
                  </Link>
                ) : (
                  <Link href={`/student/results/${h.id}`}>
                    <Button size="sm" variant="outline">
                      View Result
                    </Button>
                  </Link>
                ),
            },
          ]}
        />
      </div>
    </PortalShellLayout>
  );
}
