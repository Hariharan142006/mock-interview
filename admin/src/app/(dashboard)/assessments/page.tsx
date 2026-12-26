'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  AssessmentProctoringConfig,
  AssignmentMode,
  BatchDTO,
  DepartmentDTO,
  OrganizationDTO,
  ROUND_LABELS,
  RoundType,
  TestAssignmentDTO,
} from '@mock/types';
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  MetricTile,
  Modal,
  SegmentedControl,
  Select,
  useToast,
} from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import {
  AssessmentProctoringForm,
  DEFAULT_ASSESSMENT_PROCTORING,
} from '@/components/organisms/assessments/AssessmentProctoringForm';
import { adminAssessmentsService } from '@/services/assessments.service';
import { orgsService } from '@/services/orgs.service';

const SOLO_ROUNDS: RoundType[] = [
  RoundType.COMMUNICATION,
  RoundType.TECHNICAL,
  RoundType.DEBUGGING,
  RoundType.AI_CODING,
  RoundType.APTITUDE,
];

function toDatetimeLocalValue(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const offsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

function getWindowStatus(startIso: string, endIso: string): {
  label: string;
  tone: 'success' | 'info' | 'neutral';
} {
  const now = Date.now();
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (now < start) return { label: 'Upcoming', tone: 'info' };
  if (now > end) return { label: 'Closed', tone: 'neutral' };
  return { label: 'Live Now', tone: 'success' };
}

export default function AdminAssessmentsPage() {
  const { pushToast } = useToast();

  const [assessments, setAssessments] = useState<TestAssignmentDTO[]>([]);
  const [orgs, setOrgs] = useState<OrganizationDTO[]>([]);
  const [departments, setDepartments] = useState<DepartmentDTO[]>([]);
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter state
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [filterOrgId, setFilterOrgId] = useState('');
  const [filterDeptId, setFilterDeptId] = useState('');
  const [filterBatchId, setFilterBatchId] = useState('');

  // Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TestAssignmentDTO | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<AssignmentMode>(AssignmentMode.MULTI_ROUND);
  const [singleRound, setSingleRound] = useState<RoundType>(RoundType.APTITUDE);
  const [selectedRounds, setSelectedRounds] = useState<RoundType[]>([
    RoundType.APTITUDE,
    RoundType.TECHNICAL,
  ]);
  const [formOrgId, setFormOrgId] = useState('');
  const [formDeptId, setFormDeptId] = useState('');
  const [formBatchId, setFormBatchId] = useState('');
  const [startWindow, setStartWindow] = useState('');
  const [endWindow, setEndWindow] = useState('');
  const [attemptLimit, setAttemptLimit] = useState('1');
  const [doubleEvaluation, setDoubleEvaluation] = useState(false);
  const [proctoring, setProctoring] = useState<AssessmentProctoringConfig | null>({
    ...DEFAULT_ASSESSMENT_PROCTORING,
  });

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<TestAssignmentDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [aRes, oRes, dRes, bRes] = await Promise.all([
        adminAssessmentsService.list({
          batchId: filterBatchId || undefined,
          mode: modeFilter || undefined,
          search: search.trim() || undefined,
        }),
        orgsService.listOrganizations(),
        orgsService.listDepartments(),
        orgsService.listBatches(),
      ]);
      setAssessments(aRes);
      setOrgs(oRes);
      setDepartments(dRes);
      setBatches(bRes);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load assessments', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filterBatchId, modeFilter]);

  const orgMap = useMemo(() => new Map(orgs.map((o) => [o.id, o])), [orgs]);
  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches]);

  const filterDepartments = useMemo(
    () => (filterOrgId ? departments.filter((d) => d.orgId === filterOrgId) : departments),
    [departments, filterOrgId]
  );

  const filterBatches = useMemo(() => {
    if (filterDeptId) return batches.filter((b) => b.departmentId === filterDeptId);
    if (filterOrgId) return batches.filter((b) => b.orgId === filterOrgId);
    return batches;
  }, [batches, filterOrgId, filterDeptId]);

  const displayedAssessments = useMemo(() => {
    const allowedBatchIds = new Set(filterBatches.map((b) => b.id));
    if (!filterOrgId && !filterDeptId) return assessments;
    return assessments.filter((a) => allowedBatchIds.has(a.batchId));
  }, [assessments, filterBatches, filterOrgId, filterDeptId]);

  const formDepartments = useMemo(
    () => (formOrgId ? departments.filter((d) => d.orgId === formOrgId) : departments),
    [departments, formOrgId]
  );

  const formBatches = useMemo(() => {
    if (formDeptId) return batches.filter((b) => b.departmentId === formDeptId);
    if (formOrgId) return batches.filter((b) => b.orgId === formOrgId);
    return batches;
  }, [batches, formOrgId, formDeptId]);

  const openCreateModal = () => {
    const now = new Date();
    const later = new Date(now.getTime() + 7 * 86400 * 1000);
    setEditing(null);
    setTitle('');
    setMode(AssignmentMode.MULTI_ROUND);
    setSingleRound(RoundType.APTITUDE);
    setSelectedRounds([RoundType.APTITUDE, RoundType.TECHNICAL]);
    const defaultBatch = batches[0];
    setFormOrgId(defaultBatch?.orgId ?? orgs[0]?.id ?? '');
    setFormDeptId(defaultBatch?.departmentId ?? '');
    setFormBatchId(defaultBatch?.id ?? '');
    setStartWindow(toDatetimeLocalValue(now.toISOString()));
    setEndWindow(toDatetimeLocalValue(later.toISOString()));
    setAttemptLimit('1');
    setDoubleEvaluation(false);
    setProctoring({ ...DEFAULT_ASSESSMENT_PROCTORING });
    setModalOpen(true);
  };

  const openEditModal = (a: TestAssignmentDTO) => {
    const batch = batchMap.get(a.batchId);
    setEditing(a);
    setTitle(a.title);
    setMode(a.mode);
    setSingleRound(a.roundType ?? RoundType.APTITUDE);
    setSelectedRounds(
      a.rounds && a.rounds.length > 0
        ? a.rounds
        : a.roundType
          ? [a.roundType]
          : [...SOLO_ROUNDS]
    );
    setFormOrgId(batch?.orgId ?? '');
    setFormDeptId(batch?.departmentId ?? '');
    setFormBatchId(a.batchId);
    setStartWindow(toDatetimeLocalValue(a.startWindow));
    setEndWindow(toDatetimeLocalValue(a.endWindow));
    setAttemptLimit(String(a.attemptLimit));
    setDoubleEvaluation(a.doubleEvaluation);
    setProctoring(a.proctoring ?? null);
    setModalOpen(true);
  };

  const addRound = (rt: RoundType) => {
    if (selectedRounds.includes(rt)) return;
    setSelectedRounds((prev) => [...prev, rt]);
  };

  const removeRound = (rt: RoundType) => {
    setSelectedRounds((prev) => prev.filter((r) => r !== rt));
  };

  const moveRound = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= selectedRounds.length) return;
    setSelectedRounds((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formBatchId) {
      pushToast('Please select a target batch', 'error');
      return;
    }
    if (mode === AssignmentMode.MULTI_ROUND && selectedRounds.length === 0) {
      pushToast('Please add at least one round to the assessment', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        mode,
        roundType: mode === AssignmentMode.SINGLE ? singleRound : undefined,
        rounds:
          mode === AssignmentMode.MULTI_ROUND
            ? selectedRounds
            : mode === AssignmentMode.FULL_MOCK
              ? [...SOLO_ROUNDS]
              : [singleRound],
        batchId: formBatchId,
        startWindow: new Date(startWindow).toISOString(),
        endWindow: new Date(endWindow).toISOString(),
        attemptLimit: Number(attemptLimit) || 1,
        doubleEvaluation,
        proctoring,
      };

      if (editing) {
        await adminAssessmentsService.update(editing.id, payload);
        pushToast('Assessment updated', 'success');
      } else {
        await adminAssessmentsService.create(payload);
        pushToast('Assessment created and published to batch', 'success');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save assessment', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminAssessmentsService.remove(deleteTarget.id);
      pushToast(`Deleted assessment "${deleteTarget.title}"`, 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete assessment', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const liveCount = displayedAssessments.filter(
    (a) => getWindowStatus(a.startWindow, a.endWindow).label === 'Live Now'
  ).length;
  const multiRoundCount = displayedAssessments.filter(
    (a) => a.mode === AssignmentMode.MULTI_ROUND || a.mode === AssignmentMode.FULL_MOCK
  ).length;
  const singleCount = displayedAssessments.filter(
    (a) => a.mode === AssignmentMode.SINGLE
  ).length;

  return (
    <AdminSidebarLayout
      title="Assessments Builder"
      subtitle="Create multi-round assessments, schedule test windows, and target specific batches"
    >
      <div className="space-y-6">
        {/* Metrics Row */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile
            label="Total Assessments"
            value={displayedAssessments.length}
            tone="teal"
            icon={<ClipboardCheck className="h-4 w-4" />}
          />
          <MetricTile
            label="Live Right Now"
            value={liveCount}
            tone="brand"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
          <MetricTile
            label="Multi-Round & Mock"
            value={multiRoundCount}
            tone="amber"
            icon={<Layers className="h-4 w-4" />}
          />
          <MetricTile
            label="Single-Round Tests"
            value={singleCount}
            icon={<CalendarClock className="h-4 w-4" />}
          />
        </div>

        {/* Filter & Action Toolbar */}
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              placeholder="Search assessment title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadData();
              }}
              className="w-56"
            />
            <Select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="w-40"
            >
              <option value="">All Modes</option>
              <option value={AssignmentMode.MULTI_ROUND}>Multi-Round</option>
              <option value={AssignmentMode.FULL_MOCK}>Full Mock</option>
              <option value={AssignmentMode.SINGLE}>Single Round</option>
            </Select>
            <Select
              value={filterOrgId}
              onChange={(e) => {
                setFilterOrgId(e.target.value);
                setFilterDeptId('');
                setFilterBatchId('');
              }}
              className="w-40"
            >
              <option value="">All Colleges</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.code})
                </option>
              ))}
            </Select>
            <Select
              value={filterDeptId}
              onChange={(e) => {
                setFilterDeptId(e.target.value);
                setFilterBatchId('');
              }}
              className="w-40"
            >
              <option value="">All Depts</option>
              {filterDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </Select>
            <Select
              value={filterBatchId}
              onChange={(e) => setFilterBatchId(e.target.value)}
              className="w-40"
            >
              <option value="">All Batches</option>
              {filterBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Button variant="outline" onClick={loadData}>
              Filter
            </Button>
          </div>

          <Button variant="secondary" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Create Assessment
          </Button>
        </Card>

        {/* Assessments Table */}
        <DataTable
          data={displayedAssessments}
          loading={loading}
          rowKey={(a) => a.id}
          emptyMessage="No assessments created yet. Click Create Assessment to build a multi-round drive."
          columns={[
            {
              key: 'title',
              header: 'Assessment',
              render: (a) => (
                <div>
                  <p className="font-semibold text-zinc-950 dark:text-white">{a.title}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Max {a.attemptLimit} attempt(s) {a.doubleEvaluation ? '· Double Eval' : ''}
                    {a.proctoring
                      ? a.proctoring.enabled
                        ? ` · Proctoring (${a.proctoring.maxViolations} max${a.proctoring.fullscreenRequired ? ' · FS' : ''}${a.proctoring.blockCopyPaste ? ' · No Copy' : ''})`
                        : ' · Proctoring Off'
                      : ' · Global Proctoring'}
                  </p>
                </div>
              ),
            },
            {
              key: 'batch',
              header: 'College / Batch',
              render: (a) => {
                const batch = batchMap.get(a.batchId);
                const org = batch ? orgMap.get(batch.orgId) : undefined;
                return (
                  <div className="text-xs">
                    <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                      {batch?.name ?? a.batchId}
                    </p>
                    {org && <p className="text-zinc-500">{org.code}</p>}
                  </div>
                );
              },
            },
            {
              key: 'rounds',
              header: 'Rounds Pipeline',
              render: (a) => {
                const list =
                  a.rounds && a.rounds.length > 0
                    ? a.rounds
                    : a.roundType
                      ? [a.roundType]
                      : [];
                return (
                  <div className="space-y-1">
                    <Badge tone={a.mode === AssignmentMode.SINGLE ? 'neutral' : 'info'}>
                      {a.mode}
                    </Badge>
                    {list.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                        {list.map((r, i) => {
                          const qCount = a.roundQuestionMap?.[String(r)]?.length ?? 0;
                          return (
                            <React.Fragment key={`${r}-${i}`}>
                              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-semibold dark:bg-zinc-800">
                                R{r}
                                {qCount > 0 ? `(${qCount}Q)` : ''}
                              </span>
                              {i < list.length - 1 && (
                                <ArrowRight className="h-3 w-3 text-zinc-400" />
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              },
            },
            {
              key: 'window',
              header: 'Schedule & Status',
              render: (a) => {
                const status = getWindowStatus(a.startWindow, a.endWindow);
                return (
                  <div className="space-y-1">
                    <Badge tone={status.tone}>{status.label}</Badge>
                    <p className="text-[11px] text-zinc-500">
                      {new Date(a.startWindow).toLocaleDateString()} →{' '}
                      {new Date(a.endWindow).toLocaleDateString()}
                    </p>
                  </div>
                );
              },
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (a) => (
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/assessments/${a.id}`}>
                    <Button size="sm" variant="secondary">
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Manage
                    </Button>
                  </Link>
                  <Button size="sm" variant="outline" onClick={() => openEditModal(a)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleteTarget(a)}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* Create / Edit Assessment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Assessment' : 'Create Multi-Round Assessment'}
        description="Configure target batch, ordered rounds sequence, and active test window."
        className="max-w-2xl"
      >
        <form onSubmit={handleSave} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          <FormField label="Assessment Title" htmlFor="asg-title" required>
            <Input
              id="asg-title"
              placeholder="e.g. Placement Drive 2026 — Aptitude + Technical + AI Coding"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </FormField>

          {/* Target Batch Cascading Selectors */}
          <div className="grid gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60 sm:grid-cols-3">
            <FormField label="College" htmlFor="asg-org">
              <Select
                id="asg-org"
                value={formOrgId}
                onChange={(e) => {
                  const orgId = e.target.value;
                  setFormOrgId(orgId);
                  setFormDeptId('');
                  const nextBatch = orgId
                    ? batches.find((b) => b.orgId === orgId)
                    : batches[0];
                  setFormBatchId(nextBatch?.id ?? '');
                }}
              >
                <option value="">All Colleges</option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.code})
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Department" htmlFor="asg-dept">
              <Select
                id="asg-dept"
                value={formDeptId}
                onChange={(e) => {
                  const deptId = e.target.value;
                  setFormDeptId(deptId);
                  const nextBatch = deptId
                    ? batches.find((b) => b.departmentId === deptId)
                    : batches.find((b) => !formOrgId || b.orgId === formOrgId);
                  setFormBatchId(nextBatch?.id ?? '');
                }}
              >
                <option value="">All Departments</option>
                {formDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Target Batch" htmlFor="asg-batch" required>
              <Select
                id="asg-batch"
                value={formBatchId}
                onChange={(e) => setFormBatchId(e.target.value)}
                required
              >
                <option value="">Select batch</option>
                {formBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.academicYear})
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          {/* Assessment Mode */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
              Assessment Format
            </label>
            <SegmentedControl
              value={mode}
              onChange={(m) => setMode(m)}
              options={[
                { value: AssignmentMode.MULTI_ROUND, label: 'Multi-Round Builder' },
                { value: AssignmentMode.FULL_MOCK, label: 'Full Mock (All Rounds)' },
                { value: AssignmentMode.SINGLE, label: 'Single Round' },
              ]}
            />
          </div>

          {/* Multi-Round Interactive Builder */}
          {mode === AssignmentMode.MULTI_ROUND && (
            <div className="space-y-3 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-zinc-900 dark:text-white">
                    Add Rounds to Assessment ({selectedRounds.length} selected)
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Click to add rounds, then reorder their exact sequence below. (Live GD slots
                    use GD Management.)
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedRounds([...SOLO_ROUNDS])}
                >
                  Add All 5 Automated Rounds
                </Button>
              </div>

              {/* Add Round Buttons */}
              <div className="flex flex-wrap gap-1.5">
                {SOLO_ROUNDS.map((rt) => {
                  const added = selectedRounds.includes(rt);
                  return (
                    <button
                      key={rt}
                      type="button"
                      disabled={added}
                      onClick={() => addRound(rt)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        added
                          ? 'border-teal-500/40 bg-teal-50 text-teal-700 opacity-65 dark:bg-teal-950/40 dark:text-teal-300'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:border-teal-500 hover:text-teal-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
                      }`}
                    >
                      <Plus className="h-3 w-3" />
                      R{rt} · {ROUND_LABELS[rt]}
                    </button>
                  );
                })}
              </div>

              {/* Ordered Pipeline List */}
              {selectedRounds.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500 dark:border-zinc-700">
                  No rounds added yet. Select one or more rounds above.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {selectedRounds.map((rt, idx) => (
                    <div
                      key={rt}
                      className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-teal-600 font-mono text-[11px] font-bold text-white">
                          {idx + 1}
                        </span>
                        <span className="font-semibold text-zinc-900 dark:text-white">
                          Round {rt}: {ROUND_LABELS[rt]}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveRound(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move round up"
                          className="rounded p-1 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveRound(idx, 1)}
                          disabled={idx === selectedRounds.length - 1}
                          aria-label="Move round down"
                          className="rounded p-1 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRound(rt)}
                          aria-label="Remove round"
                          className="rounded p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === AssignmentMode.SINGLE && (
            <FormField label="Select Round" htmlFor="asg-single-round">
              <Select
                id="asg-single-round"
                value={String(singleRound)}
                onChange={(e) => setSingleRound(Number(e.target.value) as RoundType)}
              >
                {SOLO_ROUNDS.map((rt) => (
                  <option key={rt} value={rt}>
                    Round {rt}: {ROUND_LABELS[rt]}
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          {mode === AssignmentMode.FULL_MOCK && (
            <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-3 text-xs text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/30 dark:text-teal-300">
              Runs all enabled automated rounds (R1, R3, R4, R5, R6) according to your global Round
              Config sequence and Full-Mock weightage rules.
            </div>
          )}

          {/* Timing & Attempt Rules */}
          <div className="grid gap-3 sm:grid-cols-2">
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

          <div className="grid items-center gap-3 sm:grid-cols-2">
            <FormField label="Attempt Limit" htmlFor="asg-limit" required>
              <Input
                id="asg-limit"
                type="number"
                min={1}
                max={20}
                value={attemptLimit}
                onChange={(e) => setAttemptLimit(e.target.value)}
                required
              />
            </FormField>

            <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200/90 px-3 py-2.5 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={doubleEvaluation}
                onChange={(e) => setDoubleEvaluation(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-600"
              />
              Require Double Evaluation (R1 Speaking/Writing)
            </label>
          </div>

          <AssessmentProctoringForm value={proctoring} onChange={setProctoring} compact />

          <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary" loading={saving}>
              {editing ? 'Save Assessment' : 'Publish Assessment'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Assessment"
        description="Remove this scheduled assessment from the batch?"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-zinc-950 dark:text-white">
                {deleteTarget.title}
              </span>
              ? Existing completed attempts stay in history, but students will no longer see this
              assignment.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" loading={deleting} onClick={handleConfirmDelete}>
                Delete Assessment
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AdminSidebarLayout>
  );
}
