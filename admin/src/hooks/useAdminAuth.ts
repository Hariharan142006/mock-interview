'use client';

import { useAdminAuthContext } from '@/stores/auth.store';

export function useAdminAuth() {
  return useAdminAuthContext();
}
