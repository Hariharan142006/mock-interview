'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Settings2 } from 'lucide-react';
import { AssignmentMode, BatchDTO, ROUND_LABELS, RoundType, TestAssignmentDTO } from '@mock/types';
import { Badge, Button, Card, DataTable, FormField, Input, Modal, Select, useToast } from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { assignmentService } from '@/services/assignment.service';
import { facultyBatchService } from '@/services/faculty.service';

export default function FacultyAssignmentsPage() {
  const { pushToast } = useToast();
  const [assignments, setAssignments] = useState<TestAssignmentDTO[]>([]);
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [batchId, setBatchId] = useState('');
  const [mode, setMode] = useState<AssignmentMode>(AssignmentMode.SINGLE);
  const [roundType, setRoundType] = useState<RoundType>(RoundType.APTITUDE);
  const [selectedRounds, setSelectedRounds] = useState<RoundType[]>([
    RoundType.APTITUDE,
    RoundType.TECHNICAL,
  ]);
  const [startWindow, setStartWindow] = useState('');
  const [endWindow, setEndWindow] = useState('');
  const [attemptLimit, setAttemptLimit] = useState('1');

  const loadData = async () => {
    setLoading(true);
    try {
      const [aList, bList] = await Promise.all([
        assignmentService.listFacultyAssignments(),
        facultyBatchService.listBatches(),
      ]);
      setAssignments(aList);
      setBatches(bList);
      if (bList[0] && !batchId) setBatchId(bList[0].id);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load assignments', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const now = new Date();
    const later = new Date(now.getTime() + 7 * 86400 * 1000);
    setStartWindow(now.toISOString().slice(0, 16));
    setEndWindow(later.toISOString().slice(0, 16));
    loadData();
  }, []);

  const toggleRound = (rt: RoundType) => {
    setSelectedRounds((prev) =>
      prev.includes(rt) ? prev.filter((r) => r !== rt) : [...prev, rt]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === AssignmentMode.MULTI_ROUND && selectedRounds.length === 0) {
      pushToast('Select at least one round for a Multi-Round assessment', 'error');
      return;
    }
    try {
      await assignmentService.createFacultyAssignment({
        title,
        mode,
        roundType: mode === AssignmentMode.SINGLE ? roundType : undefined,
        rounds: mode === AssignmentMode.MULTI_ROUND ? selectedRounds : undefined,
        batchId,
        startWindow: new Date(startWindow).toISOString(),
        endWindow: new Date(endWindow).toISOString(),
        attemptLimit: Number(attemptLimit),
      });
      setCreateOpen(false);
      setTitle('');
      pushToast('Assignment scheduled for batch', 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create assignment', 'error');
    }
  };

  const batchMap = new Map(batches.map((b) => [b.id, b.name]));

  return (
    <PortalShellLayout
      title="Test Assignments"
      subtitle="Assign single rounds or full mock drives to batches with start/end windows"
    >
      <div className="space-y-5">
        <div className="flex justify-end">
          <Button onClick={() => setCreateOpen(true)}>Assign Test</Button>
        </div>

        <DataTable
          data={assignments}
          loading={loading}
          rowKey={(a) => a.id}
          emptyMessage="No assignments scheduled yet."
          columns={[
            { key: 'title', header: 'Title', render: (a) => <span className="font-medium">{a.title}</span> },
            { key: 'batch', header: 'Batch', render: (a) => batchMap.get(a.batchId) ?? a.batchId },
            {
              key: 'round',
              header: 'Target',
              render: (a) => (
                <Badge tone="info">
                  {a.rounds && a.rounds.length > 1
                    ? a.rounds.map((r) => `R${r}`).join(' → ')
                    : a.mode === AssignmentMode.FULL_MOCK
                      ? 'Full Mock (6 Rounds)'
                      : a.roundType
                        ? `R${a.roundType}: ${ROUND_LABELS[a.roundType]}`
                        : 'Single'}
                </Badge>
              ),
            },
            {
              key: 'window',
              header: 'Window',
              render: (a) => (
                <span className="text-xs text-slate-500">
                  {new Date(a.startWindow).toLocaleDateString()} —{' '}
                  {new Date(a.endWindow).toLocaleDateString()}
                </span>
              ),
            },
            { key: 'limit', header: 'Attempts', render: (a) => a.attemptLimit },
            {
              key: 'actions',
              header: 'Manage',
              render: (a) => (
                <Link href={`/faculty/assignments/${a.id}`}>
                  <Button size="sm" variant="secondary">
                    <Settings2 className="h-3.5 w-3.5" />
                    Manage
                  </Button>
                </Link>
              ),
            },
          ]}
        />
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Assign Round / Mock Drive">
        <form onSubmit={handleCreate} className="space-y-3">
          <FormField label="Assignment Title" htmlFor="asg-title" required>
            <Input
              id="asg-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Weekly Aptitude Assessment #1"
              required
            />
          </FormField>

          <FormField label="Target Batch" htmlFor="asg-batch" required>
            <Select id="asg-batch" value={batchId} onChange={(e) => setBatchId(e.target.value)} required>
              <option value="">Select batch</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.academicYear})
                </option>
              ))}
            </Select>
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Mode" htmlFor="asg-mode">
              <Select
                id="asg-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as AssignmentMode)}
              >
                <option value={AssignmentMode.SINGLE}>Single Round</option>
                <option value={AssignmentMode.MULTI_ROUND}>Multi-Round (Custom)</option>
                <option value={AssignmentMode.FULL_MOCK}>Full Mock (All 6)</option>
              </Select>
            </FormField>

            {mode === AssignmentMode.SINGLE && (
              <FormField label="Round" htmlFor="asg-round">
                <Select
                  id="asg-round"
                  value={String(roundType)}
                  onChange={(e) => setRoundType(Number(e.target.value) as RoundType)}
                >
                  {(Object.values(RoundType).filter((v) => typeof v === 'number') as RoundType[]).map(
                    (r) => (
                      <option key={r} value={r}>
                        R{r}: {ROUND_LABELS[r]}
                      </option>
                    )
                  )}
                </Select>
              </FormField>
            )}
          </div>

          {mode === AssignmentMode.MULTI_ROUND && (
            <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Select Assessment Rounds ({selectedRounds.length} selected)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  RoundType.COMMUNICATION,
                  RoundType.TECHNICAL,
                  RoundType.DEBUGGING,
                  RoundType.AI_CODING,
                  RoundType.APTITUDE,
                ].map((rt) => {
                  const active = selectedRounds.includes(rt);
                  return (
                    <button
                      key={rt}
                      type="button"
                      onClick={() => toggleRound(rt)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-900'
                      }`}
                    >
                      R{rt} · {ROUND_LABELS[rt]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Start Window" htmlFor="asg-start" required>
              <Input
                id="asg-start"
                type="datetime-local"
                value={startWindow}
                onChange={(e) => setStartWindow(e.target.value)}
                required
              />
            </FormField>
            <FormField label="End Window" htmlFor="asg-end" required>
              <Input
                id="asg-end"
                type="datetime-local"
                value={endWindow}
                onChange={(e) => setEndWindow(e.target.value)}
                required
              />
            </FormField>
          </div>

          <FormField label="Attempt Limit" htmlFor="asg-limit">
            <Input
              id="asg-limit"
              type="number"
              min="1"
              value={attemptLimit}
              onChange={(e) => setAttemptLimit(e.target.value)}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Schedule Assignment</Button>
          </div>
        </form>
      </Modal>
    </PortalShellLayout>
  );
}
