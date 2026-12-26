import { BatchDTO, FacultyBatchMonitorDTO } from '@mock/types';
import { apiRequest } from './apiClient';

export const facultyBatchService = {
  async listBatches(): Promise<BatchDTO[]> {
    const res = await apiRequest<BatchDTO[]>('/orgs/faculty/batches');
    return res.data;
  },

  async monitorBatchStudents(batchId: string): Promise<FacultyBatchMonitorDTO> {
    const res = await apiRequest<FacultyBatchMonitorDTO>(
      `/orgs/faculty/batches/${batchId}/students`
    );
    return res.data;
  },

  async createBatch(payload: {
    name: string;
    academicYear: string;
    orgId?: string;
    departmentId?: string;
  }): Promise<BatchDTO> {
    const res = await apiRequest<BatchDTO>('/orgs/faculty/batches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async importStudentsCsv(batchId: string, csvText: string) {
    const res = await apiRequest<{
      createdCount: number;
      updatedCount: number;
      failedRows: Array<{ row: number; email?: string; reason: string }>;
    }>(`/users/faculty/batches/${batchId}/import-students`, {
      method: 'POST',
      body: JSON.stringify({ csvText }),
    });
    return res.data;
  },
};
