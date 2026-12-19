import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, Wrench } from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import { getDashboardPathForRole } from '../../routes/ProtectedRoute';
import { ErrorBanner } from '../../components/common/CommonUI';

const DEMO_ACCOUNTS = [
  {
    label: 'Resident',
    email: 'resident@smartsociety.edu',
    hint: 'Unit A-101',
    icon: Building2,
    iconClass: 'text-[#1B4332] bg-[#DCE8E0]',
  },
  {
    label: 'Vendor',
    email: 'vendor@smartsociety.edu',
    hint: 'Plumbing',
    icon: Wrench,
    iconClass: 'text-[#2D5A43] bg-[#EBF2ED]',
  },
  {
    label: 'Admin',
    email: 'admin@smartsociety.edu',
    hint: 'Management',
    icon: ShieldCheck,
    iconClass: 'text-[#0F1E36] bg-[#E2E8F0]',
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      if (!user?.role) {
        throw new Error('Login succeeded without a user role. Please verify your API configuration.');
      }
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
          <label htmlFor="login-email" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
            Email Address
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@smartsociety.edu"
              className="w-full rounded-xl border border-[#D5D1C7] bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#0F1E36] placeholder:text-slate-400"
            />
          </div>
        </div>

        <div>
          <label htmlFor="login-password" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
            Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-[#D5D1C7] bg-white pl-10 pr-10 py-2.5 text-sm text-[#0F1E36] placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-[#0F1E36]"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <div className="mt-1.5 flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-[#1B4332] hover:text-[#143326] hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] transition-colors disabled:opacity-60"
        >
          <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-[#EFECE4]">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0F1E36] mb-3">
          <KeyRound className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
          <span>Quick Demo Access (Oakridge Residences)</span>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {DEMO_ACCOUNTS.map((acc) => {
            const Icon = acc.icon;
            const isSelected = email.trim().toLowerCase() === acc.email;
            return (
              <button
                key={acc.label}
                type="button"
                onClick={() => fillDemo(acc.email)}
                className={`rounded-xl border px-2.5 py-2.5 text-left transition-all duration-150 ${
                  isSelected
                    ? 'border-[#1B4332] bg-[#EBF2ED] ring-1 ring-[#1B4332]/25'
                    : 'border-[#E6E4DD] bg-[#F7F6F2] hover:border-[#8FB89D] hover:bg-[#F2F7F4]'
                }`}
              >
                <div className={`inline-flex h-6 w-6 items-center justify-center rounded-lg mb-1.5 ${acc.iconClass}`}>
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
                <span className="block text-xs font-bold text-[#0F1E36]">{acc.label}</span>
                <span className="block text-[11px] text-slate-500 truncate">{acc.hint}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2.5 text-[11px] text-slate-500">
          Select a role above to populate demo credentials, then click Sign In.
        </p>
      </div>

      <p className="mt-6 text-center text-sm text-slate-600">
        New resident at Oakridge?{' '}
        <Link to="/register" className="font-semibold text-[#1B4332] hover:text-[#143326] hover:underline">
          Create a resident account
        </Link>
      </p>
    </AuthLayout>
  );
}
