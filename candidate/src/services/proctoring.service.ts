import { ProctoringRecordResultDTO, ProctoringViolationType } from '@mock/types';
import { apiRequest } from './apiClient';

export const proctoringService = {
  async recordEvent(
    attemptId: string,
    payload: {
      type: ProctoringViolationType;
      metadata?: Record<string, unknown>;
      snapshotAssetId?: string;
    }
  ): Promise<ProctoringRecordResultDTO> {
    const res = await apiRequest<ProctoringRecordResultDTO>(
      `/proctoring/${attemptId}/event`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async uploadSnapshot(blob: Blob): Promise<{ id: string; streamUrl: string }> {
    const formData = new FormData();
    formData.append('category', 'SNAPSHOT');
    formData.append('file', blob, `snapshot-${Date.now()}.jpg`);
    const res = await apiRequest<{ id: string; streamUrl: string }>('/media/upload', {
      method: 'POST',
      body: formData,
    });
    return res.data;
  },
};
