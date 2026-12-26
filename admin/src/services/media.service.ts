import { ApiResponse, MediaAssetDTO, MediaCategory } from '@mock/types';
import { adminApiRequest, getStoredAdminTokens } from './apiClient';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export const adminMediaService = {
  async upload(
    file: File,
    category: Extract<MediaCategory, 'LISTENING_AUDIO' | 'PROMPT_IMAGE'>
  ): Promise<MediaAssetDTO> {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);

    const res = await adminApiRequest<MediaAssetDTO>('/media/upload', {
      method: 'POST',
      body: form,
    });
    return res.data;
  },

  async getMetadata(assetId: string): Promise<MediaAssetDTO> {
    const res = await adminApiRequest<MediaAssetDTO>(`/media/${assetId}`);
    return res.data;
  },

  async fetchAuthenticatedMediaUrl(assetId: string): Promise<string> {
    const fetchWithToken = () => {
      const { accessToken } = getStoredAdminTokens();
      return fetch(`${API_BASE}/media/${assetId}/stream`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      });
    };

    let response = await fetchWithToken();
    if (response.status === 401) {
      await adminApiRequest('/auth/me').catch(() => undefined);
      response = await fetchWithToken();
    }

    if (!response.ok) {
      throw new Error('Failed to load media preview');
    }
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  },
};

export function isValidMediaId(assetId?: string | null): assetId is string {
  return Boolean(assetId && assetId.trim().length > 0);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export type AdminMediaResponse = ApiResponse<MediaAssetDTO>;
