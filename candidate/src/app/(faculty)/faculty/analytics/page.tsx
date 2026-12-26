'use client';

import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Download, UserMinus, Users } from 'lucide-react';
import { BatchDTO, FacultyBatchAnalyticsDTO } from '@mock/types';
import { Badge, Button, Card, DashboardSkeleton, DataTable, MetricTile, Select, useToast } from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { analyticsService } from '@/services/analytics.service';
import { facultyBatchService } from '@/services/faculty.service';

export default function FacultyAnalyticsPage() {
  const { pushToast } = useToast();
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [batchId, setBatchId] = useState('');
  const [analytics, setAnalytics] = useState<FacultyBatchAnalyticsDTO | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    facultyBatchService
      .listBatches()
      .then((b) => {
        setBatches(b);
        if (b[0]) setBatchId(b[0].id);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!batchId) return;
    setLoading(true);
    analyticsService
      .getFacultyBatchAnalytics(batchId)
      .then(setAnalytics)
      .catch((err) =>
        pushToast(err instanceof Error ? err.message : 'Failed to load batch analytics', 'error')
      )
      .finally(() => setLoading(false));
  }, [batchId, pushToast]);

  return (
    <PortalShellLayout
      title="Batch Analytics & Reports"
      subtitle="Round averages, weak topics, top performers, non-attempters & PDF/Excel exports"
    >
      <div className="space-y-6">
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <Select
            value={batchId}
            onChange={(e) => setBatchId(e.target.value)}
            className="w-64"
          >
            <option value="">Select batch</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.academicYear})
              </option>
            ))}
          </Select>

          {batchId && (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => analyticsService.downloadFacultyBatchExcel(batchId)}
              >
                <Download className="h-4 w-4" />
                Export Excel
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => analyticsService.downloadFacultyBatchPdf(batchId)}
              >
                <Download className="h-4 w-4" />
                Export PDF
              </Button>
            </div>
          )}
        </Card>

        {loading ? (
          <DashboardSkeleton accent="brand" metricCount={3} hasChart hasTable />
        ) : analytics && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <MetricTile
                label="Total Students"
                value={analytics.totalStudents}
                tone="brand"
                icon={<Users className="h-4 w-4" />}
              />
              <MetricTile
                label="Active Attempters"
                value={analytics.attemptedStudents}
                tone="teal"
                icon={<CheckCircle2 className="h-4 w-4" />}
              />
              <MetricTile
                label="Non-Attempters"
                value={analytics.nonAttempters.length}
                tone="rose"
                icon={<UserMinus className="h-4 w-4" />}
              />
            </div>

            <Card>
              <h2 className="mb-4 text-sm font-bold tracking-tight">
                Round-Wise Batch Average (%)
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.roundAverages}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#71717a" strokeOpacity={0.2} />
                    <XAxis
                      dataKey="roundType"
                      tickFormatter={(v) => `R${v}`}
                      tick={{ fill: '#71717a', fontSize: 12 }}
                    />
                    <YAxis domain={[0, 100]} tick={{ fill: '#71717a', fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#18181b',
                        borderColor: '#27272a',
                        borderRadius: '0.75rem',
                        color: '#fafafa',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="avgPct" fill="#2563eb" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-3">
                <h2 className="text-sm font-bold tracking-tight">Top Performers</h2>
                {analytics.topPerformers.length === 0 ? (
                  <p className="text-xs text-zinc-500">No evaluated attempts yet.</p>
                ) : (
                  analytics.topPerformers.map((tp) => (
                    <div
                      key={tp.studentId}
                      className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 text-sm dark:border-zinc-800 dark:bg-zinc-950/60"
                    >
                      <span className="font-semibold">{tp.name}</span>
                      <Badge tone="success">{tp.avgScorePct}%</Badge>
                    </div>
                  ))
                )}
              </Card>

              <Card className="space-y-3">
                <h2 className="text-sm font-bold tracking-tight">Weak Topics</h2>
                {analytics.weakTopics.length === 0 ? (
                  <p className="text-xs text-zinc-500">No topic data yet.</p>
                ) : (
                  analytics.weakTopics.map((wt) => (
                    <div
                      key={wt.topic}
                      className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 text-sm dark:border-zinc-800 dark:bg-zinc-950/60"
                    >
                      <span>{wt.topic}</span>
                      <Badge tone={wt.accuracyPct < 50 ? 'danger' : 'warning'}>
                        {wt.accuracyPct}% ({wt.attempts})
                      </Badge>
                    </div>
                  ))
                )}
              </Card>
            </div>

            <DataTable
              data={analytics.nonAttempters}
              rowKey={(na) => na.id}
              emptyMessage="All students in this batch have attempted at least one round."
              columns={[
                { key: 'name', header: 'Non-Attempter', render: (na) => na.name },
                { key: 'email', header: 'Email', render: (na) => na.email },
                { key: 'roll', header: 'Roll Number', render: (na) => na.rollNumber ?? '—' },
              ]}
            />
          </>
        )}
      </div>
    </PortalShellLayout>
  );
}
