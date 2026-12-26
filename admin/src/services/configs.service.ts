import {
  AIConfigDTO,
  AIProvider,
  AIUsageSummaryDTO,
  FullMockConfigDTO,
  ProctoringPolicyDTO,
  RoundConfigDTO,
  RoundType,
  RubricDTO,
} from '@mock/types';
import { adminApiRequest } from './apiClient';

export const configsService = {
  async listRounds(): Promise<RoundConfigDTO[]> {
    const res = await adminApiRequest<RoundConfigDTO[]>('/configs/rounds');
    return res.data;
  },

  async updateRound(roundType: RoundType, payload: Partial<RoundConfigDTO>): Promise<RoundConfigDTO> {
    const res = await adminApiRequest<RoundConfigDTO>(`/configs/rounds/${roundType}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateProctoring(
    roundType: RoundType,
    policy: Omit<ProctoringPolicyDTO, 'roundType'>
  ): Promise<ProctoringPolicyDTO> {
    const res = await adminApiRequest<ProctoringPolicyDTO>(`/configs/proctoring/${roundType}`, {
      method: 'PUT',
      body: JSON.stringify(policy),
    });
    return res.data;
  },

  async getFullMock(): Promise<FullMockConfigDTO> {
    const res = await adminApiRequest<FullMockConfigDTO>('/configs/full-mock');
    return res.data;
  },

  async updateFullMock(payload: {
    roundOrder: RoundType[];
    breakSecondsBetweenRounds: number;
    weights: Record<string, number>;
    passThreshold: number;
    readinessBands: Array<{ label: string; minScore: number }>;
  }): Promise<FullMockConfigDTO> {
    const res = await adminApiRequest<FullMockConfigDTO>('/configs/full-mock', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async listRubrics(): Promise<RubricDTO[]> {
    const res = await adminApiRequest<RubricDTO[]>('/configs/rubrics');
    return res.data;
  },

  async createRubric(payload: {
    name: string;
    roundType: RoundType.COMMUNICATION | RoundType.GROUP_DISCUSSION;
    subType: 'SPEAKING' | 'WRITING' | 'GD';
    criteria: RubricDTO['criteria'];
    isActive: boolean;
  }): Promise<RubricDTO> {
    const res = await adminApiRequest<RubricDTO>('/configs/rubrics', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateRubric(id: string, payload: Partial<RubricDTO>): Promise<RubricDTO> {
    const res = await adminApiRequest<RubricDTO>(`/configs/rubrics/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async getRound5AI(): Promise<AIConfigDTO> {
    const res = await adminApiRequest<AIConfigDTO>('/configs/ai-round5');
    return res.data;
  },

  async updateRound5AI(payload: {
    provider: AIProvider;
    model: string;
    apiKey?: string;
    systemPromptTemplate: string;
    evaluationRubricPrompt: string;
    temperature: number;
    maxTokensPerSession: number;
    costPer1kInputUsd: number;
    costPer1kOutputUsd: number;
    isActive: boolean;
  }): Promise<AIConfigDTO> {
    const res = await adminApiRequest<AIConfigDTO>('/configs/ai-round5', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async getRound5Usage(): Promise<AIUsageSummaryDTO> {
    const res = await adminApiRequest<AIUsageSummaryDTO>('/ai-coding/admin/usage');
    return res.data;
  },
};
