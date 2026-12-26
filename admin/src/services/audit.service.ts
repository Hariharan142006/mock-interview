import { AuditLogDTO, PaginationMeta } from '@mock/types';
import { adminApiRequest } from './apiClient';

export const auditService = {
  async list(params?: {
    resourceType?: string;
    action?: string;
    page?: number;
  }): Promise<{ data: AuditLogDTO[]; meta: PaginationMeta }> {
    const qs = new URLSearchParams();
    if (params?.resourceType) qs.set('resourceType', params.resourceType);
    if (params?.action) qs.set('action', params.action);
    if (params?.page) qs.set('page', String(params.page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await adminApiRequest<AuditLogDTO[]>(`/audit${suffix}`);
    return {
      data: res.data,
      meta: (res as unknown as { meta: PaginationMeta }).meta,
    };
  },
};
