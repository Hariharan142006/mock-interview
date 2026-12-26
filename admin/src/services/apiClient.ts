import { ApiResponse, AuthTokens, UserProfile } from '@mock/types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

const ACCESS_KEY = 'mock_admin_access_token';
const REFRESH_KEY = 'mock_admin_refresh_token';

export function setAdminSessionCookies(role: string | null) {
  if (typeof document === 'undefined') return;
  if (role) {
    document.cookie = `mock_admin_auth=1; Path=/; SameSite=Lax`;
    document.cookie = `mock_admin_role=${encodeURIComponent(role)}; Path=/; SameSite=Lax`;
  } else {
    document.cookie = `mock_admin_auth=; Path=/; Max-Age=0`;
    document.cookie = `mock_admin_role=; Path=/; Max-Age=0`;
  }
}

export function getStoredAdminTokens(): { accessToken: string | null; refreshToken: string | null } {
  if (typeof window === 'undefined') return { accessToken: null, refreshToken: null };
  return {
    accessToken: localStorage.getItem(ACCESS_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY),
  };
}

export function storeAdminTokens(tokens: AuthTokens | null, role?: string) {
  if (typeof window === 'undefined') return;
  if (tokens) {
    localStorage.setItem(ACCESS_KEY, tokens.accessToken);
    localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
    if (role) setAdminSessionCookies(role);
  } else {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    setAdminSessionCookies(null);
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const { refreshToken } = getStoredAdminTokens();
    if (!refreshToken) return null;

    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) {
      storeAdminTokens(null);
      return null;
    }

    const payload = (await res.json()) as ApiResponse<{
      user: UserProfile;
      tokens: AuthTokens;
    }>;
    storeAdminTokens(payload.data.tokens, payload.data.user.role);
    return payload.data.tokens.accessToken;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function adminApiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOnAuth = true
): Promise<ApiResponse<T>> {
  const { accessToken } = getStoredAdminTokens();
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
      return adminApiRequest<T>(path, options, false);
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
    throw new Error(
      fieldDetails
        ? `${data.message || 'Validation failed'} (${fieldDetails})`
        : data.message || `Request failed (${response.status})`
    );
  }

  return data as ApiResponse<T>;
}
