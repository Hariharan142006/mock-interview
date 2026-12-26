'use client';

import React, { useEffect, useState } from 'react';
import { BatchDTO, UserProfile, UserRole } from '@mock/types';
import { Badge, Button, Card, DataTable, Modal, useToast } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { orgsService } from '@/services/orgs.service';
import { adminUsersService } from '@/services/users.service';

export default function EvaluatorsPage() {
  const { pushToast } = useToast();
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [facultyList, setFacultyList] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingBatch, setEditingBatch] = useState<BatchDTO | null>(null);
  const [selectedEvaluators, setSelectedEvaluators] = useState<string[]>([]);
  const [doubleEval, setDoubleEval] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [b, f] = await Promise.all([
        orgsService.listBatches(),
        adminUsersService.list({ role: UserRole.FACULTY }),
      ]);
      setBatches(b);
      setFacultyList(f.data);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load evaluator data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openAssign = (batch: BatchDTO) => {
    setEditingBatch(batch);
    setSelectedEvaluators(batch.evaluatorIds);
    setDoubleEval(batch.doubleEvaluation);
  };

  const toggleFaculty = (id: string) => {
    setSelectedEvaluators((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const saveAssignment = async () => {
    if (!editingBatch) return;
    try {
      await orgsService.updateBatchEvaluators(editingBatch.id, {
        evaluatorIds: selectedEvaluators,
        doubleEvaluation: doubleEval,
      });
      pushToast('Evaluator assignment updated', 'success');
      setEditingBatch(null);
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update evaluators', 'error');
    }
  };

  const facultyNameMap = new Map(facultyList.map((f) => [f.id, f.name]));

  return (
    <AdminSidebarLayout
      title="Evaluator Management"
      subtitle="Assign faculty evaluators per batch and configure double-evaluation rules"
    >
      <DataTable
        data={batches}
        loading={loading}
        rowKey={(b) => b.id}
        emptyMessage="No batches found."
        columns={[
          { key: 'name', header: 'Batch', render: (b) => <span className="font-medium">{b.name}</span> },
          {
            key: 'evaluators',
            header: 'Assigned Evaluators',
            render: (b) =>
              b.evaluatorIds.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {b.evaluatorIds.map((id) => (
                    <Badge key={id} tone="info">
                      {facultyNameMap.get(id) ?? id}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-slate-400">Unassigned</span>
              ),
          },
          {
            key: 'double',
            header: 'Double-Eval Rule',
            render: (b) => (
              <Badge tone={b.doubleEvaluation ? 'success' : 'neutral'}>
                {b.doubleEvaluation ? '2 Evaluators (Averaged)' : 'Single Evaluator'}
              </Badge>
            ),
          },
          {
            key: 'actions',
            header: 'Actions',
            render: (b) => (
              <Button size="sm" variant="outline" onClick={() => openAssign(b)}>
                Configure
              </Button>
            ),
          },
        ]}
      />

      <Modal
        open={Boolean(editingBatch)}
        onClose={() => setEditingBatch(null)}
        title={`Configure Evaluators — ${editingBatch?.name ?? ''}`}
      >
        <div className="space-y-4">
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
            <input
              type="checkbox"
              checked={doubleEval}
              onChange={(e) => setDoubleEval(e.target.checked)}
            />
            <span>Require Double Evaluation (2 faculty scores averaged)</span>
          </label>

          <Card className="max-h-60 space-y-2 overflow-y-auto p-3">
            {facultyList.length === 0 ? (
              <p className="text-xs text-slate-500">No faculty accounts found.</p>
            ) : (
              facultyList.map((f) => (
                <label key={f.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedEvaluators.includes(f.id)}
                    onChange={() => toggleFaculty(f.id)}
                  />
                  <span>{f.name}</span>
                  <span className="text-xs text-slate-500">({f.email})</span>
                </label>
              ))
            )}
          </Card>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditingBatch(null)}>
              Cancel
            </Button>
            <Button variant="secondary" onClick={saveAssignment}>
              Save Rules
            </Button>
          </div>
        </div>
      </Modal>
    </AdminSidebarLayout>
  );
}
