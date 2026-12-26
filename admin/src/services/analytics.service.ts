import { AdminAnalyticsDTO } from '@mock/types';
import { adminApiRequest, getStoredAdminTokens } from './apiClient';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export const adminAnalyticsService = {
  async getOverview(): Promise<AdminAnalyticsDTO> {
    const res = await adminApiRequest<AdminAnalyticsDTO>('/analytics/admin/overview');
    return res.data;
  },

  async downloadReport(format: 'pdf' | 'excel' | 'csv') {
    const { accessToken } = getStoredAdminTokens();
    const res = await fetch(`${API_BASE}/analytics/reports/admin/export?format=${format}`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
    if (!res.ok) throw new Error('Report download failed');
    const blob = await res.blob();
    const ext = format === 'excel' ? 'xlsx' : format;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `platform-report.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
