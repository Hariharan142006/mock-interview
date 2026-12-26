import { AuthTokens, PortalType, UserProfile } from '@mock/types';
import { adminApiRequest, getStoredAdminTokens, storeAdminTokens } from './apiClient';

export interface AdminAuthResponse {
  user: UserProfile;
  tokens: AuthTokens;
}

export const adminAuthService = {
  async login(email: string, password: string): Promise<AdminAuthResponse> {
    const res = await adminApiRequest<AdminAuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, portal: PortalType.ADMIN }),
    });
    storeAdminTokens(res.data.tokens, res.data.user.role);
    return res.data;
  },

  async me(): Promise<UserProfile> {
    const res = await adminApiRequest<UserProfile>('/auth/me');
    return res.data;
  },

  async logout(): Promise<void> {
    const { refreshToken } = getStoredAdminTokens();
    try {
      await adminApiRequest('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } finally {
      storeAdminTokens(null);
    }
  },
};
