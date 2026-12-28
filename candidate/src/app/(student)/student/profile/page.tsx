'use client';

import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, CardSkeleton, FormField, Input, Select, Skeleton, useToast } from '@mock/ui';
import { parseSkillsInput } from '@mock/utils';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { useAuth } from '@/hooks/useAuth';
import { userService } from '@/services/user.service';

export default function StudentProfilePage() {
  const { user, loading, setUser } = useAuth();
  const { pushToast } = useToast();

  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [year, setYear] = useState('4');
  const [skillsText, setSkillsText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setRollNumber(user.rollNumber ?? '');
    setYear(String(user.year ?? 4));
    setSkillsText((user.skills ?? []).join(', '));
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await userService.updateProfile({
        name,
        rollNumber: rollNumber || undefined,
        year: Number(year),
        skills: parseSkillsInput(skillsText),
      });
      setUser(updated);
      pushToast('Profile updated successfully', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const liveSkills = parseSkillsInput(skillsText);
  const initials =
    (name || user?.name || 'PP')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase())
      .join('') || 'PP';

  return (
    <PortalShellLayout title="My Profile" subtitle="Manage your student details and placement skills">
      {loading ? (
        <div
          className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-12"
          role="status"
          aria-label="Loading student profile"
        >
          <div className="space-y-4 rounded-2xl border border-zinc-200/90 bg-white p-5 lg:col-span-4 dark:border-zinc-800/80 dark:bg-zinc-900/75">
            <div className="flex items-center gap-3.5">
              <Skeleton className="h-14 w-14 shrink-0 rounded-2xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-32 rounded-md" />
                <Skeleton variant="text" className="h-3 w-40" />
              </div>
            </div>
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
          <div className="lg:col-span-8">
            <CardSkeleton lines={6} hasFooter />
          </div>
        </div>
      ) : (
        <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-12">
          {/* Identity Preview Card */}
          <Card className="h-fit space-y-5 lg:col-span-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-lg font-extrabold text-white shadow-sm shadow-blue-600/25">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-zinc-950 dark:text-white">
                  {name || user?.name}
                </p>
                <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{user?.email}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-y border-zinc-100 py-4 text-xs dark:border-zinc-800">
              <div>
                <p className="text-zinc-400">Roll No.</p>
                <p className="mt-0.5 font-mono font-semibold text-zinc-900 dark:text-white">
                  {rollNumber || '—'}
                </p>
              </div>
              <div>
                <p className="text-zinc-400">Year</p>
                <p className="mt-0.5 font-semibold text-zinc-900 dark:text-white">Year {year}</p>
              </div>
              <div className="col-span-2 pt-1">
                <p className="text-zinc-400">Batch Allocation</p>
                <div className="mt-1">
                  {user?.batchId ? (
                    <Badge tone="success">Enrolled in Batch</Badge>
                  ) : (
                    <Badge tone="warning">Unassigned — ask Admin/Faculty to assign a batch</Badge>
                  )}
                </div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Skill Tags Preview
              </p>
              <div className="flex flex-wrap gap-1.5">
                {liveSkills.length > 0 ? (
                  liveSkills.map((s) => (
                    <Badge key={s} tone="info">
                      {s}
                    </Badge>
                  ))
                ) : (
                  <span className="text-xs text-zinc-400">No skills added yet</span>
                )}
              </div>
            </div>
          </Card>

          {/* Edit Form */}
          <Card className="lg:col-span-8">
            <form onSubmit={handleSave} className="space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-4 dark:border-zinc-800">
                <div>
                  <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                    Account Details
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Shown on faculty review queues and placement scorecards
                  </p>
                </div>
                <Badge tone="info">{user?.role}</Badge>
              </div>

              <FormField label="Full Name" htmlFor="name" required>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Roll Number" htmlFor="rollNumber">
                  <Input
                    id="rollNumber"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder="CS2026-001"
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
                label="Technical & Soft Skills"
                htmlFor="skills"
                hint="Comma-separated list of skills shown on your placement readiness card"
              >
                <Input
                  id="skills"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="Java, Python, .NET, DBMS, OS, System Design"
                />
              </FormField>

              <div className="flex justify-end pt-2">
                <Button type="submit" loading={saving}>
                  Save Changes
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </PortalShellLayout>
  );
}
