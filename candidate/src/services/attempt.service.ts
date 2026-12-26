import {
  AttemptAnswerDTO,
  AttemptResultDTO,
  CodeExecutionResultDTO,
  DebugHintResponseDTO,
  MockSessionDTO,
  ProctoringEventDTO,
  ProgrammingLanguage,
  RoundAttemptDTO,
  RoundType,
} from '@mock/types';
import { apiRequest, getStoredTokens } from './apiClient';

export interface AttemptHistoryItem {
  id: string;
  assignmentId?: string;
  roundType: RoundType;
  attemptNumber: number;
  status: string;
  startedAt: string;
  submittedAt?: string;
  finalScore: number;
  maxPossibleScore: number;
  metrics?: {
    accuracyPct: number;
    avgTimePerQuestionSec: number;
    batchPercentile?: number;
  };
}

export const attemptService = {
  async start(payload: { assignmentId?: string; roundType?: RoundType }): Promise<RoundAttemptDTO> {
    const res = await apiRequest<RoundAttemptDTO>('/attempts/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async getById(attemptId: string): Promise<RoundAttemptDTO> {
    const res = await apiRequest<RoundAttemptDTO>(`/attempts/${attemptId}`);
    return res.data;
  },

  async autosave(attemptId: string, answers: AttemptAnswerDTO[]) {
    const res = await apiRequest<{ savedAt: string; serverNow: string }>(
      `/attempts/${attemptId}/autosave`,
      {
        method: 'PUT',
        body: JSON.stringify({ answers }),
      }
    );
    return res.data;
  },

  async submit(attemptId: string): Promise<RoundAttemptDTO> {
    const res = await apiRequest<RoundAttemptDTO>(`/attempts/${attemptId}/submit`, {
      method: 'POST',
    });
    return res.data;
  },

  async getResult(attemptId: string): Promise<AttemptResultDTO> {
    const res = await apiRequest<AttemptResultDTO>(`/attempts/${attemptId}/result`);
    return res.data;
  },

  async listHistory(): Promise<AttemptHistoryItem[]> {
    const res = await apiRequest<AttemptHistoryItem[]>('/attempts/history');
    return res.data;
  },

  async runCode(
    attemptId: string,
    payload: {
      questionId: string;
      language: ProgrammingLanguage;
      code: string;
      customInput?: string;
    }
  ): Promise<CodeExecutionResultDTO> {
    const res = await apiRequest<CodeExecutionResultDTO>(`/attempts/${attemptId}/code/run`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async submitCode(
    attemptId: string,
    payload: { questionId: string; language: ProgrammingLanguage; code: string }
  ): Promise<CodeExecutionResultDTO> {
    const res = await apiRequest<CodeExecutionResultDTO>(`/attempts/${attemptId}/code/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async getBrowserTestInputs(
    attemptId: string,
    questionId: string
  ): Promise<{
    timeLimitMs: number;
    memoryLimitMb: number;
    maxMarks: number;
    cases: Array<{ caseIndex: number; input: string; isHidden: boolean }>;
  }> {
    const res = await apiRequest<{
      timeLimitMs: number;
      memoryLimitMb: number;
      maxMarks: number;
      cases: Array<{ caseIndex: number; input: string; isHidden: boolean }>;
    }>(`/attempts/${attemptId}/code/browser-inputs`, {
      method: 'POST',
      body: JSON.stringify({ questionId }),
    });
    return res.data;
  },

  async submitBrowserCode(
    attemptId: string,
    payload: {
      questionId: string;
      language: ProgrammingLanguage.PYTHON;
      code: string;
      execution: {
        compileError: string | null;
        results: Array<{
          stdout: string;
          stderr: string;
          exitCode: number;
          timedOut: boolean;
          durationMs: number;
        }>;
      };
    }
  ): Promise<CodeExecutionResultDTO> {
    const res = await apiRequest<CodeExecutionResultDTO>(
      `/attempts/${attemptId}/code/browser-submit`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async unlockDebugHint(attemptId: string, questionId: string): Promise<DebugHintResponseDTO> {
    const res = await apiRequest<DebugHintResponseDTO>(`/attempts/${attemptId}/debug/hint`, {
      method: 'POST',
      body: JSON.stringify({ questionId }),
    });
    return res.data;
  },

  async recordAudioPlay(
    attemptId: string,
    questionId: string
  ): Promise<{ playCount: number; maxPlays: number }> {
    const res = await apiRequest<{ playCount: number; maxPlays: number }>(
      `/attempts/${attemptId}/audio-play`,
      {
        method: 'POST',
        body: JSON.stringify({ questionId }),
      }
    );
    return res.data;
  },

  async uploadSpeakingAudio(blob: Blob): Promise<{ id: string; streamUrl: string }> {
    const formData = new FormData();
    formData.append('category', 'SPEAKING_RECORDING');
    formData.append('file', blob, `speaking-${Date.now()}.webm`);
    const res = await apiRequest<{ id: string; streamUrl: string }>('/media/upload', {
      method: 'POST',
      body: formData,
    });
    return res.data;
  },

  async fetchAuthenticatedMediaUrl(assetId: string): Promise<string> {
    const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
    const { accessToken } = getStoredTokens();
    const res = await fetch(`${apiBase}/media/${assetId}/stream`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
    if (!res.ok) throw new Error('Failed to load audio stream');
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  async startMockSession(assignmentId?: string): Promise<MockSessionDTO> {
    const res = await apiRequest<MockSessionDTO>('/attempts/mock-sessions/start', {
      method: 'POST',
      body: JSON.stringify({ assignmentId }),
    });
    return res.data;
  },

  async getMockSession(sessionId: string): Promise<MockSessionDTO> {
    const res = await apiRequest<MockSessionDTO>(`/attempts/mock-sessions/${sessionId}`);
    return res.data;
  },

  async advanceMockSession(
    sessionId: string,
    options?: { skipBreak?: boolean }
  ): Promise<MockSessionDTO> {
    const res = await apiRequest<MockSessionDTO>(`/attempts/mock-sessions/${sessionId}/next`, {
      method: 'POST',
      body: JSON.stringify({ skipBreak: Boolean(options?.skipBreak) }),
    });
    return res.data;
  },

  async getProctoringEvents(attemptId: string): Promise<ProctoringEventDTO[]> {
    const res = await apiRequest<ProctoringEventDTO[]>(`/proctoring/${attemptId}/events`);
    return res.data;
  },
};
