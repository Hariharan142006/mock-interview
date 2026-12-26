import { UserRole } from './auth.types';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  rollNumber?: string;
  orgId?: string;
  departmentId?: string;
  batchId?: string;
  year?: number;
  skills: string[];
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileRequest {
  name?: string;
  rollNumber?: string;
  year?: number;
  skills?: string[];
}
