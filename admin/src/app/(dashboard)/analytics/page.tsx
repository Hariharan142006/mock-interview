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
import { Activity, Users } from 'lucide-react';
import { AdminAnalyticsDTO } from '@mock/types';
import { Badge, Card, DashboardSkeleton, DataTable, MetricTile, useToast } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { adminAnalyticsService } from '@/services/analytics.service';

export default function AdminAnalyticsPage() {
  const { pushToast } = useToast();
  const [data, setData] = useState<AdminAnalyticsDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminAnalyticsService
      .getOverview()
      .then(setData)
      .catch((err) =>
        pushToast(err instanceof Error ? err.message : 'Failed to load analytics', 'error')
      )
      .finally(() => setLoading(false));
  }, [pushToast]);

  return (
    <AdminSidebarLayout
      title="Platform Analytics"
      subtitle="Usage metrics, department comparisons, round averages, and question difficulty accuracy"
    >
      {loading ? (
        <DashboardSkeleton accent="teal" metricCount={2} hasChart hasTable />
      ) : (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <MetricTile
            label="Active Platform Users"
            value={data?.totalUsers ?? 0}
            tone="brand"
            icon={<Users className="h-4 w-4" />}
          />
          <MetricTile
            label="Evaluated Attempts"
            value={data?.totalAttempts ?? 0}
            tone="teal"
            icon={<Activity className="h-4 w-4" />}
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <h2 className="mb-4 text-sm font-bold tracking-tight">Round-Wise Averages (%)</h2>
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.roundAverages ?? []}>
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
                  <Bar dataKey="avgPct" fill="#0d9488" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <h2 className="mb-4 text-sm font-bold tracking-tight">Department Comparisons (%)</h2>
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.departmentComparisons ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#71717a" strokeOpacity={0.2} />
                  <XAxis dataKey="department" tick={{ fill: '#71717a', fontSize: 12 }} />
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
        </div>

        <DataTable
          data={data?.questionDifficultyAccuracy ?? []}
          rowKey={(q) => q.questionId}
          emptyMessage="No question-level accuracy data available yet."
          columns={[
            { key: 'title', header: 'Question', render: (q) => q.title },
            { key: 'round', header: 'Round', render: (q) => `R${q.roundType}` },
            { key: 'diff', header: 'Difficulty', render: (q) => <Badge>{q.difficulty}</Badge> },
            { key: 'attempts', header: 'Attempts', render: (q) => q.attempts },
            {
              key: 'acc',
              header: 'Accuracy %',
              render: (q) => (
                <Badge tone={q.accuracyPct < 40 ? 'danger' : 'success'}>{q.accuracyPct}%</Badge>
              ),
            },
          ]}
        />
      </div>
      )}
    </AdminSidebarLayout>
  );
}
