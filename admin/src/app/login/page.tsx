'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { Button, FormField, Input, ThemeToggle, useToast } from '@mock/ui';
import { adminAuthService } from '@/services/auth.service';
import { useAdminAuth } from '@/hooks/useAdminAuth';

export default function AdminLoginPage() {
  const router = useRouter();
  const { setUser } = useAdminAuth();
  const { pushToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { user } = await adminAuthService.login(email, password);
      setUser(user);
      pushToast('Signed in to Super Admin Console', 'success');
      router.replace('/');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Admin sign-in failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#09090b] lg:grid lg:grid-cols-12">
      {/* Left Obsidian Governance Panel */}
      <div className="bg-architect-grid relative hidden flex-col justify-between overflow-hidden border-r border-zinc-800 bg-zinc-950 p-10 text-zinc-100 lg:col-span-5 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-teal-600/20 blur-3xl"
        />

        <div className="relative flex items-center gap-2.5 font-bold tracking-tight text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-white">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <span>PlacePrep Admin</span>
        </div>

        <div className="relative space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-semibold text-teal-400">
            <Lock className="h-3.5 w-3.5" />
            <span>Restricted Governance Console</span>
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-white xl:text-4xl">
            Platform operations, rubrics & security control.
          </h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Provision colleges, departments & batches, manage versioned questions, configure Round 5
            encrypted LLM credentials, and audit platform activity.
          </p>
          <ul className="space-y-3 pt-2 text-xs text-zinc-300">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-teal-400" />
              <span>Multi-org hierarchy & cascading user filters</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-teal-400" />
              <span>Full-Mock 100% weightage & proctoring policy engine</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-teal-400" />
              <span>Round 5 scoped encrypted AI key & cost dashboard</span>
            </li>
          </ul>
        </div>

        <p className="relative font-mono text-[11px] text-zinc-500">
          Super Admin Portal · Strict RBAC Isolation
        </p>
      </div>

      {/* Right Login Workspace */}
      <div className="flex flex-col justify-between px-6 py-8 lg:col-span-7 lg:px-14">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400 lg:hidden">
            <ShieldCheck className="h-4 w-4 text-teal-500" />
            <span>PlacePrep Admin Console</span>
          </div>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>

        <div className="mx-auto w-full max-w-md py-12">
          <div className="mb-8 space-y-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-3xl">
              Super Admin Sign In
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Authenticate with your Super Admin credentials to govern the platform.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <FormField label="Admin ID" htmlFor="admin-email" required>
              <Input
                id="admin-email"
                type="text"
                autoComplete="username"
                placeholder="admin"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </FormField>

            <FormField label="Password" htmlFor="admin-password" required>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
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

            <Button type="submit" variant="secondary" loading={submitting} size="lg" className="w-full">
              Sign In to Admin Console
            </Button>
          </form>
        </div>

        <div />
      </div>
    </div>
  );
}
