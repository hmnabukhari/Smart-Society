import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api, getApiErrorMessage } from '../../services/api';
import { ErrorBanner } from '../../components/common/CommonUI';
import { ChangePasswordCard } from '../../components/common/ChangePasswordCard';
import { NotificationPreferenceCard } from '../../components/common/NotificationPreferenceCard';

export function ResidentProfilePage() {
  const { user, resident, society, refreshSession } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedMsg('');
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await api.put('/auth/profile', { fullName: fullName.trim(), phone: phone.trim() });
      await refreshSession();
      setSavedMsg('Profile updated successfully.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Resident Profile & Unit</h1>
        <p className="mt-1 text-sm text-slate-600">
          Update your contact information and inspect your registered residential unit details.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-4">Residential Unit Information</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Society</p>
            <p className="mt-1 font-medium text-slate-900">{society?.name || 'Oakridge Residences'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Block & Unit</p>
            <p className="mt-1 font-medium text-slate-900">
              {resident ? `${resident.block} · Unit ${resident.unitNumber}` : 'Not assigned'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Unit Address</p>
            <p className="mt-1 font-medium text-slate-900">{resident?.address || '—'}</p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-4">Personal Contact Details</h2>
        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          {savedMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
              {savedMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone Number
              </label>
              <input
                id="prof-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-email" className="block text-xs font-medium text-slate-700 mb-1">
              Email Address
            </label>
            <input
              id="prof-email"
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </section>

      <NotificationPreferenceCard role="resident" />

      <ChangePasswordCard />
    </div>
  );
}
