'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckSquare, Copy, KeyRound, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { BatchDTO, GDSessionDTO, GDSessionStatus, QuestionDTO } from '@mock/types';
import { Badge, Button, DataTable, FormField, Input, Modal, Select, useToast } from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { facultyBatchService } from '@/services/faculty.service';
import { gdService } from '@/services/gd.service';

export default function FacultyGDPage() {
  const { pushToast } = useToast();
  const [sessions, setSessions] = useState<GDSessionDTO[]>([]);
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [topics, setTopics] = useState<QuestionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GDSessionDTO | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<GDSessionDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [title, setTitle] = useState('');
  const [batchId, setBatchId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [sessionCode, setSessionCode] = useState('');
  const [openJoinByCode, setOpenJoinByCode] = useState(true);
  const [groupSize, setGroupSize] = useState('6');
  const [status, setStatus] = useState<GDSessionStatus>(GDSessionStatus.SCHEDULED);
  const [peerFeedbackEnabled, setPeerFeedbackEnabled] = useState(true);
  const [recordingEnabled, setRecordingEnabled] = useState(false);

  const [batchStudents, setBatchStudents] = useState<
    Array<{ id: string; name: string; email: string; rollNumber?: string }>
  >([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sList, bList, tList] = await Promise.all([
        gdService.listFacultySessions(),
        facultyBatchService.listBatches(),
        gdService.listTopics(),
      ]);
      setSessions(sList);
      setBatches(bList);
      setTopics(tList);
      if (bList[0] && !batchId) setBatchId(bList[0].id);
      if (tList[0] && !topicId) setTopicId(tList[0].id);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load GD sessions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!modalOpen || !batchId) {
      setBatchStudents([]);
      return;
    }
    let active = true;
    setLoadingStudents(true);
    gdService
      .listBatchStudents(batchId)
      .then((list) => {
        if (active) setBatchStudents(list);
      })
      .catch(() => {
        if (active) setBatchStudents([]);
      })
      .finally(() => {
        if (active) setLoadingStudents(false);
      });
    return () => {
      active = false;
    };
  }, [modalOpen, batchId]);

  const maxParticipantsLimit = editing?.maxParticipants ?? 8;

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= maxParticipantsLimit) {
        pushToast(`Room capacity limit is ${maxParticipantsLimit} students`, 'error');
        return prev;
      }
      return [...prev, id];
    });
  };

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setBatchId(batches[0]?.id ?? '');
    setTopicId(topics[0]?.id ?? '');
    setSessionCode('');
    setOpenJoinByCode(true);
    setGroupSize('6');
    setStatus(GDSessionStatus.SCHEDULED);
    setPeerFeedbackEnabled(true);
    setRecordingEnabled(false);
    setSelectedStudentIds([]);
    setModalOpen(true);
  };

  const openEdit = (s: GDSessionDTO) => {
    setEditing(s);
    setTitle(s.title);
    setBatchId(s.batchId);
    setTopicId(s.topicId);
    setSessionCode(s.sessionCode);
    setStatus(s.status);
    setPeerFeedbackEnabled(s.peerFeedbackEnabled);
    setRecordingEnabled(s.recordingEnabled);
    setSelectedStudentIds(s.participantIds ?? []);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedStudentIds.length > maxParticipantsLimit) {
      pushToast(`Cannot assign more than ${maxParticipantsLimit} students`, 'error');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await gdService.updateSession(editing.id, {
          title: title.trim(),
          batchId,
          topicId,
          sessionCode: sessionCode.trim() ? sessionCode.trim().toUpperCase() : undefined,
          participantIds: selectedStudentIds,
          status,
          peerFeedbackEnabled,
          recordingEnabled,
        });
        pushToast(`Updated GD session "${title.trim()}"`, 'success');
      } else {
        const created = await gdService.createSession({
          title: title.trim(),
          batchId,
          topicId,
          sessionCode: sessionCode.trim() ? sessionCode.trim().toUpperCase() : undefined,
          openJoinByCode,
          participantIds: selectedStudentIds.length > 0 ? selectedStudentIds : undefined,
          randomGroupSize:
            selectedStudentIds.length === 0 && !openJoinByCode ? Number(groupSize) : undefined,
          peerFeedbackEnabled,
          recordingEnabled,
        });
        pushToast(`GD session created! Session Code: ${created.sessionCode}`, 'success');
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save GD session', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await gdService.deleteSession(deleteTarget.id);
      pushToast(`Deleted GD session "${deleteTarget.title}"`, 'success');
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete GD session', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      pushToast(`Copied code ${code}`, 'success');
    } catch {
      pushToast(`Session code: ${code}`, 'info');
    }
  };

  return (
    <PortalShellLayout
      title="Group Discussions (Round 2)"
      subtitle="Schedule LiveKit GD rooms, assign students, monitor live & record private notes"
    >
      <div className="space-y-5">
        <div className="flex justify-end">
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Schedule GD Session
          </Button>
        </div>

        <DataTable
          data={sessions}
          loading={loading}
          rowKey={(s) => s.id}
          emptyMessage="No GD sessions assigned or scheduled yet."
          columns={[
            {
              key: 'title',
              header: 'Session',
              render: (s) => (
                <span className="font-semibold text-zinc-950 dark:text-white">{s.title}</span>
              ),
            },
            {
              key: 'code',
              header: 'Session Code',
              render: (s) => (
                <button
                  type="button"
                  onClick={() => copyCode(s.sessionCode)}
                  title="Copy session code"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-bold text-zinc-800 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  <KeyRound className="h-3 w-3 text-blue-500" />
                  <span>{s.sessionCode}</span>
                  <Copy className="h-3 w-3 opacity-60" />
                </button>
              ),
            },
            { key: 'topic', header: 'Topic', render: (s) => s.topicTitle },
            {
              key: 'size',
              header: 'Participants',
              render: (s) => (
                <span className="font-mono text-xs font-semibold">
                  {s.participantIds.length} / {s.maxParticipants ?? 8}
                </span>
              ),
            },
            { key: 'status', header: 'Phase', render: (s) => <Badge tone="info">{s.status}</Badge> },
            {
              key: 'actions',
              header: 'Actions',
              render: (s) => (
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/faculty/gd/${s.id}`}>
                    <Button size="sm" variant="secondary">
                      Open Observer Room
                    </Button>
                  </Link>
                  <Button size="sm" variant="outline" onClick={() => openEdit(s)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleteTarget(s)}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit GD Session' : 'Create GD Session'}
        description={
          editing
            ? `Update room details or assign up to ${maxParticipantsLimit} students.`
            : 'Generates a unique Session Code and lets you pre-assign students.'
        }
        className="max-w-2xl"
      >
        <form onSubmit={handleSave} className="flex max-h-[80vh] flex-col">
          <div className="flex-1 space-y-3.5 overflow-y-auto pr-1">
            <FormField label="Session Title" htmlFor="gd-t" required>
              <Input
                id="gd-t"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="CSE Batch A — Mock GD #1"
                required
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Batch" htmlFor="gd-b" required>
                <Select
                  id="gd-b"
                  value={batchId}
                  onChange={(e) => {
                    setBatchId(e.target.value);
                    setSelectedStudentIds([]);
                  }}
                  required
                >
                  <option value="">Select batch</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.studentCount ?? 0} students)
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Assigned GD Topic" htmlFor="gd-top" required>
                <Select id="gd-top" value={topicId} onChange={(e) => setTopicId(e.target.value)} required>
                  <option value="">Select topic</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>

            <FormField
              label={editing ? 'Session Code' : 'Session Code (Optional)'}
              htmlFor="gd-code"
              hint="Share this code with students to join the GD room."
            >
              <Input
                id="gd-code"
                value={sessionCode}
                onChange={(e) => setSessionCode(e.target.value.toUpperCase())}
                placeholder="Auto-generated if empty"
                required={Boolean(editing)}
                className="font-mono uppercase"
              />
            </FormField>

            {/* Assign Students */}
            <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-white">
                  <Users className="h-3.5 w-3.5 text-blue-600" />
                  Assign Students ({selectedStudentIds.length} / {maxParticipantsLimit})
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedStudentIds(
                        batchStudents.slice(0, maxParticipantsLimit).map((s) => s.id)
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    <CheckSquare className="h-3 w-3" />
                    Select First {Math.min(maxParticipantsLimit, batchStudents.length)}
                  </button>
                  {selectedStudentIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedStudentIds([])}
                      className="text-[11px] font-semibold text-zinc-500 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {loadingStudents ? (
                <p className="text-xs text-zinc-500">Loading batch students...</p>
              ) : batchStudents.length === 0 ? (
                <p className="text-xs text-zinc-500">No students found in selected batch.</p>
              ) : (
                <div className="grid max-h-40 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {batchStudents.map((st) => {
                    const checked = selectedStudentIds.includes(st.id);
                    return (
                      <label
                        key={st.id}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                          checked
                            ? 'border-blue-500 bg-blue-50/80 text-zinc-950 dark:border-blue-500/70 dark:bg-blue-950/40 dark:text-white'
                            : 'border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleStudent(st.id)}
                          className="h-3.5 w-3.5 accent-blue-600"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{st.name}</p>
                          <p className="truncate text-[10px] text-zinc-500">
                            {st.rollNumber ? `${st.rollNumber} · ` : ''}
                            {st.email}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {editing ? (
              <FormField label="Phase" htmlFor="gd-st">
                <Select
                  id="gd-st"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as GDSessionStatus)}
                >
                  {Object.values(GDSessionStatus).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </Select>
              </FormField>
            ) : (
              <>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-medium dark:border-zinc-800">
                  <input
                    type="checkbox"
                    checked={openJoinByCode}
                    onChange={(e) => setOpenJoinByCode(e.target.checked)}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                  Allow students to join open slots via Session Code (up to {maxParticipantsLimit})
                </label>

                {!openJoinByCode && selectedStudentIds.length === 0 && (
                  <FormField label="Random Group Size (4–8)" htmlFor="gd-sz">
                    <Input
                      id="gd-sz"
                      type="number"
                      min={4}
                      max={8}
                      value={groupSize}
                      onChange={(e) => setGroupSize(e.target.value)}
                    />
                  </FormField>
                )}
              </>
            )}

            <div className="flex gap-4 pt-1 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={peerFeedbackEnabled}
                  onChange={(e) => setPeerFeedbackEnabled(e.target.checked)}
                />
                Anonymous Peer Feedback
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={recordingEnabled}
                  onChange={(e) => setRecordingEnabled(e.target.checked)}
                />
                Record Session
              </label>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Changes' : 'Create GD Session'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete GD Session"
        description="Remove this GD session permanently?"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Delete{' '}
              <span className="font-semibold text-zinc-950 dark:text-white">
                {deleteTarget.title}
              </span>{' '}
              (<span className="font-mono text-xs">{deleteTarget.sessionCode}</span>)? This action
              cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" loading={deleting} onClick={handleConfirmDelete}>
                Delete Session
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </PortalShellLayout>
  );
}
