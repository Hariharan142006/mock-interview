import { GDSessionDTO, GDSessionStatus, QuestionDTO } from '@mock/types';
import { adminApiRequest } from './apiClient';

export interface BatchStudentOption {
  id: string;
  name: string;
  email: string;
  rollNumber?: string;
}

export interface FacultyMonitorOption {
  id: string;
  name: string;
  email: string;
  departmentId?: string;
}

export const adminGdService = {
  async listSessions(): Promise<GDSessionDTO[]> {
    const res = await adminApiRequest<GDSessionDTO[]>('/gd/admin/sessions');
    return res.data;
  },

  async listTopics(): Promise<QuestionDTO[]> {
    const res = await adminApiRequest<QuestionDTO[]>('/gd/topics');
    return res.data;
  },

  async listFacultyOptions(): Promise<FacultyMonitorOption[]> {
    const res = await adminApiRequest<FacultyMonitorOption[]>('/gd/admin/faculty');
    return res.data;
  },

  async listBatchStudents(batchId: string): Promise<BatchStudentOption[]> {
    const res = await adminApiRequest<BatchStudentOption[]>(`/gd/batches/${batchId}/students`);
    return res.data;
  },

  async createSession(payload: {
    title: string;
    batchId: string;
    topicId: string;
    sessionCode?: string;
    openJoinByCode?: boolean;
    maxParticipants?: number;
    facultyIds?: string[];
    participantIds?: string[];
    prepSeconds?: number;
    discussSeconds?: number;
    peerFeedbackEnabled?: boolean;
    recordingEnabled?: boolean;
  }): Promise<GDSessionDTO> {
    const res = await adminApiRequest<GDSessionDTO>('/gd/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateSession(
    sessionId: string,
    payload: {
      title?: string;
      batchId?: string;
      topicId?: string;
      sessionCode?: string;
      maxParticipants?: number;
      facultyIds?: string[];
      participantIds?: string[];
      prepSeconds?: number;
      discussSeconds?: number;
      peerFeedbackEnabled?: boolean;
      recordingEnabled?: boolean;
      status?: GDSessionStatus;
    }
  ): Promise<GDSessionDTO> {
    const res = await adminApiRequest<GDSessionDTO>(`/gd/sessions/${sessionId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async deleteSession(sessionId: string): Promise<{ deleted: boolean; id: string }> {
    const res = await adminApiRequest<{ deleted: boolean; id: string }>(
      `/gd/sessions/${sessionId}`,
      { method: 'DELETE' }
    );
    return res.data;
  },
};
