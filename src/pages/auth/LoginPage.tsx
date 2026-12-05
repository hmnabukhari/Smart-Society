import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound, Lock, Mail } from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import { getDashboardPathForRole } from '../../routes/ProtectedRoute';
import { ErrorBanner } from '../../components/common/CommonUI';

const DEMO_ACCOUNTS = [
  { label: 'Resident', email: 'resident@smartsociety.edu', hint: 'Unit A-101' },
  { label: 'Vendor', email: 'vendor@smartsociety.edu', hint: 'Plumbing' },
  { label: 'Admin', email: 'admin@smartsociety.edu', hint: 'Management' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      navigate(getDashboardPathForRole(user.role), { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to sign in. Please verify your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('SmartSociety@2026');
    setError('');
  };

  return (
    <AuthLayout
      title="Sign in to SmartSociety"
      subtitle="Access your residential portal, service bookings, or management console."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && <ErrorBanner message={error} />}

        <div>
          <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1.5">
            Email Address
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@smartsociety.edu"
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1.5">
            Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors disabled:opacity-60"
        >
          <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>

      <div className="mt-7 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2.5">
          <KeyRound className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          <span>Demo Accounts (Oakridge Residences)</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.label}
              type="button"
              onClick={() => fillDemo(acc.email)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left hover:border-slate-400 transition-colors"
            >
              <span className="block text-xs font-semibold text-slate-900">{acc.label}</span>
              <span className="block text-[11px] text-slate-500 truncate">{acc.hint}</span>
            </button>
          ))}
        </div>
        <p className="mt-2.5 text-[11px] text-slate-500">
          Select a role above to populate credentials, then click Sign In.
        </p>
      </div>

      <p className="mt-6 text-center text-sm text-slate-600">
        New resident at Oakridge?{' '}
        <Link to="/register" className="font-semibold text-slate-900 hover:underline">
          Create a resident account
        </Link>
      </p>
    </AuthLayout>
  );
}
