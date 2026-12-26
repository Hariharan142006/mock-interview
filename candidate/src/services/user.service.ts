import { UpdateProfileRequest, UserProfile } from '@mock/types';
import { apiRequest } from './apiClient';

export const userService = {
  async getProfile(): Promise<UserProfile> {
    const res = await apiRequest<UserProfile>('/users/profile');
    return res.data;
  },

  async updateProfile(payload: UpdateProfileRequest): Promise<UserProfile> {
    const res = await apiRequest<UserProfile>('/users/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};
