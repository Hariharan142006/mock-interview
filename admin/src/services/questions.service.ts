import { PaginationMeta, QuestionDTO } from '@mock/types';
import { adminApiRequest } from './apiClient';

export type QuestionMutationPayload = Omit<
  Partial<QuestionDTO>,
  'orgId' | 'departmentId' | 'batchId' | 'audioAssetId' | 'imageAssetId'
> & {
  orgId?: string | null;
  departmentId?: string | null;
  batchId?: string | null;
  audioAssetId?: string | null;
  imageAssetId?: string | null;
};

export const questionsService = {
  async list(params?: {
    roundType?: number;
    difficulty?: string;
    orgId?: string;
    departmentId?: string;
    batchId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: QuestionDTO[]; meta: PaginationMeta }> {
    const qs = new URLSearchParams();
    if (params?.roundType) qs.set('roundType', String(params.roundType));
    if (params?.difficulty) qs.set('difficulty', params.difficulty);
    if (params?.orgId) qs.set('orgId', params.orgId);
    if (params?.departmentId) qs.set('departmentId', params.departmentId);
    if (params?.batchId) qs.set('batchId', params.batchId);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await adminApiRequest<QuestionDTO[]>(`/questions${suffix}`);
    return {
      data: res.data,
      meta: (res as unknown as { meta: PaginationMeta }).meta,
    };
  },

  async create(payload: QuestionMutationPayload): Promise<QuestionDTO> {
    const res = await adminApiRequest<QuestionDTO>('/questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateInPlace(id: string, payload: QuestionMutationPayload): Promise<QuestionDTO> {
    const res = await adminApiRequest<QuestionDTO>(`/questions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateAsNewVersion(id: string, payload: QuestionMutationPayload): Promise<QuestionDTO> {
    const res = await adminApiRequest<QuestionDTO>(`/questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const res = await adminApiRequest<{ deleted: boolean; id: string }>(`/questions/${id}`, {
      method: 'DELETE',
    });
    return res.data;
  },

  async getVersions(groupId: string): Promise<QuestionDTO[]> {
    const res = await adminApiRequest<QuestionDTO[]>(`/questions/group/${groupId}/versions`);
    return res.data;
  },

  async toggleActive(id: string, isActive: boolean): Promise<QuestionDTO> {
    const res = await adminApiRequest<QuestionDTO>(`/questions/${id}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
    return res.data;
  },

  async importCsv(
    csvText: string,
    scope?: { orgId?: string; departmentId?: string; batchId?: string }
  ) {
    const res = await adminApiRequest<{
      importedCount: number;
      failedRows: Array<{ row: number; reason: string }>;
    }>('/questions/import/csv', {
      method: 'POST',
      body: JSON.stringify({
        csvText,
        orgId: scope?.orgId || undefined,
        departmentId: scope?.departmentId || undefined,
        batchId: scope?.batchId || undefined,
      }),
    });
    return res.data;
  },

  async importJson(questions: Array<Partial<QuestionDTO>>) {
    const res = await adminApiRequest<{ importedCount: number }>('/questions/import/json', {
      method: 'POST',
      body: JSON.stringify({ questions }),
    });
    return res.data;
  },
};
