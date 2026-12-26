import {
  AssessmentMonitorDTO,
  AssignmentMode,
  RoundConfigDTO,
  RoundType,
  TestAssignmentDTO,
} from '@mock/types';
import { apiRequest, getStoredTokens } from './apiClient';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export const assignmentService = {
  async listRoundConfigs(): Promise<RoundConfigDTO[]> {
    const res = await apiRequest<RoundConfigDTO[]>('/configs/rounds');
    return res.data;
  },

  async listStudentAssignments(): Promise<TestAssignmentDTO[]> {
    const res = await apiRequest<TestAssignmentDTO[]>('/assignments/student');
    return res.data;
  },

  async getStudentAssignment(id: string): Promise<TestAssignmentDTO> {
    const res = await apiRequest<TestAssignmentDTO>(`/assignments/student/${id}`);
    return res.data;
  },

  async listFacultyAssignments(): Promise<TestAssignmentDTO[]> {
    const res = await apiRequest<TestAssignmentDTO[]>('/assignments/faculty');
    return res.data;
  },

  async getFacultyMonitor(id: string): Promise<AssessmentMonitorDTO> {
    const res = await apiRequest<AssessmentMonitorDTO>(`/assignments/faculty/${id}/monitor`);
    return res.data;
  },

  async exportFacultyAssessment(id: string, format: 'excel' | 'csv' | 'pdf') {
    const { accessToken } = getStoredTokens();
    const res = await fetch(`${API_BASE}/assignments/faculty/${id}/export?format=${format}`, {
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

  async createFacultyAssignment(payload: {
    title: string;
    mode: AssignmentMode;
    roundType?: RoundType;
    rounds?: RoundType[];
    batchId: string;
    startWindow: string;
    endWindow: string;
    attemptLimit: number;
    doubleEvaluation?: boolean;
  }): Promise<TestAssignmentDTO> {
    const res = await apiRequest<TestAssignmentDTO>('/assignments/faculty', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};
