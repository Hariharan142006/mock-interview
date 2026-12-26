import { PaginationMeta, UserProfile, UserRole } from '@mock/types';
import { adminApiRequest } from './apiClient';

export interface UserListResult {
  data: UserProfile[];
  meta: PaginationMeta;
}

export const adminUsersService = {
  async list(params?: {
    role?: string;
    orgId?: string;
    departmentId?: string;
    batchId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<UserListResult> {
    const qs = new URLSearchParams();
    if (params?.role) qs.set('role', params.role);
    if (params?.orgId) qs.set('orgId', params.orgId);
    if (params?.departmentId) qs.set('departmentId', params.departmentId);
    if (params?.batchId) qs.set('batchId', params.batchId);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await adminApiRequest<UserProfile[]>(`/users/admin${suffix}`);
    return {
      data: res.data,
      meta: (res as unknown as { meta: PaginationMeta }).meta,
    };
  },

  async create(input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    rollNumber?: string;
    year?: number;
    orgId?: string;
    departmentId?: string;
    batchId?: string;
  }): Promise<UserProfile> {
    const res = await adminApiRequest<UserProfile>('/users/admin', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async update(
    id: string,
    input: Partial<{
      name: string;
      email: string;
      password: string;
      role: UserRole;
      rollNumber: string | null;
      year: number | null;
      isActive: boolean;
      orgId: string | null;
      departmentId: string | null;
      batchId: string | null;
    }>
  ): Promise<UserProfile> {
    const res = await adminApiRequest<UserProfile>(`/users/admin/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async remove(id: string): Promise<UserProfile> {
    const res = await adminApiRequest<UserProfile>(`/users/admin/${id}`, {
      method: 'DELETE',
    });
    return res.data;
  },

  async bulkImportCsv(payload: {
    csvText: string;
    orgId?: string;
    departmentId?: string;
    batchId?: string;
  }) {
    const res = await adminApiRequest<{
      createdCount: number;
      updatedCount: number;
      failedRows: Array<{ row: number; email?: string; reason: string }>;
    }>('/users/admin/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};
