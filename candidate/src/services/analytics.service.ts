import {
  FacultyBatchAnalyticsDTO,
  LeaderboardEntryDTO,
  StudentDashboardAnalyticsDTO,
} from '@mock/types';
import { apiRequest, getStoredTokens } from './apiClient';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

async function downloadFile(path: string, filename: string) {
  const { accessToken } = getStoredTokens();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (!res.ok) throw new Error('Download failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const analyticsService = {
  async getStudentDashboard(): Promise<StudentDashboardAnalyticsDTO> {
    const res = await apiRequest<StudentDashboardAnalyticsDTO>('/analytics/student/dashboard');
    return res.data;
  },

  async getLeaderboard(
    scope: 'batch' | 'department' | 'college'
  ): Promise<LeaderboardEntryDTO[]> {
    const res = await apiRequest<LeaderboardEntryDTO[]>(
      `/analytics/leaderboard?scope=${scope}`
    );
    return res.data;
  },

  async getFacultyBatchAnalytics(batchId: string): Promise<FacultyBatchAnalyticsDTO> {
    const res = await apiRequest<FacultyBatchAnalyticsDTO>(
      `/analytics/faculty/batch/${batchId}`
    );
    return res.data;
  },

  async listFacultySubmissions(params?: { batchId?: string; roundType?: number }) {
    const qs = new URLSearchParams();
    if (params?.batchId) qs.set('batchId', params.batchId);
    if (params?.roundType) qs.set('roundType', String(params.roundType));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<
      Array<{
        id: string;
        student: { _id: string; name: string; email: string; rollNumber?: string };
        roundType: number;
        status: string;
        finalScore: number;
        originalScore?: number;
        overriddenScore?: number;
        overrideReason?: string;
        maxPossibleScore: number;
        submittedAt?: string;
      }>
    >(`/analytics/faculty/submissions${suffix}`);
    return res.data;
  },

  async overrideScore(attemptId: string, overriddenScore: number, reason: string) {
    const res = await apiRequest(`/evaluations/attempts/${attemptId}/override`, {
      method: 'PATCH',
      body: JSON.stringify({ overriddenScore, reason }),
    });
    return res.data;
  },

  downloadStudentScorecardPdf(attemptId: string) {
    return downloadFile(
      `/analytics/reports/student-scorecard/${attemptId}/pdf`,
      `scorecard-${attemptId}.pdf`
    );
  },

  downloadFacultyBatchExcel(batchId: string) {
    return downloadFile(
      `/analytics/reports/faculty-batch/${batchId}/excel`,
      `batch-${batchId}-report.xlsx`
    );
  },

  downloadFacultyBatchPdf(batchId: string) {
    return downloadFile(
      `/analytics/reports/faculty-batch/${batchId}/pdf`,
      `batch-${batchId}-report.pdf`
    );
  },
};
