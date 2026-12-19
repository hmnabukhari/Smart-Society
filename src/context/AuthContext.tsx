import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useQueryClient, type Query } from '@tanstack/react-query';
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

type Session = Pick<AuthContextValue, 'user' | 'resident' | 'society'>;
const signedOut: Session = { user: null, resident: null, society: null };

function identity(user: AuthUser | null): string | null {
  if (!user || !['resident', 'vendor', 'admin'].includes(user.role)) return null;
  const ids: (string | undefined)[] = [user._id, user.societyId];
  if (user.role === 'resident') ids.push(user.residentId);
  if (user.role === 'vendor') ids.push(user.vendorId);
  if (!ids.every(id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id))) return null;
  return [user.role, ...ids].join(':');
}

// Registration is the only explicitly public query. New keys default to private.
const privateQueries = {
  predicate: (query: Query) =>
    query.queryKey.length !== 1 || query.queryKey[0] !== 'public-units',
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const client = useQueryClient();
  const [{ user, resident, society }, setSession] = useState<Session>(signedOut);
  const [loading, setLoading] = useState(true);
  const owner = useRef<string | null>(null);
  const generation = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const changing = useRef(false);

  const begin = useCallback((explicit: boolean) => {
    const version = ++generation.current;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    changing.current = explicit;
    if (explicit) {
      setLoading(true);
      // Stop retries while the login/logout request is still pending.
      void client.cancelQueries(privateQueries);
    }
    return { signal: controller.signal, current: () => version === generation.current };
  }, [client]);

  const publish = useCallback((session: Session, token: string) => {
    const next = identity(session.user);
    if (owner.current !== next || !next) {
      // A same-role switch can reuse the mounted page and its local form state.
      // Commit the existing ProtectedRoute loading gate before changing ownership.
      if (owner.current) flushSync(() => setLoading(true));
      // Cancellation starts synchronously. Remove entries before exposing the new session.
      void client.cancelQueries(privateQueries, { silent: true });
      client.removeQueries(privateQueries);
      // Removing mutation records cannot undo submitted requests or their callbacks.
      client.getMutationCache().clear();
    }
    owner.current = next;
    pending.current = null;
    changing.current = false;
    setInMemoryToken(next ? token : '');
    setSession(next ? session : signedOut);
    setLoading(false);
  }, [client]);

  const restore = useCallback(async () => {
    if (changing.current) return;
    const request = begin(false);
    try {
      const { data } = await api.get('/auth/session', { signal: request.signal });
      if (!request.current()) return;
      publish({
        user: data.authenticated === false || !data.token ? null : data.user,
        resident: data.resident ?? null,
        society: data.society ?? null,
      }, data.token || '');
    } catch {
      if (request.current()) publish(signedOut, '');
    }
  }, [begin, publish]);

  useEffect(() => {
    void restore();
    return () => {
      generation.current++;
      pending.current?.abort();
    };
  }, [restore]);

  // Ignore refresh callbacks retained by a previous account's profile/settings request.
  const refreshSession = useCallback(async () => {
    if (identity(user) === owner.current) await restore();
  }, [user, restore]);

  const authenticate = async (action: 'login' | 'register', payload: unknown): Promise<AuthUser> => {
    const request = begin(true);
    try {
      const { data } = await api.post(`/auth/${action}`, payload, { signal: request.signal });
      if (!request.current()) throw new Error('This sign-in attempt was superseded.');
      if (!identity(data.user) || !data.token) {
        throw new Error(data.message || 'Authentication response did not include a valid user session.');
      }
      publish({
        user: data.user,
        resident: data.resident ?? null,
        society: data.society ?? null,
      }, data.token);
      return data.user;
    } catch (error) {
      if (request.current()) publish(signedOut, '');
      throw error;
    }
  };

  const login: AuthContextValue['login'] = (email, password) =>
    authenticate('login', { email, password });
  const register: AuthContextValue['register'] = payload => authenticate('register', payload);

  const logout = async (): Promise<void> => {
    const request = begin(true);
    try {
      await api.post('/auth/logout', undefined, { signal: request.signal });
    } catch {
      // Still clear the local session if the server is unreachable.
    } finally {
      if (request.current()) publish(signedOut, '');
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
