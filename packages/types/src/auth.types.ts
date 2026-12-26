export enum UserRole {
  STUDENT = 'STUDENT',
  FACULTY = 'FACULTY',
  SUPER_ADMIN = 'SUPER_ADMIN',
}

export enum PortalType {
  CANDIDATE = 'CANDIDATE',
  ADMIN = 'ADMIN',
}

export interface JwtAccessPayload {
  sub: string;
  role: UserRole;
  portal: PortalType;
  orgId?: string;
  departmentId?: string;
  batchId?: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  rollNumber?: string;
  year?: number;
  skills?: string[];
  orgId?: string;
  departmentId?: string;
  batchId?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  portal: PortalType;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}
