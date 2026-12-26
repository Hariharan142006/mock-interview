'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, GraduationCap, Sparkles } from 'lucide-react';
import { Button, FormField, Input, ThemeToggle, useToast } from '@mock/ui';
import { UserRole } from '@mock/types';
import { authService } from '@/services/auth.service';
import { useAuth } from '@/hooks/useAuth';

export default function CandidateLoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const { pushToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { user } = await authService.login({ email, password });
      setUser(user);
      pushToast(`Welcome back, ${user.name}!`, 'success');
      router.replace(user.role === UserRole.FACULTY ? '/faculty/dashboard' : '/student/dashboard');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Login failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#09090b] lg:grid lg:grid-cols-12">
      {/* Left Obsidian Showcase Panel */}
      <div className="bg-architect-grid relative hidden flex-col justify-between overflow-hidden border-r border-zinc-800 bg-zinc-950 p-10 text-zinc-100 lg:col-span-5 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-blue-600/20 blur-3xl"
        />
        <div className="relative flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white">
              <GraduationCap className="h-4 w-4" />
            </span>
            <span>PlacePrep</span>
          </Link>
        </div>

        <div className="relative space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-semibold text-blue-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Student & Faculty Portal</span>
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-white xl:text-4xl">
            Step into every interview round prepared.
          </h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Students track readiness scores, practice live coding, and download verified scorecards.
            Faculty run batches, review Communication rubrics, and observe live GD rooms.
          </p>
          <ul className="space-y-3 pt-2 text-xs text-zinc-300">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-blue-400" />
              <span>6-Round sequential mock interview simulation</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-blue-400" />
              <span>Custom Docker runner · Java, Python, .NET (C#)</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-blue-400" />
              <span>Server-authoritative proctored timers & autosave</span>
            </li>
          </ul>
        </div>

        <p className="relative font-mono text-[11px] text-zinc-500">
          PlacePrep Candidate & Faculty Studio
        </p>
      </div>

      {/* Right Auth Workspace */}
      <div className="flex flex-col justify-between px-6 py-8 lg:col-span-7 lg:px-14">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-md py-12">
          <div className="mb-8 space-y-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-3xl">
              Welcome back
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Sign in with your student or faculty credentials to continue.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <FormField label="Email Address" htmlFor="email" required>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="student@college.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </FormField>

            <FormField label="Password" htmlFor="password" required>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </FormField>

            <Button type="submit" loading={submitting} size="lg" className="w-full">
              Sign In to Workspace
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            New student?{' '}
            <Link
              href="/register"
              className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Create your student account
            </Link>
          </p>
        </div>

        <div />
      </div>
    </div>
  );
}
