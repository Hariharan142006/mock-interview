'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { UserProfile, UserRole } from '@mock/types';
import { adminAuthService } from '@/services/auth.service';
import {
  getStoredAdminTokens,
  setAdminSessionCookies,
  storeAdminTokens,
} from '@/services/apiClient';

export interface AdminAuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  setUser: (user: UserProfile | null) => void;
  logout: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    const { accessToken } = getStoredAdminTokens();
    if (!accessToken) {
      setAdminSessionCookies(null);
      setLoading(false);
      return;
    }

    try {
      const profile = await adminAuthService.me();
      if (profile.role !== UserRole.SUPER_ADMIN) {
        storeAdminTokens(null);
        setUser(null);
      } else {
        setUser(profile);
        setAdminSessionCookies(profile.role);
      }
    } catch {
      storeAdminTokens(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const logout = useCallback(async () => {
    await adminAuthService.logout();
    setUser(null);
  }, []);

  return (
    <AdminAuthContext.Provider value={{ user, loading, setUser, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
};

export function useAdminAuthContext(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuthContext must be used within AdminAuthProvider');
  }
  return ctx;
}
