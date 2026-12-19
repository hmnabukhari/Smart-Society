import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout';
import { api, getApiErrorMessage } from '../../services/api';
import { ErrorBanner } from '../../components/common/CommonUI';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid registered email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post<{ success: boolean; message: string }>(
        '/auth/forgot-password',
        { email: trimmedEmail }
      );
      setSubmittedMessage(
        res.data?.message ||
          'If an account matches that email address, we have sent a password reset link. Please check your inbox and spam folder.'
      );
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Unable to process your request right now. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your registered email address and we will send you a secure, time-limited reset link."
    >
      {submittedMessage ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#B9D3C2] bg-[#EBF2ED] p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#1B4332] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-[#0F1E36] leading-relaxed">
              <p className="font-semibold text-[#1B4332] mb-1">Check your email</p>
              <p>{submittedMessage}</p>
              <p className="mt-2 text-xs text-slate-600">
                For your security, reset links expire after 30 minutes and can only be used once.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <Link
              to="/login"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Sign In</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                setSubmittedMessage('');
                setError('');
              }}
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F1E36] hover:bg-[#F7F6F2] transition-colors"
            >
              Send another reset link
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && <ErrorBanner message={error} />}

          <div>
            <label
              htmlFor="forgot-email"
              className="block text-xs font-semibold text-[#0F1E36] mb-1.5"
            >
              Registered Email Address
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="forgot-email"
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

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] transition-colors disabled:opacity-60"
          >
            <span>{submitting ? 'Sending Reset Link...' : 'Send Reset Link'}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-slate-600">
        Remembered your password?{' '}
        <Link
          to="/login"
          className="font-semibold text-[#1B4332] hover:text-[#143326] hover:underline"
        >
          Back to Sign In
        </Link>
      </p>
    </AuthLayout>
  );
}
