import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
} from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout';
import { api, getApiErrorMessage } from '../../services/api';
import { ErrorBanner } from '../../components/common/CommonUI';

function StrengthItem({ met, label }: { met: boolean; label: string }) {
  return (
    <li
      className={`flex items-center gap-2 text-xs ${
        met ? 'text-[#1B4332] font-medium' : 'text-slate-500'
      }`}
    >
      <span
        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
          met
            ? 'border-[#1B4332] bg-[#1B4332] text-white'
            : 'border-[#D5D1C7] bg-white text-transparent'
        }`}
      >
        <Check className="w-2.5 h-2.5" aria-hidden="true" />
      </span>
      <span>{label}</span>
    </li>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = (searchParams.get('token') || '').trim();

  const [checkingToken, setCheckingToken] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resetDone, setResetDone] = useState(false);

  const checks = {
    minLength: newPassword.length >= 8,
    hasUppercase: /[A-Z]/.test(newPassword),
    hasLowercase: /[a-z]/.test(newPassword),
    hasNumber: /[0-9]/.test(newPassword),
    matches: Boolean(newPassword) && newPassword === confirmPassword,
  };

  useEffect(() => {
    let cancelled = false;

    const verifyToken = async () => {
      if (!token) {
        setTokenValid(false);
        setTokenError('No password reset token was found in this link. Please request a new reset email.');
        setCheckingToken(false);
        return;
      }

      setCheckingToken(true);
      try {
        await api.get('/auth/reset-password/verify', { params: { token } });
        if (!cancelled) {
          setTokenValid(true);
          setTokenError('');
        }
      } catch (err) {
        if (!cancelled) {
          setTokenValid(false);
          setTokenError(
            getApiErrorMessage(
              err,
              'This password reset link is invalid or has expired. Please request a new one.'
            )
          );
        }
      } finally {
        if (!cancelled) {
          setCheckingToken(false);
        }
      }
    };

    void verifyToken();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!resetDone) return;
    const timer = window.setTimeout(() => {
      navigate('/login', { replace: true });
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [resetDone, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!checks.minLength) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!checks.hasUppercase) {
      setError('Password must include at least one uppercase letter.');
      return;
    }
    if (!checks.hasLowercase) {
      setError('Password must include at least one lowercase letter.');
      return;
    }
    if (!checks.hasNumber) {
      setError('Password must include at least one number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', {
        token,
        newPassword,
        confirmPassword,
      });
      setResetDone(true);
    } catch (err) {
      const msg = getApiErrorMessage(
        err,
        'Unable to reset your password right now. Please try again.'
      );
      setError(msg);
      if (/expired|already been used|invalid|no longer valid/i.test(msg)) {
        setTokenValid(false);
        setTokenError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Create a strong new password to regain access to your SmartSociety account."
    >
      {checkingToken ? (
        <div className="py-10 flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
          <Loader2 className="w-6 h-6 text-[#1B4332] animate-spin" aria-hidden="true" />
          <span>Verifying your password reset link...</span>
        </div>
      ) : resetDone ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#B9D3C2] bg-[#EBF2ED] p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#1B4332] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-[#0F1E36] leading-relaxed">
              <p className="font-semibold text-[#1B4332] mb-1">Password reset complete</p>
              <p>
                Your password has been updated securely. Redirecting you to Sign In...
              </p>
            </div>
          </div>

          <Link
            to="/login"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] transition-colors"
          >
            <span>Go to Sign In</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      ) : !tokenValid ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-amber-950 leading-relaxed">
              <p className="font-semibold mb-1">Reset link unavailable</p>
              <p>{tokenError}</p>
            </div>
          </div>

          <div className="space-y-2.5">
            <Link
              to="/forgot-password"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] transition-colors"
            >
              <span>Request a New Reset Link</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to="/login"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#D5D1C7] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F1E36] hover:bg-[#F7F6F2] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && <ErrorBanner message={error} />}

          <div>
            <label
              htmlFor="reset-new-password"
              className="block text-xs font-semibold text-[#0F1E36] mb-1.5"
            >
              New Password
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="reset-new-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter a strong new password"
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
          </div>

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="block text-xs font-semibold text-[#0F1E36] mb-1.5"
            >
              Confirm Password
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="reset-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                className="w-full rounded-xl border border-[#D5D1C7] bg-white pl-10 pr-10 py-2.5 text-sm text-[#0F1E36] placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-[#0F1E36]"
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] p-3">
            <p className="text-[11px] font-semibold text-[#0F1E36] mb-2">Password requirements</p>
            <ul className="space-y-1.5">
              <StrengthItem met={checks.minLength} label="At least 8 characters" />
              <StrengthItem met={checks.hasUppercase} label="At least one uppercase letter (A-Z)" />
              <StrengthItem met={checks.hasLowercase} label="At least one lowercase letter (a-z)" />
              <StrengthItem met={checks.hasNumber} label="At least one number (0-9)" />
              <StrengthItem met={checks.matches} label="Passwords match" />
            </ul>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] transition-colors disabled:opacity-60"
          >
            <span>{submitting ? 'Updating Password...' : 'Reset Password'}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      )}

      {!resetDone && tokenValid && !checkingToken && (
        <p className="mt-6 text-center text-sm text-slate-600">
          Back to{' '}
          <Link
            to="/login"
            className="font-semibold text-[#1B4332] hover:text-[#143326] hover:underline"
          >
            Sign In
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}
