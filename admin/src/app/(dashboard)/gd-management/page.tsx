'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Eye,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  BatchDTO,
  GDSessionDTO,
  GDSessionStatus,
  QuestionDTO,
} from '@mock/types';
import { Badge, Button, Card, DataTable, FormField, Input, Modal, Select, useToast } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import {
  adminGdService,
  BatchStudentOption,
  FacultyMonitorOption,
} from '@/services/gd.service';
import { orgsService } from '@/services/orgs.service';

export default function AdminGDManagementPage() {
  const { pushToast } = useToast();
  const [sessions, setSessions] = useState<GDSessionDTO[]>([]);
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [topics, setTopics] = useState<QuestionDTO[]>([]);
  const [facultyList, setFacultyList] = useState<FacultyMonitorOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Create / Edit GD Session modal
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<GDSessionDTO | null>(null);
  const [savingSession, setSavingSession] = useState(false);
  const [sessTitle, setSessTitle] = useState('');
  const [sessBatchId, setSessBatchId] = useState('');
  const [sessTopicId, setSessTopicId] = useState('');
  const [sessCode, setSessCode] = useState('');
  const [sessMaxParticipants, setSessMaxParticipants] = useState('8');
  const [sessPrepSeconds, setSessPrepSeconds] = useState('120');
  const [sessDiscussSeconds, setSessDiscussSeconds] = useState('600');
  const [sessStatus, setSessStatus] = useState<GDSessionStatus>(GDSessionStatus.SCHEDULED);
  const [openJoinByCode, setOpenJoinByCode] = useState(true);
  const [sessPeerFeedback, setSessPeerFeedback] = useState(true);
  const [sessRecording, setSessRecording] = useState(false);

  // Assigned Faculty & Students
  const [selectedFacultyIds, setSelectedFacultyIds] = useState<string[]>([]);
  const [batchStudents, setBatchStudents] = useState<BatchStudentOption[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Inspect Private Notes & Marks Modal
  const [inspectSession, setInspectSession] = useState<GDSessionDTO | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<GDSessionDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sess, b, t, fac] = await Promise.all([
        adminGdService.listSessions(),
        orgsService.listBatches(),
        adminGdService.listTopics(),
        adminGdService.listFacultyOptions(),
      ]);
      setSessions(sess);
      setBatches(b);
      setTopics(t);
      setFacultyList(fac);
      if (inspectSession) {
        const refreshed = sess.find((s) => s.id === inspectSession.id);
        if (refreshed) setInspectSession(refreshed);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load GD management', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!sessionModalOpen || !sessBatchId) {
      setBatchStudents([]);
      return;
    }
    let active = true;
    setLoadingStudents(true);
    adminGdService
      .listBatchStudents(sessBatchId)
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
  }, [sessionModalOpen, sessBatchId]);

  const openCreateModal = () => {
    setEditingSession(null);
    setSessTitle('');
    const firstBatchId = batches[0]?.id ?? '';
    setSessBatchId(firstBatchId);
    setSessTopicId(topics[0]?.id ?? '');
    setSessCode('');
    setSessMaxParticipants('8');
    setSessPrepSeconds('120');
    setSessDiscussSeconds('600');
    setSessStatus(GDSessionStatus.SCHEDULED);
    setOpenJoinByCode(true);
    setSessPeerFeedback(true);
    setSessRecording(false);
    setSelectedFacultyIds(facultyList[0] ? [facultyList[0].id] : []);
    setSelectedStudentIds([]);
    setSessionModalOpen(true);
  };

  const openEditModal = (s: GDSessionDTO) => {
    setEditingSession(s);
    setSessTitle(s.title);
    setSessBatchId(s.batchId);
    setSessTopicId(s.topicId);
    setSessCode(s.sessionCode);
    setSessMaxParticipants(String(s.maxParticipants ?? 8));
    setSessPrepSeconds(String(s.prepSeconds));
    setSessDiscussSeconds(String(s.discussSeconds));
    setSessStatus(s.status);
    setSessPeerFeedback(s.peerFeedbackEnabled);
    setSessRecording(s.recordingEnabled);
    setSelectedFacultyIds(s.facultyIds ?? []);
    setSelectedStudentIds(s.participantIds ?? []);
    setSessionModalOpen(true);
  };

  const maxLimit = Math.min(20, Math.max(2, Number(sessMaxParticipants) || 8));

  const toggleFaculty = (id: string) => {
    setSelectedFacultyIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= maxLimit) {
        pushToast(`Room size limit is ${maxLimit} students`, 'error');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedStudentIds.length > maxLimit) {
      pushToast(`Selected students (${selectedStudentIds.length}) exceed room size (${maxLimit})`, 'error');
      return;
    }

    setSavingSession(true);
    try {
      if (editingSession) {
        await adminGdService.updateSession(editingSession.id, {
          title: sessTitle.trim(),
          batchId: sessBatchId,
          topicId: sessTopicId,
          sessionCode: sessCode.trim() ? sessCode.trim().toUpperCase() : undefined,
          maxParticipants: maxLimit,
          facultyIds: selectedFacultyIds,
          participantIds: selectedStudentIds,
          prepSeconds: Number(sessPrepSeconds) || 120,
          discussSeconds: Number(sessDiscussSeconds) || 600,
          status: sessStatus,
          peerFeedbackEnabled: sessPeerFeedback,
          recordingEnabled: sessRecording,
        });
        pushToast(`Updated GD session "${sessTitle.trim()}"`, 'success');
      } else {
        const created = await adminGdService.createSession({
          title: sessTitle.trim(),
          batchId: sessBatchId,
          topicId: sessTopicId,
          sessionCode: sessCode.trim() ? sessCode.trim().toUpperCase() : undefined,
          maxParticipants: maxLimit,
          facultyIds: selectedFacultyIds,
          participantIds: selectedStudentIds,
          openJoinByCode,
          prepSeconds: Number(sessPrepSeconds) || 120,
          discussSeconds: Number(sessDiscussSeconds) || 600,
          peerFeedbackEnabled: sessPeerFeedback,
          recordingEnabled: sessRecording,
        });
        pushToast(`GD session created! Code: ${created.sessionCode}`, 'success');
      }
      setSessionModalOpen(false);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save GD session', 'error');
    } finally {
      setSavingSession(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminGdService.deleteSession(deleteTarget.id);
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
    <AdminSidebarLayout
      title="GD Management (Round 2)"
      subtitle="Create GD rooms, assign faculty monitors & students, configure room size, and review faculty notes & marks"
    >
      <div className="space-y-5">
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
              Group Discussion Sessions ({sessions.length})
            </h2>
            <p className="text-xs text-zinc-500">
              Assign faculty observers, set attendance capacity, allocate students, and inspect private notes & individual marks.
            </p>
          </div>
          <Button variant="secondary" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Create GD Session
          </Button>
        </Card>

        <DataTable
          data={sessions}
          loading={loading}
          rowKey={(s) => s.id}
          emptyMessage="No GD sessions scheduled yet. Click Create GD Session to configure a room."
          columns={[
            {
              key: 'title',
              header: 'Session',
              render: (s) => (
                <div>
                  <p className="font-semibold text-zinc-950 dark:text-white">{s.title}</p>
                  <p className="text-xs text-zinc-500">{s.topicTitle}</p>
                </div>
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-bold text-zinc-800 transition-colors hover:border-teal-400 hover:text-teal-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  <KeyRound className="h-3 w-3 text-teal-500" />
                  <span>{s.sessionCode}</span>
                  <Copy className="h-3 w-3 opacity-60" />
                </button>
              ),
            },
            {
              key: 'faculty',
              header: 'Faculty Monitors',
              render: (s) => {
                const monitors = s.facultyMonitors ?? [];
                if (monitors.length === 0) {
                  return <Badge tone="warning">Unassigned</Badge>;
                }
                return (
                  <div className="flex flex-wrap gap-1">
                    {monitors.map((f) => (
                      <Badge key={f.id} tone="info">
                        {f.name}
                      </Badge>
                    ))}
                  </div>
                );
              },
            },
            {
              key: 'size',
              header: 'Students / Size',
              render: (s) => (
                <span className="font-mono text-xs font-semibold">
                  {s.participantIds.length} / {s.maxParticipants ?? 8}
                </span>
              ),
            },
            {
              key: 'notesMarks',
              header: 'Marks & Notes',
              render: (s) => (
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={s.facultyEvaluations.length > 0 ? 'success' : 'neutral'}>
                    {s.facultyEvaluations.length} scored
                  </Badge>
                  <Badge tone={(s.privateNotes?.length ?? 0) > 0 ? 'warning' : 'neutral'}>
                    {s.privateNotes?.length ?? 0} notes
                  </Badge>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (s) => <Badge tone="success">{s.status}</Badge>,
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (s) => (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setInspectSession(s)}>
                    <Eye className="h-3.5 w-3.5" />
                    Notes & Marks
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openEditModal(s)}>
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

      {/* Create / Edit GD Session Modal */}
      <Modal
        open={sessionModalOpen}
        onClose={() => setSessionModalOpen(false)}
        title={editingSession ? 'Edit GD Session' : 'Create GD Session'}
        description="Assign faculty monitors, set attendee capacity, select students, and configure timers."
        className="max-w-2xl"
      >
        <form onSubmit={handleSaveSession} className="flex max-h-[80vh] flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto pr-1">
            <FormField label="Session Title" htmlFor="adm-gd-title" required>
              <Input
                id="adm-gd-title"
                value={sessTitle}
                onChange={(e) => setSessTitle(e.target.value)}
                placeholder="Placement GD Drive #1"
                required
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Batch" htmlFor="adm-gd-batch" required>
                <Select
                  id="adm-gd-batch"
                  value={sessBatchId}
                  onChange={(e) => {
                    setSessBatchId(e.target.value);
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

              <FormField label="GD Topic" htmlFor="adm-gd-topic" required>
                <Select
                  id="adm-gd-topic"
                  value={sessTopicId}
                  onChange={(e) => setSessTopicId(e.target.value)}
                  required
                >
                  <option value="">Select topic</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <FormField label="GD Room Size (Max)" htmlFor="adm-gd-size">
                <Input
                  id="adm-gd-size"
                  type="number"
                  min={2}
                  max={20}
                  value={sessMaxParticipants}
                  onChange={(e) => setSessMaxParticipants(e.target.value)}
                />
              </FormField>
              <FormField label="Session Code" htmlFor="adm-gd-code">
                <Input
                  id="adm-gd-code"
                  value={sessCode}
                  onChange={(e) => setSessCode(e.target.value.toUpperCase())}
                  placeholder="Auto if empty"
                  required={Boolean(editingSession)}
                  className="font-mono uppercase"
                />
              </FormField>
              <FormField label="Prep (sec)" htmlFor="adm-gd-prep">
                <Input
                  id="adm-gd-prep"
                  type="number"
                  min={15}
                  max={900}
                  value={sessPrepSeconds}
                  onChange={(e) => setSessPrepSeconds(e.target.value)}
                />
              </FormField>
              <FormField label="Discussion (sec)" htmlFor="adm-gd-disc">
                <Input
                  id="adm-gd-disc"
                  type="number"
                  min={60}
                  max={3600}
                  value={sessDiscussSeconds}
                  onChange={(e) => setSessDiscussSeconds(e.target.value)}
                />
              </FormField>
            </div>

            {/* Assign Faculty Monitors */}
            <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-white">
                  <UserCheck className="h-3.5 w-3.5 text-teal-600" />
                  Assign Faculty to Monitor ({selectedFacultyIds.length} selected)
                </span>
              </div>
              {facultyList.length === 0 ? (
                <p className="text-xs text-zinc-500">No active faculty accounts found.</p>
              ) : (
                <div className="grid max-h-36 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {facultyList.map((f) => {
                    const checked = selectedFacultyIds.includes(f.id);
                    return (
                      <label
                        key={f.id}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                          checked
                            ? 'border-teal-500 bg-teal-50/80 text-zinc-950 dark:border-teal-500/70 dark:bg-teal-950/40 dark:text-white'
                            : 'border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFaculty(f.id)}
                          className="h-3.5 w-3.5 accent-teal-600"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{f.name}</p>
                          <p className="truncate text-[10px] text-zinc-500">{f.email}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Assign Students */}
            <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-white">
                  <Users className="h-3.5 w-3.5 text-blue-600" />
                  Assign Students to GD ({selectedStudentIds.length} / {maxLimit})
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedStudentIds(batchStudents.slice(0, maxLimit).map((s) => s.id))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 hover:underline dark:text-teal-400"
                  >
                    <CheckSquare className="h-3 w-3" />
                    Select First {Math.min(maxLimit, batchStudents.length)}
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
                <p className="text-xs text-zinc-500">Loading students...</p>
              ) : batchStudents.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No students in selected batch yet.
                </p>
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

              {!editingSession && (
                <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={openJoinByCode}
                    onChange={(e) => setOpenJoinByCode(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-teal-600"
                  />
                  Allow students to also join open slots (up to {maxLimit}) using the Session Code
                </label>
              )}
            </div>

            {editingSession && (
              <FormField label="Room Status" htmlFor="adm-gd-status">
                <Select
                  id="adm-gd-status"
                  value={sessStatus}
                  onChange={(e) => setSessStatus(e.target.value as GDSessionStatus)}
                >
                  {Object.values(GDSessionStatus).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </Select>
              </FormField>
            )}

            <div className="flex gap-4 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={sessPeerFeedback}
                  onChange={(e) => setSessPeerFeedback(e.target.checked)}
                />
                Peer Feedback
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={sessRecording}
                  onChange={(e) => setSessRecording(e.target.checked)}
                />
                Record Session
              </label>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <Button type="button" variant="outline" onClick={() => setSessionModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary" loading={savingSession}>
              {editingSession ? 'Save Changes' : 'Create Session'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Admin Monitor: Faculty Private Notes & Individual Student Marks */}
      <Modal
        open={Boolean(inspectSession)}
        onClose={() => setInspectSession(null)}
        title={inspectSession ? `Monitor & Notes: ${inspectSession.title}` : 'GD Details'}
        description={
          inspectSession
            ? `Session Code: ${inspectSession.sessionCode} · Capacity: ${inspectSession.participantIds.length}/${inspectSession.maxParticipants ?? 8}`
            : undefined
        }
        className="max-w-3xl"
      >
        {inspectSession && (
          <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
            {/* Faculty Monitors */}
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
                Assigned Faculty Monitors
              </p>
              <div className="flex flex-wrap gap-2">
                {(inspectSession.facultyMonitors ?? []).length === 0 ? (
                  <span className="text-xs text-zinc-500">No faculty monitor assigned.</span>
                ) : (
                  inspectSession.facultyMonitors!.map((f) => (
                    <Badge key={f.id} tone="info">
                      {f.name} ({f.email})
                    </Badge>
                  ))
                )}
              </div>
            </div>

            {/* Faculty Private Notes */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-zinc-950 dark:text-white">
                  <Lock className="h-4 w-4 text-amber-500" />
                  Faculty Private Notes ({inspectSession.privateNotes?.length ?? 0})
                </h3>
                <Badge tone="warning">Hidden from Students</Badge>
              </div>

              {(inspectSession.privateNotes ?? []).length === 0 ? (
                <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-500 dark:border-zinc-800">
                  No private observer notes recorded yet for this session.
                </p>
              ) : (
                <div className="space-y-2">
                  {(inspectSession.privateNotes ?? []).map((note) => (
                    <div
                      key={note.id}
                      className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3 text-sm dark:border-amber-900/50 dark:bg-amber-950/20"
                    >
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-zinc-900 dark:text-white">
                            {note.authorName ?? 'Faculty'}
                          </span>
                          <Badge tone={note.studentId ? 'info' : 'neutral'}>
                            {note.studentName ? `About: ${note.studentName}` : 'General Session'}
                          </Badge>
                        </div>
                        <span className="text-[11px] text-zinc-500">
                          {new Date(note.updatedAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                        {note.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Individual Student Marks */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                Individual Student Marks ({inspectSession.participants.length})
              </h3>
              {inspectSession.participants.length === 0 ? (
                <p className="text-xs text-zinc-500">No students joined or assigned yet.</p>
              ) : (
                <div className="space-y-2">
                  {inspectSession.participants.map((p) => {
                    const evals = inspectSession.facultyEvaluations.filter(
                      (e) => e.studentId === p.id
                    );
                    const metric = inspectSession.participantMetrics.find(
                      (m) => m.studentId === p.id
                    );
                    const peerAvg = inspectSession.peerAverages?.[p.id];
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl border border-zinc-200 bg-white p-3 text-sm dark:border-zinc-800 dark:bg-zinc-900"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-zinc-950 dark:text-white">{p.name}</p>
                            <p className="text-xs text-zinc-500">
                              {p.email} · Speaking: {metric?.speakingTimeSec ?? 0}s
                              {peerAvg ? ` · Peer Avg: ${peerAvg.avgScore}/5` : ''}
                            </p>
                          </div>
                          {evals.length === 0 ? (
                            <Badge tone="neutral">Not Scored Yet</Badge>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {evals.map((ev, idx) => (
                                <Badge key={idx} tone="success">
                                  {ev.evaluatorName ? `${ev.evaluatorName}: ` : ''}
                                  {ev.totalScore} pts
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                        {evals.some((ev) => ev.comment) && (
                          <div className="mt-2 space-y-1 border-t border-zinc-100 pt-2 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
                            {evals
                              .filter((ev) => ev.comment)
                              .map((ev, idx) => (
                                <p key={idx}>
                                  <span className="font-semibold">
                                    {ev.evaluatorName ?? 'Faculty'} Feedback:
                                  </span>{' '}
                                  {ev.comment}
                                </p>
                              ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete GD Session"
        description="Remove this scheduled GD room and its participant logs?"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Are you sure you want to permanently delete{' '}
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
    </AdminSidebarLayout>
  );
}
