import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { api, getApiErrorMessage, type UnitItem } from '../../services/api';
import { ErrorBanner } from '../../components/common/CommonUI';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [unitId, setUnitId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { data: units = [] } = useQuery<UnitItem[]>({
    queryKey: ['public-units'],
    queryFn: async () => {
      const res = await api.get('/units');
      return res.data.data;
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (phone.trim().length < 7) {
      setError('Please enter a valid contact phone number.');
      return;
    }
    if (!unitId) {
      setError('Please select your residential block and unit.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        phone: phone.trim(),
        unitId,
      });
      navigate('/resident/dashboard', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Registration failed. Please verify your details.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Resident Registration"
      subtitle="Register your household unit to book verified services and track complaints."
      heroImage="/src/assets/images/register_estate_terrace_1796675122423.jpg"
      heroAlt="Oakridge Residences limestone terrace residences and landscaped cypress walkways at dusk"
      heroEyebrow="Welcome Home to Oakridge"
      heroHeadline="Seamless unit onboarding, verified home care, and live status alerts."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && <ErrorBanner message={error} />}

        <div>
          <label htmlFor="reg-name" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
            Full Name
          </label>
          <input
            id="reg-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Bilal Ahmed"
            className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="reg-email" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="bilal@example.com"
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
          <div>
            <label htmlFor="reg-phone" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Phone Number
            </label>
            <input
              id="reg-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+92-300-1234567"
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-unit" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
            Residential Block & Unit
          </label>
          <select
            id="reg-unit"
            required
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
          >
            <option value="">Select your apartment / unit...</option>
            {units.map((u) => (
              <option key={u._id} value={u._id}>
                {u.block} · Unit {u.unitNumber} ({u.unitType})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="reg-pass" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="reg-pass"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 pr-10 text-sm text-[#0F1E36]"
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
            <label htmlFor="reg-confirm" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Confirm Password
            </label>
            <input
              id="reg-confirm"
              type={showPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] transition-colors disabled:opacity-60"
        >
          <span>{submitting ? 'Creating Account...' : 'Register Account'}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-[#1B4332] hover:text-[#143326] hover:underline">
          Sign in instead
        </Link>
      </p>
    </AuthLayout>
  );
}
