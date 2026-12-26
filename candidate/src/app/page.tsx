'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  BrainCircuit,
  Bug,
  CheckCircle2,
  Code2,
  FileCheck2,
  GraduationCap,
  Headphones,
  Lock,
  Sparkles,
  Terminal,
  Timer,
  Video,
} from 'lucide-react';
import { Badge, Button, SegmentedControl, ThemeToggle } from '@mock/ui';
import { UserRole } from '@mock/types';
import { cn } from '@mock/utils';
import { useAuth } from '@/hooks/useAuth';

type StudioTab = 'pipeline' | 'sandbox' | 'rubric';
type PersonaTab = 'student' | 'faculty' | 'admin';

const ROUNDS = [
  {
    id: 1,
    code: 'R1',
    span: 'lg:col-span-6',
    title: 'Communication (LSRW)',
    subtitle: 'Listening, Speaking, Reading & Writing',
    mode: 'Auto + Faculty Double-Eval',
    tone: 'info' as const,
    icon: <Headphones className="h-5 w-5" />,
    highlights: [
      'Configurable max audio plays for Listening',
      'Browser microphone capture for Speaking prompts',
      'Dual-faculty rubric scoring without AI bias',
    ],
    footer: 'Instant L/R • Queued S/W',
  },
  {
    id: 2,
    code: 'R2',
    span: 'lg:col-span-6',
    title: 'Live Group Discussion',
    subtitle: '4–8 Student LiveKit Rooms',
    mode: 'Silent Faculty Observer',
    tone: 'success' as const,
    icon: <Video className="h-5 w-5" />,
    highlights: [
      'Synchronized prep phase + discussion countdown',
      'Non-AI speaking-time telemetry & join/leave audit',
      'Live rubric grading + optional anonymous peer rating',
    ],
    footer: 'LiveKit Room • Peer Toggle',
  },
  {
    id: 3,
    code: 'R3',
    span: 'lg:col-span-7',
    title: 'Technical Module (MCQ + Coding)',
    subtitle: 'CS Fundamentals + Docker Multi-Lang Runner',
    mode: 'Isolated Docker Sandbox',
    tone: 'info' as const,
    icon: <Code2 className="h-5 w-5" />,
    highlights: [
      'Randomized DSA, DBMS, OS, CN & OOP MCQ section',
      'Monaco workspace supporting Java, Python & .NET (C#)',
      'Sample + hidden test execution, partial scoring & SimHash',
    ],
    footer: '3 Languages • Custom Limits',
  },
  {
    id: 4,
    code: 'R4',
    span: 'lg:col-span-5',
    title: 'Debugging Arena',
    subtitle: 'Diagnose & patch broken codebases',
    mode: 'Diff + Hint Penalty',
    tone: 'warning' as const,
    icon: <Bug className="h-5 w-5" />,
    highlights: [
      'Off-by-one, runtime & logic bug scenarios',
      'Transparent progressive hints & diff scorecard',
    ],
    footer: 'Monaco Diff Replay',
  },
  {
    id: 5,
    code: 'R5',
    span: 'lg:col-span-7',
    title: 'AI-Assisted Engineering',
    subtitle: 'Built-in AI pair programmer with prompt audit',
    mode: 'Prompt & Edit Telemetry',
    tone: 'info' as const,
    icon: <Bot className="h-5 w-5" />,
    highlights: [
      'Side-by-side LLM assistant exclusively scoped to Round 5',
      'Logs every prompt, reply, accept/edit delta & test run',
      'Detects blind copy-paste vs iterative verification',
    ],
    footer: 'Timeline Replay • Collaboration Score',
  },
  {
    id: 6,
    code: 'R6',
    span: 'lg:col-span-5',
    title: 'Aptitude & Reasoning',
    subtitle: 'Quant, Logical, Verbal & DI',
    mode: 'Sectional Timers',
    tone: 'neutral' as const,
    icon: <BrainCircuit className="h-5 w-5" />,
    highlights: [
      'Question palette with Mark-for-Review & negative marking',
      'Section-wise accuracy, pace & batch percentile',
    ],
    footer: 'Percentile Ranked',
  },
];

const PERSONA_DATA: Record<
  PersonaTab,
  {
    title: string;
    badge: string;
    description: string;
    bullets: string[];
    ctaLabel: string;
    href: string;
    external?: boolean;
  }
> = {
  student: {
    title: 'Student Practice & Placement Studio',
    badge: 'Candidate Portal · :3000',
    description:
      'Practice individual skill rounds or enter a full sequential mock interview drive with pre-test hardware validation and instant readiness feedback.',
    bullets: [
      'Weighted Readiness Score & 6-axis Skill Radar Chart',
      'Full-screen exam mode with live autosave & server timer',
      'Batch, department & college leaderboards + PDF scorecards',
    ],
    ctaLabel: 'Create Student Account',
    href: '/register',
  },
  faculty: {
    title: 'Faculty Evaluation & Batch Operations',
    badge: 'Faculty Portal · :3000',
    description:
      'Orchestrate placement prep drives per batch, review R1 Speaking/Writing rubrics, observe live GD sessions, and audit student submissions.',
    bullets: [
      'Double-evaluation R1 review queue with rubric sliders',
      'Silent LiveKit GD observation & real-time scoring',
      'Score override audit trail + Excel/PDF batch exports',
    ],
    ctaLabel: 'Faculty Sign In',
    href: '/login',
  },
  admin: {
    title: 'Super Admin Governance Console',
    badge: 'Admin Console · :3001',
    description:
      'Dedicated administrative console for colleges, departments, batches, versioned question banks, rubrics, encrypted Round 5 AI keys, and proctoring.',
    bullets: [
      'Multi-org hierarchy & CSV bulk student/faculty import',
      'Question versioning & custom 6-round weightage engine',
      'Encrypted R5 LLM provider config + token/cost dashboard',
    ],
    ctaLabel: 'Open Admin Console',
    href: 'ADMIN_URL',
    external: true,
  },
};

export default function LandingPage() {
  const { user, loading } = useAuth();
  const [studioTab, setStudioTab] = useState<StudioTab>('pipeline');
  const [activeRoundId, setActiveRoundId] = useState<number>(5);
  const [persona, setPersona] = useState<PersonaTab>('student');

  const dashboardHref =
    user?.role === UserRole.FACULTY ? '/faculty/dashboard' : '/student/dashboard';
  const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3001';
  const selectedRound = ROUNDS.find((r) => r.id === activeRoundId) ?? ROUNDS[0];
  const selectedPersona = PERSONA_DATA[persona];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#fafafa] text-zinc-950 dark:bg-[#09090b] dark:text-zinc-50">
      {/* Subtle Architectural Grid + Top Spotlight */}
      <div
        aria-hidden="true"
        className="bg-architect-grid pointer-events-none fixed inset-0 -z-20 opacity-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[600px] bg-[radial-gradient(ellipse_70%_50%_at_50%_-5%,rgba(37,99,235,0.14),transparent)] dark:bg-[radial-gradient(ellipse_70%_50%_at_50%_-5%,rgba(59,130,246,0.22),transparent)]"
      />

      {/* Sticky Glass Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/80 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-950/80">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-950 text-white shadow-sm dark:bg-blue-600">
              <GraduationCap className="h-4 w-4" />
            </span>
            <span className="text-base">PlacePrep</span>
            <span className="hidden rounded-full border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 sm:inline-block">
              v2.0
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 md:flex">
            <a href="#rounds" className="transition-colors hover:text-zinc-950 dark:hover:text-white">
              6 Rounds
            </a>
            <a href="#portals" className="transition-colors hover:text-zinc-950 dark:hover:text-white">
              Workspaces
            </a>
            <a href="#integrity" className="transition-colors hover:text-zinc-950 dark:hover:text-white">
              Integrity
            </a>
            <a
              href={adminUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-teal-600 transition-colors hover:text-teal-500 dark:text-teal-400"
            >
              Admin Console
              <ArrowRight className="h-3 w-3" />
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {!loading && user ? (
              <Link href={dashboardHref}>
                <Button size="sm">
                  Open Dashboard
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost" size="sm">
                    Sign In
                  </Button>
                </Link>
                <Link href="/register">
                  <Button size="sm">Start Free</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero + Live Interactive Simulator */}
      <section className="mx-auto max-w-7xl px-4 pb-20 pt-14 sm:px-6 lg:px-8 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-7 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>Dual-Portal Placement OS · 300+ Concurrent Scale</span>
            </div>

            <h1 className="text-4xl font-extrabold tracking-tighter text-zinc-950 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.05] dark:text-white">
              Simulate the Complete{' '}
              <span className="bg-gradient-to-r from-blue-600 via-cyan-500 to-teal-500 bg-clip-text text-transparent dark:from-blue-400 dark:via-cyan-400 dark:to-teal-400">
                6-Round Placement Drive.
              </span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-lg">
              One cohesive platform uniting LSRW Communication, LiveKit Group Discussions,
              Docker-sandboxed Coding, Debugging, Prompt-Audited AI Engineering, and Aptitude.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              {!loading && user ? (
                <Link href={dashboardHref}>
                  <Button size="lg">
                    Continue to Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              ) : (
                <>
                  <Link href="/register">
                    <Button size="lg">
                      Start Practicing Now
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link href="/login">
                    <Button variant="outline" size="lg">
                      Faculty / Student Sign In
                    </Button>
                  </Link>
                </>
              )}
            </div>

            <div className="grid grid-cols-3 gap-5 border-t border-zinc-200/80 pt-6 dark:border-zinc-800/80">
              <div>
                <p className="text-2xl font-bold tracking-tight tabular-nums">6 Rounds</p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">Weighted full drives</p>
              </div>
              <div>
                <p className="text-2xl font-bold tracking-tight tabular-nums">Docker</p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">No Judge0 dependency</p>
              </div>
              <div>
                <p className="text-2xl font-bold tracking-tight tabular-nums">Dual-Eval</p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">Faculty rubric engine</p>
              </div>
            </div>
          </div>

          {/* Interactive Obsidian Simulator Card */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-zinc-200/90 bg-zinc-950 text-zinc-100 shadow-2xl shadow-zinc-950/15 dark:border-zinc-800 dark:shadow-black/60">
              {/* Studio Window Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 bg-zinc-900/70 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                  <span className="ml-2 font-mono text-[11px] text-zinc-400">
                    placeprep-studio.live
                  </span>
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-zinc-950 p-1">
                  {(
                    [
                      ['pipeline', '6-Round Flow'],
                      ['sandbox', 'Code + AI (R5)'],
                      ['rubric', 'Scorecard'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setStudioTab(id)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        studioTab === id
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Studio Body */}
              <div className="p-5 sm:p-6">
                {studioTab === 'pipeline' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-6 gap-1.5">
                      {ROUNDS.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setActiveRoundId(r.id)}
                          className={cn(
                            'rounded-xl border py-2 text-center font-mono text-xs font-bold transition-all',
                            activeRoundId === r.id
                              ? 'border-blue-500 bg-blue-500/15 text-blue-300'
                              : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                          )}
                        >
                          {r.code}
                        </button>
                      ))}
                    </div>

                    <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400">
                            {selectedRound.icon}
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-white">
                              {selectedRound.code} · {selectedRound.title}
                            </h3>
                            <p className="text-xs text-zinc-400">{selectedRound.subtitle}</p>
                          </div>
                        </div>
                        <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-200">
                          {selectedRound.mode}
                        </span>
                      </div>
                      <ul className="mt-4 space-y-2">
                        {selectedRound.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-2 text-xs text-zinc-300">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {studioTab === 'sandbox' && (
                  <div className="space-y-3 font-mono text-xs">
                    <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/80 px-3 py-2">
                      <span className="text-zinc-300">solution.ts · Round 5 AI Studio</span>
                      <span className="text-emerald-400">Docker 4/4 Hidden Cases Passed</span>
                    </div>
                    <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/90 p-3.5 text-[11px] leading-relaxed text-zinc-300">
                      {`export function minWindowSubstr(s: string, t: string) {
  // Student refined AI output to handle duplicate chars
  const need = new Map<string, number>();
  for (const ch of t) need.set(ch, (need.get(ch) ?? 0) + 1);
  return solveSlidingWindow(s, need);
}`}
                    </pre>
                    <div className="rounded-xl border border-blue-900/60 bg-blue-950/30 p-3 text-[11px] text-blue-200">
                      <span className="font-bold text-blue-400">Telemetry Audit:</span> Prompt clarity
                      92% · Edge-case bug caught by student · Outcome 100%
                    </div>
                  </div>
                )}

                {studioTab === 'rubric' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
                        <p className="text-[10px] uppercase text-zinc-400">Readiness</p>
                        <p className="mt-1 text-xl font-bold text-blue-400 tabular-nums">88.4%</p>
                      </div>
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
                        <p className="text-[10px] uppercase text-zinc-400">Percentile</p>
                        <p className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">94th</p>
                      </div>
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
                        <p className="text-[10px] uppercase text-zinc-400">Integrity</p>
                        <p className="mt-1 text-xl font-bold text-white tabular-nums">0 Flags</p>
                      </div>
                    </div>
                    <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">R1 Communication (Double-Eval)</span>
                        <span className="font-semibold text-white">86%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">R3 Technical Coding (Docker)</span>
                        <span className="font-semibold text-white">92%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">R5 AI Collaboration Index</span>
                        <span className="font-semibold text-emerald-400">89%</span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3 text-[11px] text-zinc-400">
                  <span className="font-mono">{selectedRound.footer}</span>
                  <Link
                    href={user ? dashboardHref : '/register'}
                    className="inline-flex items-center gap-1 font-semibold text-blue-400 hover:text-blue-300"
                  >
                    Launch Workspace
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bento 6-Round Architecture */}
      <section
        id="rounds"
        className="border-t border-zinc-200/80 bg-white/70 py-20 dark:border-zinc-800/80 dark:bg-zinc-950/60"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <Badge tone="info">6-Stage Interview Pipeline</Badge>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Built Around Real Placement Drives.
              </h2>
            </div>
            <p className="max-w-md text-sm text-zinc-600 dark:text-zinc-400">
              Every round blends accurate assessment mechanics — auto-grading, human faculty rubrics,
              isolated Docker execution, and AI prompt telemetry.
            </p>
          </div>

          <div className="mt-10 grid gap-4 lg:grid-cols-12">
            {ROUNDS.map((r) => (
              <div
                key={r.id}
                className={cn(
                  'group flex flex-col justify-between rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-2xs transition-all duration-150 hover:border-blue-400/70 hover:shadow-md dark:border-zinc-800/90 dark:bg-zinc-900/70 dark:hover:border-blue-500/50',
                  r.span
                )}
              >
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-100 text-zinc-800 transition-colors group-hover:bg-blue-600 group-hover:text-white dark:bg-zinc-800 dark:text-zinc-200">
                        {r.icon}
                      </span>
                      <span className="font-mono text-xs font-bold text-zinc-600 dark:text-zinc-400">{r.code}</span>
                    </div>
                    <Badge tone={r.tone}>{r.mode}</Badge>
                  </div>

                  <h3 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
                    {r.title}
                  </h3>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{r.subtitle}</p>

                  <ul className="mt-4 space-y-2">
                    {r.highlights.map((h) => (
                      <li
                        key={h}
                        className="flex items-start gap-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 border-t border-zinc-100 pt-3 font-mono text-[11px] text-zinc-600 dark:border-zinc-800/80 dark:text-zinc-400">
                  {r.footer}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Persona Showcase */}
      <section id="portals" className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge tone="success">Two Specialized Portals</Badge>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
              One Platform. Three Role Experiences.
            </h2>
            <div className="mt-6 flex justify-center">
              <SegmentedControl
                value={persona}
                onChange={setPersona}
                options={[
                  { value: 'student', label: 'Student' },
                  { value: 'faculty', label: 'Faculty' },
                  { value: 'admin', label: 'Super Admin' },
                ]}
              />
            </div>
          </div>

          <div className="mx-auto mt-10 max-w-4xl rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-xl shadow-zinc-950/5 dark:border-zinc-800 dark:bg-zinc-900/80 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  {selectedPersona.badge}
                </span>
                <h3 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                  {selectedPersona.title}
                </h3>
                <p className="max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {selectedPersona.description}
                </p>
              </div>
              {selectedPersona.external ? (
                <a href={adminUrl} target="_blank" rel="noreferrer">
                  <Button variant="secondary" size="lg">
                    {selectedPersona.ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </a>
              ) : (
                <Link href={selectedPersona.href}>
                  <Button size="lg">
                    {selectedPersona.ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              )}
            </div>

            <div className="mt-6 grid gap-3 border-t border-zinc-100 pt-6 dark:border-zinc-800 sm:grid-cols-3">
              {selectedPersona.bullets.map((b) => (
                <div
                  key={b}
                  className="flex items-start gap-2 rounded-xl border border-zinc-200/70 bg-zinc-50/70 p-3.5 text-xs leading-relaxed text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-500" />
                  <span>{b}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Integrity Strip */}
      <section
        id="integrity"
        className="border-t border-zinc-800 bg-zinc-950 py-16 text-zinc-100"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-4">
            <div className="space-y-2">
              <Timer className="h-5 w-5 text-blue-400" />
              <h3 className="text-sm font-bold">Server-Authoritative Timers</h3>
              <p className="text-xs leading-relaxed text-zinc-400">
                Deadlines validated on backend with continuous answer autosave & reconnect resume.
              </p>
            </div>
            <div className="space-y-2">
              <Lock className="h-5 w-5 text-teal-400" />
              <h3 className="text-sm font-bold">Proctoring Enforcement</h3>
              <p className="text-xs leading-relaxed text-zinc-400">
                Tab-switch, window blur, fullscreen exit & webcam monitoring with auto-submit
                thresholds.
              </p>
            </div>
            <div className="space-y-2">
              <Terminal className="h-5 w-5 text-cyan-400" />
              <h3 className="text-sm font-bold">Custom Docker Sandbox</h3>
              <p className="text-xs leading-relaxed text-zinc-400">
                Zero external Judge0 calls — isolated multi-language runner + SimHash check.
              </p>
            </div>
            <div className="space-y-2">
              <FileCheck2 className="h-5 w-5 text-amber-400" />
              <h3 className="text-sm font-bold">PDF & Excel Exports</h3>
              <p className="text-xs leading-relaxed text-zinc-400">
                One-click placement readiness scorecards and batch performance reports.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-zinc-200/80 bg-white py-8 dark:border-zinc-800/80 dark:bg-zinc-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-zinc-600 sm:flex-row sm:px-6 lg:px-8 dark:text-zinc-400">
          <div className="flex items-center gap-2 font-semibold text-zinc-700 dark:text-zinc-300">
            <GraduationCap className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>PlacePrep · Campus Placement Interview Platform</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-zinc-950 dark:hover:text-white">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-zinc-950 dark:hover:text-white">
              Register
            </Link>
            <a href={adminUrl} target="_blank" rel="noreferrer" className="hover:text-zinc-950 dark:hover:text-white">
              Admin Console
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
