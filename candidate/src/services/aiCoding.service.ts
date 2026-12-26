import { AISessionLogDTO } from '@mock/types';
import { apiRequest } from './apiClient';

export const aiCodingService = {
  async sendPrompt(
    attemptId: string,
    payload: { questionId: string; prompt: string; currentCode: string; language: string }
  ) {
    const res = await apiRequest<{
      responseText: string;
      suggestedCode?: string;
      usage: { promptTokens: number; completionTokens: number; estimatedCostUsd: number };
    }>(`/ai-coding/${attemptId}/prompt`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async logEvent(
    attemptId: string,
    payload: {
      questionId: string;
      type: 'CODE_ACCEPT' | 'CODE_EDIT';
      codeSnapshot: string;
      language?: string;
      content?: string;
    }
  ): Promise<AISessionLogDTO> {
    const res = await apiRequest<AISessionLogDTO>(`/ai-coding/${attemptId}/event`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async getSessionLog(attemptId: string): Promise<AISessionLogDTO | null> {
    const res = await apiRequest<AISessionLogDTO | null>(`/ai-coding/${attemptId}/session`);
    return res.data;
  },
};
