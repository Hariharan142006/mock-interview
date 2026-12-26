import { GDSessionDTO, GDSessionStatus, QuestionDTO, RubricDTO } from '@mock/types';
import { apiRequest } from './apiClient';

export const gdService = {
  async listTopics(): Promise<QuestionDTO[]> {
    const res = await apiRequest<QuestionDTO[]>('/gd/topics');
    return res.data;
  },

  async listFacultySessions(): Promise<GDSessionDTO[]> {
    const res = await apiRequest<GDSessionDTO[]>('/gd/faculty/sessions');
    return res.data;
  },

  async listStudentSessions(): Promise<GDSessionDTO[]> {
    const res = await apiRequest<GDSessionDTO[]>('/gd/student/sessions');
    return res.data;
  },

  async getSession(sessionId: string): Promise<GDSessionDTO> {
    const res = await apiRequest<GDSessionDTO>(`/gd/sessions/${sessionId}`);
    return res.data;
  },

  async createSession(payload: {
    title: string;
    batchId: string;
    topicId: string;
    sessionCode?: string;
    openJoinByCode?: boolean;
    participantIds?: string[];
    randomGroupSize?: number;
    prepSeconds?: number;
    discussSeconds?: number;
    peerFeedbackEnabled?: boolean;
    recordingEnabled?: boolean;
  }): Promise<GDSessionDTO> {
    const res = await apiRequest<GDSessionDTO>('/gd/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async listBatchStudents(
    batchId: string
  ): Promise<Array<{ id: string; name: string; email: string; rollNumber?: string }>> {
    const res = await apiRequest<
      Array<{ id: string; name: string; email: string; rollNumber?: string }>
    >(`/gd/batches/${batchId}/students`);
    return res.data;
  },

  async updateSession(
    sessionId: string,
    payload: {
      title?: string;
      batchId?: string;
      topicId?: string;
      sessionCode?: string;
      participantIds?: string[];
      prepSeconds?: number;
      discussSeconds?: number;
      peerFeedbackEnabled?: boolean;
      recordingEnabled?: boolean;
      status?: GDSessionStatus;
    }
  ): Promise<GDSessionDTO> {
    const res = await apiRequest<GDSessionDTO>(`/gd/sessions/${sessionId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async deleteSession(sessionId: string): Promise<{ deleted: boolean; id: string }> {
    const res = await apiRequest<{ deleted: boolean; id: string }>(`/gd/sessions/${sessionId}`, {
      method: 'DELETE',
    });
    return res.data;
  },

  async joinByCode(sessionCode: string): Promise<GDSessionDTO> {
    const res = await apiRequest<GDSessionDTO>('/gd/sessions/join-by-code', {
      method: 'POST',
      body: JSON.stringify({ sessionCode }),
    });
    return res.data;
  },

  async allocateBatch(payload: {
    titlePrefix: string;
    batchId: string;
    topicId: string;
    groupSize: number;
  }): Promise<GDSessionDTO[]> {
    const res = await apiRequest<GDSessionDTO[]>('/gd/sessions/batch-allocate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async getRoomToken(sessionId: string) {
    const res = await apiRequest<{
      token: string;
      livekitUrl: string;
      roomName: string;
      isObserver: boolean;
      transport?: 'livekit' | 'webrtc';
    }>(`/gd/sessions/${sessionId}/token`, { method: 'POST' });
    return res.data;
  },

  async advancePhase(sessionId: string, status: GDSessionStatus): Promise<GDSessionDTO> {
    const res = await apiRequest<GDSessionDTO>(`/gd/sessions/${sessionId}/phase`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.data;
  },

  async sendTelemetry(
    sessionId: string,
    payload: { action: 'JOIN' | 'LEAVE' | 'SPEAKING_PULSE'; secondsDelta?: number }
  ) {
    const res = await apiRequest(`/gd/sessions/${sessionId}/telemetry`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async evaluateParticipant(
    sessionId: string,
    payload: { studentId: string; scoresByCriterion: Record<string, number>; comment?: string }
  ): Promise<GDSessionDTO> {
    const res = await apiRequest<GDSessionDTO>(`/gd/sessions/${sessionId}/evaluate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async addPrivateNote(
    sessionId: string,
    payload: { studentId?: string; content: string }
  ): Promise<GDSessionDTO> {
    const res = await apiRequest<GDSessionDTO>(`/gd/sessions/${sessionId}/private-notes`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async deletePrivateNote(sessionId: string, noteId: string): Promise<GDSessionDTO> {
    const res = await apiRequest<GDSessionDTO>(
      `/gd/sessions/${sessionId}/private-notes/${noteId}`,
      { method: 'DELETE' }
    );
    return res.data;
  },

  async submitPeerFeedback(
    sessionId: string,
    payload: { toStudentId: string; clarity: number; teamwork: number; listening: number }
  ) {
    const res = await apiRequest(`/gd/sessions/${sessionId}/peer-feedback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async listRubrics(): Promise<RubricDTO[]> {
    const res = await apiRequest<RubricDTO[]>('/configs/rubrics');
    return res.data;
  },
};
