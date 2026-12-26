'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FileAudio, ImageIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  BatchDTO,
  DepartmentDTO,
  DifficultyLevel,
  OrganizationDTO,
  QuestionDTO,
  ROUND_LABELS,
  RoundType,
} from '@mock/types';
import { Badge, Button, Card, DataTable, FormField, Input, Modal, Select, useToast } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import {
  CascadingScopeFields,
  ScopeValue,
} from '@/components/organisms/questions/CascadingScopeFields';
import { QuestionFormModal } from '@/components/organisms/questions/QuestionFormModal';
import { orgsService } from '@/services/orgs.service';
import { questionsService } from '@/services/questions.service';

export default function QuestionsPage() {
  const { pushToast } = useToast();
  const [questions, setQuestions] = useState<QuestionDTO[]>([]);
  const [orgs, setOrgs] = useState<OrganizationDTO[]>([]);
  const [departments, setDepartments] = useState<DepartmentDTO[]>([]);
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [roundFilter, setRoundFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [filterOrgId, setFilterOrgId] = useState('');
  const [filterDeptId, setFilterDeptId] = useState('');
  const [filterBatchId, setFilterBatchId] = useState('');
  const [search, setSearch] = useState('');

  // Modals
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionDTO | null>(null);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<QuestionDTO[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    'roundType,subType,title,prompt,difficulty,section,optionA,optionB,optionC,optionD,correctOptionIndex,marks\n'
  );
  const [importScope, setImportScope] = useState<ScopeValue>({
    orgId: '',
    departmentId: '',
    batchId: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<QuestionDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadQuestions = async () => {
    setLoading(true);
    try {
      const [qRes, oRes, dRes, bRes] = await Promise.all([
        questionsService.list({
          roundType: roundFilter ? Number(roundFilter) : undefined,
          difficulty: difficultyFilter || undefined,
          orgId: filterOrgId || undefined,
          departmentId: filterDeptId || undefined,
          batchId: filterBatchId || undefined,
          search: search.trim() || undefined,
        }),
        orgsService.listOrganizations(),
        orgsService.listDepartments(),
        orgsService.listBatches(),
      ]);
      setQuestions(qRes.data);
      setOrgs(oRes);
      setDepartments(dRes);
      setBatches(bRes);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load questions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestions();
  }, [roundFilter, difficultyFilter, filterOrgId, filterDeptId, filterBatchId]);

  const orgMap = useMemo(() => new Map(orgs.map((o) => [o.id, o.code])), [orgs]);
  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d.code])), [departments]);
  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b.name])), [batches]);

  const filterDepartments = useMemo(
    () => (filterOrgId ? departments.filter((d) => d.orgId === filterOrgId) : departments),
    [departments, filterOrgId]
  );

  const filterBatches = useMemo(() => {
    if (filterDeptId) return batches.filter((b) => b.departmentId === filterDeptId);
    if (filterOrgId) return batches.filter((b) => b.orgId === filterOrgId);
    return batches;
  }, [batches, filterOrgId, filterDeptId]);

  const hasActiveFilters = Boolean(
    search.trim() ||
      roundFilter ||
      difficultyFilter ||
      filterOrgId ||
      filterDeptId ||
      filterBatchId
  );

  const resetFilters = () => {
    setSearch('');
    setRoundFilter('');
    setDifficultyFilter('');
    setFilterOrgId('');
    setFilterDeptId('');
    setFilterBatchId('');
  };

  const openCreate = () => {
    setEditingQuestion(null);
    setEditorOpen(true);
  };

  const openEdit = (q: QuestionDTO) => {
    setEditingQuestion(q);
    setEditorOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await questionsService.remove(deleteTarget.id);
      pushToast(`Deleted question "${deleteTarget.title}"`, 'success');
      setDeleteTarget(null);
      await loadQuestions();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete question', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const openVersions = async (q: QuestionDTO) => {
    try {
      const list = await questionsService.getVersions(q.questionGroupId);
      setVersions(list);
      setVersionsOpen(true);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load version history', 'error');
    }
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await questionsService.importCsv(csvText, importScope);
      pushToast(
        `Imported ${res.importedCount} questions (${res.failedRows.length} failed)`,
        'success'
      );
      setImportOpen(false);
      await loadQuestions();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'CSV import failed', 'error');
    }
  };

  const defaultRound: RoundType = roundFilter
    ? (Number(roundFilter) as RoundType)
    : RoundType.TECHNICAL;

  const defaultScope: ScopeValue = useMemo(
    () => ({
      orgId: filterOrgId || '',
      departmentId: filterDeptId || '',
      batchId: filterBatchId || '',
    }),
    [filterOrgId, filterDeptId, filterBatchId]
  );

  return (
    <AdminSidebarLayout
      title="Question Bank Manager"
      subtitle="Round-based, college/department/batch-scoped question authoring across all 6 rounds"
    >
      <div className="space-y-5">
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              placeholder="Search title, topic..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadQuestions();
              }}
              className="w-52"
            />
            <Select
              value={roundFilter}
              onChange={(e) => setRoundFilter(e.target.value)}
              className="w-44"
            >
              <option value="">All Rounds</option>
              {(Object.values(RoundType).filter((v) => typeof v === 'number') as RoundType[]).map(
                (r) => (
                  <option key={r} value={r}>
                    R{r}: {ROUND_LABELS[r]}
                  </option>
                )
              )}
            </Select>
            <Select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="w-36"
            >
              <option value="">All Difficulty</option>
              {Object.values(DifficultyLevel).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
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
            <Button variant="outline" onClick={loadQuestions}>
              Filter
            </Button>
            {hasActiveFilters && (
              <Button variant="ghost" onClick={resetFilters}>
                Reset
              </Button>
            )}
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              CSV Import
            </Button>
            <Button variant="secondary" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New Question
            </Button>
          </div>
        </Card>

        <DataTable
          data={questions}
          loading={loading}
          rowKey={(q) => q.id}
          emptyMessage="No questions matched the selected filters."
          columns={[
            {
              key: 'title',
              header: 'Question',
              render: (q) => (
                <div className="space-y-1">
                  <p className="font-semibold text-zinc-950 dark:text-white">{q.title}</p>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
                    <span>
                      R{q.roundType} · {q.subType}
                      {q.section ? ` · ${q.section}` : ''}
                    </span>
                    {q.audioAssetId && (
                      <Badge tone="info" className="gap-1">
                        <FileAudio className="h-3 w-3" />
                        Audio
                      </Badge>
                    )}
                    {q.imageAssetId && (
                      <Badge tone="info" className="gap-1">
                        <ImageIcon className="h-3 w-3" />
                        Image
                      </Badge>
                    )}
                    {(q.subQuestions?.length ?? 0) > 0 && (
                      <Badge tone="neutral">{q.subQuestions!.length} sub-Q</Badge>
                    )}
                    {(q.sampleCases?.length ?? 0) + (q.hiddenCases?.length ?? 0) > 0 && (
                      <Badge tone="neutral">
                        {(q.sampleCases?.length ?? 0) + (q.hiddenCases?.length ?? 0)} cases
                      </Badge>
                    )}
                  </div>
                </div>
              ),
            },
            {
              key: 'scope',
              header: 'College / Dept / Batch',
              render: (q) => {
                const orgLabel = q.orgId ? orgMap.get(q.orgId) : undefined;
                const deptLabel = q.departmentId ? deptMap.get(q.departmentId) : undefined;
                const batchLabel = q.batchId ? batchMap.get(q.batchId) : undefined;
                if (!orgLabel && !deptLabel && !batchLabel) {
                  return <Badge tone="neutral">Global</Badge>;
                }
                return (
                  <span className="font-mono text-xs text-zinc-700 dark:text-zinc-300">
                    {[orgLabel, deptLabel, batchLabel].filter(Boolean).join(' · ')}
                  </span>
                );
              },
            },
            {
              key: 'difficulty',
              header: 'Difficulty',
              render: (q) => (
                <Badge
                  tone={
                    q.difficulty === DifficultyLevel.HARD
                      ? 'danger'
                      : q.difficulty === DifficultyLevel.MEDIUM
                        ? 'warning'
                        : 'success'
                  }
                >
                  {q.difficulty}
                </Badge>
              ),
            },
            {
              key: 'version',
              header: 'Version',
              render: (q) => <Badge tone="info">v{q.version}</Badge>,
            },
            {
              key: 'marks',
              header: 'Marks',
              render: (q) => (
                <span className="font-mono text-xs">
                  {q.marks} (-{q.negativeMarks})
                </span>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (q) => (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => openEdit(q)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => openVersions(q)}>
                    History
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleteTarget(q)}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* Round-Driven Create / Edit Question Modal */}
      <QuestionFormModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        editingQuestion={editingQuestion}
        defaultRound={defaultRound}
        defaultScope={defaultScope}
        orgs={orgs}
        departments={departments}
        batches={batches}
        onSaved={loadQuestions}
      />

      {/* Version History Modal */}
      <Modal
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        title="Question Version History"
      >
        <div className="space-y-2">
          {versions.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-800"
            >
              <div>
                <span className="font-semibold">v{v.version}</span> — {v.title}
                <p className="text-xs text-zinc-500">{new Date(v.createdAt).toLocaleString()}</p>
              </div>
              <Badge tone={v.isLatest ? 'success' : 'neutral'}>
                {v.isLatest ? 'Latest' : 'Archived'}
              </Badge>
            </div>
          ))}
        </div>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Questions via CSV"
        className="max-w-2xl"
      >
        <form onSubmit={handleCsvImport} className="space-y-3.5">
          <CascadingScopeFields
            idPrefix="q-csv-scope"
            orgs={orgs}
            departments={departments}
            batches={batches}
            value={importScope}
            onChange={setImportScope}
          />
          <FormField label="CSV Payload" htmlFor="q-csv">
            <textarea
              id="q-csv"
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-white p-2 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary">
              Import
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Question"
        description="Remove this question and its version history?"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-zinc-950 dark:text-white">
                {deleteTarget.title}
              </span>
              ? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" loading={deleting} onClick={handleConfirmDelete}>
                Delete Question
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AdminSidebarLayout>
  );
}
