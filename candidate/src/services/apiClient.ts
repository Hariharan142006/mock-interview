import { ApiResponse, AuthTokens, UserProfile } from '@mock/types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

const ACCESS_KEY = 'mock_candidate_access_token';
const REFRESH_KEY = 'mock_candidate_refresh_token';

export function setCandidateSessionCookies(role: string | null) {
  if (typeof document === 'undefined') return;
  if (role) {
    document.cookie = `mock_candidate_auth=1; Path=/; SameSite=Lax`;
    document.cookie = `mock_candidate_role=${encodeURIComponent(role)}; Path=/; SameSite=Lax`;
  } else {
    document.cookie = `mock_candidate_auth=; Path=/; Max-Age=0`;
    document.cookie = `mock_candidate_role=; Path=/; Max-Age=0`;
  }
}

export function getStoredTokens(): { accessToken: string | null; refreshToken: string | null } {
  if (typeof window === 'undefined') return { accessToken: null, refreshToken: null };
  return {
    accessToken: localStorage.getItem(ACCESS_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY),
  };
}

export function storeTokens(tokens: AuthTokens | null, role?: string) {
  if (typeof window === 'undefined') return;
  if (tokens) {
    localStorage.setItem(ACCESS_KEY, tokens.accessToken);
    localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
    if (role) setCandidateSessionCookies(role);
  } else {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    setCandidateSessionCookies(null);
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const { refreshToken } = getStoredTokens();
    if (!refreshToken) return null;

    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) {
      storeTokens(null);
      return null;
    }

    const payload = (await res.json()) as ApiResponse<{
      user: UserProfile;
      tokens: AuthTokens;
    }>;
    storeTokens(payload.data.tokens, payload.data.user.role);
    return payload.data.tokens.accessToken;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOnAuth = true
): Promise<ApiResponse<T>> {
  const { accessToken } = getStoredTokens();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401 && retryOnAuth) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      return apiRequest<T>(path, options, false);
    }
  }

  const data = await response.json().catch(() => ({
    success: false,
    message: 'Unexpected server response',
  }));

  if (!response.ok) {
    const fieldDetails =
      data.details && typeof data.details === 'object'
        ? Object.entries(data.details as Record<string, string[]>)
            .flatMap(([field, msgs]) =>
              Array.isArray(msgs) && msgs.length > 0 ? [`${field}: ${msgs[0]}`] : []
            )
            .join('; ')
        : '';
    throw new ApiClientError(
      fieldDetails
        ? `${data.message || 'Validation failed'} (${fieldDetails})`
        : data.message || `Request failed (${response.status})`,
      response.status,
      typeof data.code === 'string' ? data.code : undefined
    );
  }

  return data as ApiResponse<T>;
}
