import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setInMemoryToken, type AuthUser } from '../services/api';

interface ResidentProfile {
  _id: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  block: string;
  unitNumber: string;
  unitId?: {
    _id: string;
    block: string;
    unitNumber: string;
    floor: number;
    unitType: string;
    address: string;
  };
}

interface AuthContextValue {
  user: AuthUser | null;
  resident: ResidentProfile | null;
  society: {
    _id: string;
    name: string;
    code: string;
    address: string;
    city: string;
    blocks: string[];
    emailNotificationsEnabled?: boolean;
  } | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    unitId: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [resident, setResident] = useState<ResidentProfile | null>(null);
  const [society, setSociety] = useState<AuthContextValue['society']>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const res = await api.get('/auth/session');
      if (res.data?.user?.role) {
        if (res.data.token) {
          setInMemoryToken(res.data.token);
        }
        setUser(res.data.user);
        setResident(res.data.resident || null);
        setSociety(res.data.society || null);
      } else {
        setInMemoryToken('');
        setUser(null);
        setResident(null);
      }
    } catch {
      setInMemoryToken('');
      setUser(null);
      setResident(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = async (email: string, password: string): Promise<AuthUser> => {
    const res = await api.post('/auth/login', { email, password });
    const loggedInUser = res.data?.user as AuthUser | undefined;
    const token = res.data?.token as string | undefined;
    if (!loggedInUser?.role || !token) {
      throw new Error(
        res.data?.message ||
          'Authentication response did not include a valid user session. Verify the backend API server and VITE_API_URL in preview mode.'
      );
    }
    setInMemoryToken(token);
    setUser(loggedInUser);
    setResident(res.data.resident || null);
    setSociety(res.data.society || null);
    return loggedInUser;
  };

  const register = async (payload: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    unitId: string;
  }): Promise<AuthUser> => {
    const res = await api.post('/auth/register', payload);
    const createdUser = res.data?.user as AuthUser | undefined;
    const token = res.data?.token as string | undefined;
    if (!createdUser?.role || !token) {
      throw new Error(
        res.data?.message ||
          'Registration response did not include a valid user session. Verify the backend API server and VITE_API_URL in preview mode.'
      );
    }
    setInMemoryToken(token);
    setUser(createdUser);
    setResident(res.data.resident || null);
    setSociety(res.data.society || null);
    return createdUser;
  };

  const logout = async (): Promise<void> => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Clear local session cleanly even if the server is temporarily unreachable
    } finally {
      setInMemoryToken('');
      setUser(null);
      setResident(null);
      setSociety(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, resident, society, loading, login, register, logout, refreshSession }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
