'use client';

import React, { useEffect, useState } from 'react';
import { RoundType, RubricCriterionDTO, RubricDTO, RubricTargetType } from '@mock/types';
import { Badge, Button, Card, CardSkeleton, FormField, Input, Modal, Select, useToast } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { configsService } from '@/services/configs.service';

export default function RubricsPage() {
  const { pushToast } = useToast();
  const [rubrics, setRubrics] = useState<RubricDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RubricDTO | null>(null);

  const [name, setName] = useState('');
  const [subType, setSubType] = useState<RubricTargetType>('SPEAKING');
  const [criteria, setCriteria] = useState<RubricCriterionDTO[]>([
    { key: 'fluency', label: 'Fluency', maxMarks: 5, weightage: 50 },
    { key: 'relevance', label: 'Relevance', maxMarks: 5, weightage: 50 },
  ]);

  const loadRubrics = async () => {
    setLoading(true);
    try {
      setRubrics(await configsService.listRubrics());
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load rubrics', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRubrics();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSubType('SPEAKING');
    setCriteria([
      { key: 'fluency', label: 'Fluency', maxMarks: 5, weightage: 50 },
      { key: 'relevance', label: 'Relevance', maxMarks: 5, weightage: 50 },
    ]);
    setModalOpen(true);
  };

  const openEdit = (r: RubricDTO) => {
    setEditing(r);
    setName(r.name);
    setSubType(r.subType);
    setCriteria(r.criteria);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await configsService.updateRubric(editing.id, { name, criteria });
        pushToast('Rubric updated', 'success');
      } else {
        const roundType =
          subType === 'GD' ? RoundType.GROUP_DISCUSSION : RoundType.COMMUNICATION;
        await configsService.createRubric({
          name,
          roundType,
          subType,
          criteria,
          isActive: true,
        });
        pushToast('Rubric created', 'success');
      }
      setModalOpen(false);
      await loadRubrics();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save rubric', 'error');
    }
  };

  const addCriterion = () => {
    setCriteria((prev) => [
      ...prev,
      { key: `criterion_${prev.length + 1}`, label: 'New Criterion', maxMarks: 5, weightage: 10 },
    ]);
  };

  return (
    <AdminSidebarLayout
      title="Rubric Manager"
      subtitle="Define manual scoring criteria for Round 1 (Speaking & Writing) and Round 2 (Group Discussion)"
    >
      <div className="space-y-5">
        <div className="flex justify-end">
          <Button variant="secondary" onClick={openCreate}>
            Create Rubric
          </Button>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {loading && rubrics.length === 0 && (
            <>
              <CardSkeleton lines={4} hasFooter />
              <CardSkeleton lines={4} hasFooter />
            </>
          )}
          {rubrics.map((r) => (
            <Card key={r.id} className="space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-semibold text-slate-900 dark:text-white">{r.name}</h2>
                  <p className="text-xs text-slate-500">
                    Round {r.roundType} • {r.subType}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={r.isActive ? 'success' : 'neutral'}>
                    {r.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                  <Button size="sm" variant="outline" onClick={() => openEdit(r)}>
                    Edit
                  </Button>
                </div>
              </div>

              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {r.criteria.map((c) => (
                  <div key={c.key} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span>{c.label}</span>
                    <span className="text-xs text-slate-500">
                      Max {c.maxMarks} • Weight {c.weightage}%
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Rubric' : 'Create Rubric'}
        className="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Rubric Name" htmlFor="rub-name" required>
              <Input id="rub-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </FormField>
            <FormField label="Target Module" htmlFor="rub-sub">
              <Select
                id="rub-sub"
                value={subType}
                disabled={Boolean(editing)}
                onChange={(e) => setSubType(e.target.value as RubricTargetType)}
              >
                <option value="SPEAKING">Round 1 — Speaking</option>
                <option value="WRITING">Round 1 — Writing</option>
                <option value="GD">Round 2 — Group Discussion</option>
              </Select>
            </FormField>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Criteria</span>
              <Button type="button" size="sm" variant="outline" onClick={addCriterion}>
                Add Criterion
              </Button>
            </div>
            {criteria.map((c, idx) => (
              <div key={idx} className="grid grid-cols-4 gap-2">
                <Input
                  placeholder="Key"
                  value={c.key}
                  onChange={(e) =>
                    setCriteria((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item))
                    )
                  }
                />
                <Input
                  placeholder="Label"
                  value={c.label}
                  onChange={(e) =>
                    setCriteria((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                    )
                  }
                />
                <Input
                  type="number"
                  placeholder="Max"
                  value={c.maxMarks}
                  onChange={(e) =>
                    setCriteria((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, maxMarks: Number(e.target.value) } : item
                      )
                    )
                  }
                />
                <Input
                  type="number"
                  placeholder="Weight %"
                  value={c.weightage}
                  onChange={(e) =>
                    setCriteria((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, weightage: Number(e.target.value) } : item
                      )
                    )
                  }
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary">
              Save Rubric
            </Button>
          </div>
        </form>
      </Modal>
    </AdminSidebarLayout>
  );
}
