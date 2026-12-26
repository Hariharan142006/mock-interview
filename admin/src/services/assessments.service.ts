import {
  AssessmentMonitorDTO,
  AssessmentProctoringConfig,
  AssignmentMode,
  AttemptResultDTO,
  EvaluationTaskDTO,
  ProctoringEventDTO,
  RollbackAttemptRequestDTO,
  RollbackAttemptResponseDTO,
  RoundType,
  TestAssignmentDTO,
} from '@mock/types';
import { adminApiRequest, getStoredAdminTokens } from './apiClient';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export interface AdminAssessmentInput {
  title: string;
  mode: AssignmentMode;
  roundType?: RoundType;
  rounds?: RoundType[];
  roundQuestionMap?: Record<string, string[]>;
  batchId: string;
  startWindow: string;
  endWindow: string;
  attemptLimit: number;
  doubleEvaluation: boolean;
  proctoring?: AssessmentProctoringConfig | null;
}

export const adminAssessmentsService = {
  async list(params?: {
    batchId?: string;
    mode?: string;
    search?: string;
  }): Promise<TestAssignmentDTO[]> {
    const qs = new URLSearchParams();
    if (params?.batchId) qs.set('batchId', params.batchId);
    if (params?.mode) qs.set('mode', params.mode);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await adminApiRequest<TestAssignmentDTO[]>(`/assignments/admin${suffix}`);
    return res.data;
  },

  async getById(id: string): Promise<TestAssignmentDTO> {
    const res = await adminApiRequest<TestAssignmentDTO>(`/assignments/admin/${id}`);
    return res.data;
  },

  async getMonitor(id: string): Promise<AssessmentMonitorDTO> {
    const res = await adminApiRequest<AssessmentMonitorDTO>(`/assignments/admin/${id}/monitor`);
    return res.data;
  },

  async assignQuestions(
    id: string,
    roundQuestionMap: Record<string, string[]>
  ): Promise<TestAssignmentDTO> {
    const res = await adminApiRequest<TestAssignmentDTO>(`/assignments/admin/${id}/questions`, {
      method: 'PUT',
      body: JSON.stringify({ roundQuestionMap }),
    });
    return res.data;
  },

  async forceSubmitAttempt(assignmentId: string, attemptId: string) {
    const res = await adminApiRequest(
      `/assignments/admin/${assignmentId}/force-submit/${attemptId}`,
      { method: 'POST' }
    );
    return res.data;
  },

  async rollbackAttempt(
    assignmentId: string,
    payload: RollbackAttemptRequestDTO
  ): Promise<RollbackAttemptResponseDTO> {
    const res = await adminApiRequest<RollbackAttemptResponseDTO>(
      `/assignments/admin/${assignmentId}/rollback`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async create(payload: AdminAssessmentInput): Promise<TestAssignmentDTO> {
    const res = await adminApiRequest<TestAssignmentDTO>('/assignments/admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async update(id: string, payload: Partial<AdminAssessmentInput>): Promise<TestAssignmentDTO> {
    const res = await adminApiRequest<TestAssignmentDTO>(`/assignments/admin/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const res = await adminApiRequest<{ deleted: boolean; id: string }>(
      `/assignments/admin/${id}`,
      { method: 'DELETE' }
    );
    return res.data;
  },

  async getAttemptResult(attemptId: string): Promise<AttemptResultDTO> {
    const res = await adminApiRequest<AttemptResultDTO>(`/attempts/${attemptId}/result`);
    return res.data;
  },

  async getProctoringEvents(attemptId: string): Promise<ProctoringEventDTO[]> {
    const res = await adminApiRequest<ProctoringEventDTO[]>(`/proctoring/${attemptId}/events`);
    return res.data;
  },

  async submitEvaluationReview(
    taskId: string,
    payload: { scoresByCriterion: Record<string, number>; comment?: string }
  ): Promise<EvaluationTaskDTO> {
    const res = await adminApiRequest<EvaluationTaskDTO>(`/evaluations/admin/${taskId}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async overrideAttemptScore(
    attemptId: string,
    payload: { overriddenScore: number; reason: string }
  ): Promise<{
    attemptId: string;
    originalScore: number;
    overriddenScore: number;
    finalScore: number;
    overrideReason: string;
  }> {
    const res = await adminApiRequest<{
      attemptId: string;
      originalScore: number;
      overriddenScore: number;
      finalScore: number;
      overrideReason: string;
    }>(`/evaluations/admin/attempts/${attemptId}/override`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async fetchMediaBlobUrl(assetId: string): Promise<string> {
    const { accessToken } = getStoredAdminTokens();
    const res = await fetch(`${API_BASE}/media/${assetId}/stream`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
    if (!res.ok) throw new Error('Unable to load media file');
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  async exportAssessment(id: string, format: 'excel' | 'csv' | 'pdf') {
    const { accessToken } = getStoredAdminTokens();
    const res = await fetch(`${API_BASE}/assignments/admin/${id}/export?format=${format}`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
    if (!res.ok) throw new Error('Export download failed');
    const disposition = res.headers.get('Content-Disposition') ?? '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const ext = format === 'excel' ? 'xlsx' : format;
    const filename = match?.[1] ?? `assessment-report.${ext}`;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
