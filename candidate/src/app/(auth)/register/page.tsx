'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, GraduationCap, Sparkles } from 'lucide-react';
import { Button, FormField, Input, Select, ThemeToggle, useToast } from '@mock/ui';
import { parseSkillsInput } from '@mock/utils';
import { authService } from '@/services/auth.service';
import { useAuth } from '@/hooks/useAuth';

export default function StudentRegisterPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const { pushToast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rollNumber, setRollNumber] = useState('');
  const [year, setYear] = useState('4');
  const [skillsInput, setSkillsInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { user } = await authService.register({
        name,
        email,
        password,
        rollNumber: rollNumber || undefined,
        year: Number(year),
        skills: parseSkillsInput(skillsInput),
      });
      setUser(user);
      pushToast('Account created successfully!', 'success');
      router.replace('/student/dashboard');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#09090b] lg:grid lg:grid-cols-12">
      {/* Left Obsidian Panel */}
      <div className="bg-architect-grid relative hidden flex-col justify-between overflow-hidden border-r border-zinc-800 bg-zinc-950 p-10 text-zinc-100 lg:col-span-5 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-cyan-500/20 blur-3xl"
        />
        <Link href="/" className="relative flex items-center gap-2.5 font-bold tracking-tight text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white">
            <GraduationCap className="h-4 w-4" />
          </span>
          <span>PlacePrep</span>
        </Link>

        <div className="relative space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-semibold text-cyan-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Student Onboarding</span>
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-white xl:text-4xl">
            Build your placement readiness profile.
          </h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Unlock full mock drives, instant aptitude & L/R feedback, Docker coding rounds, and
            live batch benchmarking.
          </p>
          <ul className="space-y-3 pt-2 text-xs text-zinc-300">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>6-axis Skill Radar & Readiness Score</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Round 5 AI-Assisted Coding timeline replay</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Downloadable PDF placement scorecards</span>
            </li>
          </ul>
        </div>

        <p className="relative font-mono text-[11px] text-zinc-500">
          Student Practice Account · JWT Secured
        </p>
      </div>

      {/* Right Form Panel */}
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

        <div className="mx-auto w-full max-w-lg py-8">
          <div className="mb-7 space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-3xl">
              Create student account
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Start practicing across all 6 placement interview modules.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Full Name" htmlFor="name" required>
                <Input
                  id="name"
                  placeholder="Aarav Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </FormField>

              <FormField label="College Email" htmlFor="email" required>
                <Input
                  id="email"
                  type="email"
                  placeholder="aarav@college.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField label="Roll Number" htmlFor="rollNumber">
                <Input
                  id="rollNumber"
                  placeholder="CS2026-042"
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                />
              </FormField>

              <FormField label="Academic Year" htmlFor="year">
                <Select id="year" value={year} onChange={(e) => setYear(e.target.value)}>
                  <option value="1">1st Year</option>
                  <option value="2">2nd Year</option>
                  <option value="3">3rd Year</option>
                  <option value="4">4th Year</option>
                </Select>
              </FormField>
            </div>

            <FormField
              label="Skills"
              htmlFor="skills"
              hint="Comma-separated (e.g. DSA, Python, SQL, React)"
            >
              <Input
                id="skills"
                placeholder="DSA, Java, DBMS"
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
              />
            </FormField>

            <FormField label="Password" htmlFor="password" hint="Minimum 8 characters" required>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  minLength={8}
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
              Create Student Account
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Already registered?{' '}
            <Link
              href="/login"
              className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Sign in
            </Link>
          </p>
        </div>

        <div />
      </div>
    </div>
  );
}
