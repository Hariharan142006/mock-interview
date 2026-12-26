import {
  AuthTokens,
  LoginRequest,
  PortalType,
  RegisterRequest,
  UserProfile,
} from '@mock/types';
import { apiRequest, getStoredTokens, storeTokens } from './apiClient';

export interface AuthSessionResponse {
  user: UserProfile;
  tokens: AuthTokens;
}

export const authService = {
  async register(input: RegisterRequest): Promise<AuthSessionResponse> {
    const res = await apiRequest<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    storeTokens(res.data.tokens, res.data.user.role);
    return res.data;
  },

  async login(input: Omit<LoginRequest, 'portal'>): Promise<AuthSessionResponse> {
    const res = await apiRequest<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...input, portal: PortalType.CANDIDATE }),
    });
    storeTokens(res.data.tokens, res.data.user.role);
    return res.data;
  },

  async me(): Promise<UserProfile> {
    const res = await apiRequest<UserProfile>('/auth/me');
    return res.data;
  },

  async logout(): Promise<void> {
    const { refreshToken } = getStoredTokens();
    try {
      await apiRequest('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } finally {
      storeTokens(null);
    }
  },
};
