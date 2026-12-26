'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BatchDTO, ROUND_LABELS, RoundType } from '@mock/types';
import { Badge, Button, Card, DataTable, FormField, Input, Modal, Select, useToast } from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { analyticsService } from '@/services/analytics.service';
import { facultyBatchService } from '@/services/faculty.service';

interface SubmissionRow {
  id: string;
  student: { _id: string; name: string; email: string; rollNumber?: string };
  roundType: number;
  status: string;
  finalScore: number;
  originalScore?: number;
  overriddenScore?: number;
  overrideReason?: string;
  maxPossibleScore: number;
  submittedAt?: string;
}

export default function FacultySubmissionsPage() {
  const { pushToast } = useToast();
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [selectedBatch, setSelectedBatch] = useState('');
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [overrideTarget, setOverrideTarget] = useState<SubmissionRow | null>(null);
  const [newScore, setNewScore] = useState('');
  const [reason, setReason] = useState('');

  const loadSubmissions = async (batchId?: string) => {
    setLoading(true);
    try {
      const list = await analyticsService.listFacultySubmissions({
        batchId: batchId || undefined,
      });
      setSubmissions(list);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load submissions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    facultyBatchService
      .listBatches()
      .then((b) => {
        setBatches(b);
        return loadSubmissions();
      })
      .catch(() => setLoading(false));
  }, []);

  const handleOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideTarget) return;
    try {
      await analyticsService.overrideScore(overrideTarget.id, Number(newScore), reason);
      pushToast('Score overridden (original score preserved)', 'success');
      setOverrideTarget(null);
      await loadSubmissions(selectedBatch);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to override score', 'error');
    }
  };

  return (
    <PortalShellLayout
      title="Submission Review & Score Overrides"
      subtitle="Inspect candidate submissions and override scores while retaining original scores"
    >
      <div className="space-y-5">
        <Card className="flex flex-wrap items-center gap-3">
          <Select
            value={selectedBatch}
            onChange={(e) => {
              setSelectedBatch(e.target.value);
              loadSubmissions(e.target.value);
            }}
            className="w-60"
          >
            <option value="">All Assigned Batches</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
          <Button variant="outline" onClick={() => loadSubmissions(selectedBatch)}>
            Refresh
          </Button>
        </Card>

        <DataTable
          data={submissions}
          loading={loading}
          rowKey={(s) => s.id}
          emptyMessage="No submitted attempts found."
          columns={[
            {
              key: 'student',
              header: 'Student',
              render: (s) => (
                <div>
                  <p className="font-medium">{s.student?.name ?? 'Student'}</p>
                  <p className="text-xs text-slate-500">{s.student?.email ?? ''}</p>
                </div>
              ),
            },
            {
              key: 'round',
              header: 'Round',
              render: (s) =>
                `R${s.roundType}: ${ROUND_LABELS[s.roundType as RoundType] ?? s.roundType}`,
            },
            {
              key: 'score',
              header: 'Score',
              render: (s) => (
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-sm">
                    {s.finalScore} / {s.maxPossibleScore}
                  </p>
                  {s.overriddenScore !== undefined && (
                    <p className="text-amber-600">
                      Original: {s.originalScore} → Overridden: {s.overriddenScore}
                    </p>
                  )}
                </div>
              ),
            },
            { key: 'status', header: 'Status', render: (s) => <Badge tone="info">{s.status}</Badge> },
            {
              key: 'actions',
              header: 'Actions',
              render: (s) => (
                <div className="flex gap-2">
                  <Link href={`/student/results/${s.id}`}>
                    <Button size="sm" variant="ghost">
                      View
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setOverrideTarget(s);
                      setNewScore(String(s.finalScore));
                      setReason(s.overrideReason ?? '');
                    }}
                  >
                    Override
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </div>

      <Modal
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        title={`Override Score — ${overrideTarget?.student?.name ?? ''}`}
      >
        <form onSubmit={handleOverride} className="space-y-4">
          <FormField
            label={`New Score (Original: ${overrideTarget?.originalScore ?? overrideTarget?.finalScore})`}
            htmlFor="ov-score"
            required
          >
            <Input
              id="ov-score"
              type="number"
              step="0.5"
              min="0"
              value={newScore}
              onChange={(e) => setNewScore(e.target.value)}
              required
            />
          </FormField>
          <FormField label="Override Reason" htmlFor="ov-reason" required>
            <Input
              id="ov-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Partial credit awarded on manual review"
              required
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOverrideTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Override</Button>
          </div>
        </form>
      </Modal>
    </PortalShellLayout>
  );
}
