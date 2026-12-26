import { EvaluationStatus, EvaluationTaskDTO } from '@mock/types';
import { apiRequest } from './apiClient';

export const evaluationService = {
  async listFacultyQueue(params?: {
    status?: EvaluationStatus | '';
    subType?: 'SPEAKING' | 'WRITING' | '';
  }): Promise<EvaluationTaskDTO[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.subType) qs.set('subType', params.subType);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<EvaluationTaskDTO[]>(`/evaluations/faculty/queue${suffix}`);
    return res.data;
  },

  async submitReview(
    taskId: string,
    payload: { scoresByCriterion: Record<string, number>; comment?: string }
  ): Promise<EvaluationTaskDTO> {
    const res = await apiRequest<EvaluationTaskDTO>(`/evaluations/faculty/${taskId}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};
