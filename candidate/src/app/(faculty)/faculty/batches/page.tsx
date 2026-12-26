'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye } from 'lucide-react';
import { BatchDTO } from '@mock/types';
import { Badge, Button, Card, DataTable, FormField, Input, Modal, useToast } from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { facultyBatchService } from '@/services/faculty.service';

export default function FacultyBatchesPage() {
  const { pushToast } = useToast();
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [batchName, setBatchName] = useState('');
  const [academicYear, setAcademicYear] = useState('2025-2026');

  const [importBatch, setImportBatch] = useState<BatchDTO | null>(null);
  const [csvText, setCsvText] = useState(
    'name,email,rollNumber,year,skills\nStudent One,s1@college.edu,CS01,4,DSA|Python\n'
  );

  const loadBatches = async () => {
    setLoading(true);
    try {
      setBatches(await facultyBatchService.listBatches());
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load batches', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBatches();
  }, []);

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await facultyBatchService.createBatch({ name: batchName, academicYear });
      setCreateOpen(false);
      setBatchName('');
      pushToast('Batch created', 'success');
      await loadBatches();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create batch', 'error');
    }
  };

  const handleImportStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importBatch) return;
    try {
      const summary = await facultyBatchService.importStudentsCsv(importBatch.id, csvText);
      pushToast(
        `Imported: ${summary.createdCount} created, ${summary.updatedCount} updated, ${summary.failedRows.length} failed`,
        summary.failedRows.length > 0 ? 'info' : 'success'
      );
      setImportBatch(null);
      await loadBatches();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'CSV student import failed', 'error');
    }
  };

  return (
    <PortalShellLayout
      title="Batch Management"
      subtitle="Manage student cohorts and bulk import students via CSV"
    >
      <div className="space-y-5">
        <div className="flex justify-end">
          <Button onClick={() => setCreateOpen(true)}>Create Batch</Button>
        </div>

        <DataTable
          data={batches}
          loading={loading}
          rowKey={(b) => b.id}
          emptyMessage="No batches assigned to you yet."
          columns={[
            { key: 'name', header: 'Batch', render: (b) => <span className="font-medium">{b.name}</span> },
            { key: 'year', header: 'Academic Year', render: (b) => b.academicYear },
            {
              key: 'students',
              header: 'Enrolled Students',
              render: (b) => <Badge tone="info">{b.studentCount ?? 0}</Badge>,
            },
            {
              key: 'eval',
              header: 'Evaluation Mode',
              render: (b) => (
                <Badge tone={b.doubleEvaluation ? 'success' : 'neutral'}>
                  {b.doubleEvaluation ? 'Double Eval' : 'Single Eval'}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (b) => (
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/faculty/batches/${b.id}`}>
                    <Button size="sm" variant="secondary">
                      <Eye className="h-3.5 w-3.5" />
                      Monitor Students
                    </Button>
                  </Link>
                  <Button size="sm" variant="outline" onClick={() => setImportBatch(b)}>
                    Import Students (CSV)
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Batch">
        <form onSubmit={handleCreateBatch} className="space-y-4">
          <FormField label="Batch Name" htmlFor="fb-name" required>
            <Input
              id="fb-name"
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
              placeholder="CSE-2026-B"
              required
            />
          </FormField>
          <FormField label="Academic Year" htmlFor="fb-year" required>
            <Input
              id="fb-year"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              required
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(importBatch)}
        onClose={() => setImportBatch(null)}
        title={`Import Students — ${importBatch?.name ?? ''}`}
      >
        <form onSubmit={handleImportStudents} className="space-y-4">
          <FormField
            label="CSV Content"
            htmlFor="fb-csv"
            hint="Columns: name,email,rollNumber,year,skills (pipe-separated)"
          >
            <textarea
              id="fb-csv"
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setImportBatch(null)}>
              Cancel
            </Button>
            <Button type="submit">Import Students</Button>
          </div>
        </form>
      </Modal>
    </PortalShellLayout>
  );
}
