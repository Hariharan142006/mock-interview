import { BatchDTO, DepartmentDTO, OrganizationDTO } from '@mock/types';
import { adminApiRequest } from './apiClient';

export const orgsService = {
  async listOrganizations(): Promise<OrganizationDTO[]> {
    const res = await adminApiRequest<OrganizationDTO[]>('/orgs/organizations');
    return res.data;
  },
  async createOrganization(input: { name: string; code: string; domain?: string }) {
    const res = await adminApiRequest<OrganizationDTO>('/orgs/organizations', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },
  async updateOrganization(
    id: string,
    input: Partial<{ name: string; code: string; domain?: string; isActive: boolean }>
  ) {
    const res = await adminApiRequest<OrganizationDTO>(`/orgs/organizations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.data;
  },
  async deleteOrganization(id: string) {
    const res = await adminApiRequest<OrganizationDTO>(`/orgs/organizations/${id}`, {
      method: 'DELETE',
    });
    return res.data;
  },
  async listDepartments(orgId?: string): Promise<DepartmentDTO[]> {
    const qs = orgId ? `?orgId=${encodeURIComponent(orgId)}` : '';
    const res = await adminApiRequest<DepartmentDTO[]>(`/orgs/departments${qs}`);
    return res.data;
  },
  async createDepartment(input: { orgId: string; name: string; code: string }) {
    const res = await adminApiRequest<DepartmentDTO>('/orgs/departments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },
  async updateDepartment(id: string, input: Partial<{ name: string; code: string }>) {
    const res = await adminApiRequest<DepartmentDTO>(`/orgs/departments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.data;
  },
  async deleteDepartment(id: string) {
    const res = await adminApiRequest<DepartmentDTO>(`/orgs/departments/${id}`, {
      method: 'DELETE',
    });
    return res.data;
  },
  async listBatches(params?: { orgId?: string; departmentId?: string }): Promise<BatchDTO[]> {
    const qs = new URLSearchParams();
    if (params?.orgId) qs.set('orgId', params.orgId);
    if (params?.departmentId) qs.set('departmentId', params.departmentId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await adminApiRequest<BatchDTO[]>(`/orgs/batches${suffix}`);
    return res.data;
  },
  async createBatch(input: {
    orgId: string;
    departmentId: string;
    name: string;
    academicYear: string;
    facultyIds?: string[];
  }) {
    const res = await adminApiRequest<BatchDTO>('/orgs/batches', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },
  async updateBatch(
    id: string,
    input: Partial<{
      name: string;
      academicYear: string;
      doubleEvaluation: boolean;
      facultyIds: string[];
    }>
  ) {
    const res = await adminApiRequest<BatchDTO>(`/orgs/batches/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.data;
  },
  async deleteBatch(id: string) {
    const res = await adminApiRequest<BatchDTO>(`/orgs/batches/${id}`, {
      method: 'DELETE',
    });
    return res.data;
  },
  async updateBatchEvaluators(
    batchId: string,
    payload: { evaluatorIds: string[]; facultyIds?: string[]; doubleEvaluation?: boolean }
  ) {
    const res = await adminApiRequest<BatchDTO>(`/orgs/batches/${batchId}/evaluators`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};
