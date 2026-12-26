'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Building2,
  Cpu,
  ScrollText,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AIUsageSummaryDTO, AdminAnalyticsDTO, OrganizationDTO } from '@mock/types';
import { Badge, Button, Card, CardSkeleton, MetricTile, MetricTileSkeleton, Skeleton } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { adminAnalyticsService } from '@/services/analytics.service';
import { configsService } from '@/services/configs.service';
import { orgsService } from '@/services/orgs.service';
import { questionsService } from '@/services/questions.service';

export default function AdminOverviewPage() {
  const [analytics, setAnalytics] = useState<AdminAnalyticsDTO | null>(null);
  const [orgs, setOrgs] = useState<OrganizationDTO[]>([]);
  const [questionTotal, setQuestionTotal] = useState<number>(0);
  const [aiUsage, setAiUsage] = useState<AIUsageSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([
      adminAnalyticsService.getOverview(),
      orgsService.listOrganizations(),
      questionsService.list({ page: 1 }),
      configsService.getRound5Usage(),
    ])
      .then(([aRes, oRes, qRes, uRes]) => {
        if (aRes.status === 'fulfilled') setAnalytics(aRes.value);
        if (oRes.status === 'fulfilled') setOrgs(oRes.value);
        if (qRes.status === 'fulfilled') {
          setQuestionTotal(qRes.value.meta?.total ?? qRes.value.data.length);
        }
        if (uRes.status === 'fulfilled') setAiUsage(uRes.value);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminSidebarLayout
      title="Command Center"
      subtitle="Organization governance, question bank telemetry, round rules & AI usage"
    >
      <div className="space-y-6">
        {/* Obsidian Command Hero */}
        <div className="bg-architect-grid relative overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-xl sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-teal-500/20 blur-3xl"
          />
          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-0.5 text-[11px] font-semibold text-teal-400">
                <Sparkles className="h-3 w-3" />
                <span>Platform Governance Live</span>
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Super Admin Command Center
              </h2>
              <p className="max-w-xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
                Full 6-round engine active across {orgs.length} organization(s),{' '}
                {analytics?.totalUsers ?? 0} users, and {questionTotal} versioned question items.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link href="/users">
                <Button variant="secondary" size="lg">
                  <Users className="h-4 w-4" />
                  Manage Users
                </Button>
              </Link>
              <Link href="/questions">
                <Button
                  size="lg"
                  variant="ghost"
                  className="border border-zinc-700 bg-zinc-900/90 text-white hover:border-zinc-500 hover:bg-zinc-800 hover:text-white"
                >
                  Question Bank
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Live Telemetry KPIs */}
        {loading ? (
          <div className="space-y-6" role="status" aria-label="Loading platform telemetry">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricTileSkeleton />
              <MetricTileSkeleton />
              <MetricTileSkeleton />
              <MetricTileSkeleton />
            </div>
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 lg:col-span-7 dark:border-zinc-800/80 dark:bg-zinc-900/75">
                <div className="mb-4 flex items-center justify-between">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-48 rounded-md" />
                    <Skeleton variant="text" className="h-3 w-64" />
                  </div>
                  <Skeleton className="h-4 w-24 rounded-md" />
                </div>
                <Skeleton className="h-64 w-full rounded-xl" />
              </div>
              <div className="lg:col-span-5">
                <CardSkeleton lines={6} />
              </div>
            </div>
          </div>
        ) : (
        <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile
            label="Organizations"
            value={orgs.length}
            hint="Colleges & institutes configured"
            tone="teal"
            icon={<Building2 className="h-4 w-4" />}
          />
          <MetricTile
            label="Active Users"
            value={analytics?.totalUsers ?? 0}
            hint={`${analytics?.totalAttempts ?? 0} evaluated attempts`}
            tone="brand"
            icon={<Users className="h-4 w-4" />}
          />
          <MetricTile
            label="Question Bank"
            value={questionTotal}
            hint="Versioned across 6 rounds"
            icon={<BookOpen className="h-4 w-4" />}
          />
          <MetricTile
            label="Round 5 AI Cost"
            value={`$${(aiUsage?.totalCostUsd ?? 0).toFixed(4)}`}
            hint={`${aiUsage?.totalRequests ?? 0} prompts scoped to R5`}
            tone="amber"
            icon={<Cpu className="h-4 w-4" />}
          />
        </div>

        {/* Charts + Org Snapshot */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold tracking-tight">Round-Wise Platform Average (%)</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Live accuracy across all evaluated mock attempts
                </p>
              </div>
              <Link
                href="/analytics"
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:underline dark:text-teal-400"
              >
                Deep Analytics
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.roundAverages ?? []}>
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

          <Card className="space-y-4 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold tracking-tight">Department Benchmarks</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Cross-department average readiness
                </p>
              </div>
              <Badge tone="success">Live</Badge>
            </div>

            {analytics && analytics.departmentComparisons.length > 0 ? (
              <div className="space-y-2.5">
                {analytics.departmentComparisons.slice(0, 5).map((dept) => (
                  <div
                    key={dept.department}
                    className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
                  >
                    <div>
                      <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                        {dept.department}
                      </p>
                      <p className="text-xs text-zinc-500">{dept.attempts} attempts</p>
                    </div>
                    <Badge tone="info">{dept.avgPct}%</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500 dark:border-zinc-800">
                Department benchmarks populate as students complete attempts.
              </p>
            )}
          </Card>
        </div>
        </>
        )}

        {/* Governance Module Launchpad */}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              title: 'Organizations & Batches',
              desc: 'Manage colleges, departments, cohorts & double-evaluation toggles',
              href: '/organizations',
              icon: <Building2 className="h-4 w-4 text-teal-500" />,
            },
            {
              title: 'Round & Weightage Config',
              desc: 'Set timers, pass marks, full-mock weightages & ordering',
              href: '/rounds',
              icon: <Sliders className="h-4 w-4 text-blue-500" />,
            },
            {
              title: 'Round 5 AI Settings',
              desc: 'Encrypted LLM provider keys, prompts & token cost caps',
              href: '/ai-settings',
              icon: <Cpu className="h-4 w-4 text-amber-500" />,
            },
            {
              title: 'Proctoring Rules',
              desc: 'Fullscreen enforcement, clipboard lock & webcam thresholds',
              href: '/proctoring',
              icon: <ShieldCheck className="h-4 w-4 text-rose-500" />,
            },
            {
              title: 'Evaluators & Rubrics',
              desc: 'Assign batch faculty & build R1/R2 manual scoring criteria',
              href: '/rubrics',
              icon: <Activity className="h-4 w-4 text-emerald-500" />,
            },
            {
              title: 'Audit Trail',
              desc: 'Immutable log of admin mutations, overrides & imports',
              href: '/audit-logs',
              icon: <ScrollText className="h-4 w-4 text-zinc-500" />,
            },
          ].map((mod) => (
            <Link
              key={mod.href}
              href={mod.href}
              className="group flex items-start justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-2xs transition-all hover:border-teal-400/70 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/75 dark:hover:border-teal-500/50"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {mod.icon}
                  <span className="text-sm font-bold text-zinc-950 dark:text-white">
                    {mod.title}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {mod.desc}
                </p>
              </div>
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-500" />
            </Link>
          ))}
        </div>
      </div>
    </AdminSidebarLayout>
  );
}
