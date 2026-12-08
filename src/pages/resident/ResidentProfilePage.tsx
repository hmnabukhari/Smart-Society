import React, { useState } from 'react';
import { Building2, CheckCircle2, UserCircle } from 'lucide-react';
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
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
          Resident Profile & Unit
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Update your contact information and inspect your registered residential unit details.
        </p>
      </div>

      <section className="surface-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
            <Building2 className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-[#0F1E36]">Residential Unit Information</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-3 border-t border-[#EFECE4] text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Society</p>
            <p className="mt-1 font-semibold text-[#0F1E36]">{society?.name || 'Oakridge Residences'}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Block & Unit</p>
            <p className="mt-1 font-semibold text-[#0F1E36]">
              {resident ? `${resident.block} · Unit ${resident.unitNumber}` : 'Not assigned'}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Unit Address</p>
            <p className="mt-1 font-semibold text-[#0F1E36]">{resident?.address || '—'}</p>
          </div>
        </div>
      </section>

      <section className="surface-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F1E36]/8 text-[#0F1E36]">
            <UserCircle className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-[#0F1E36]">Personal Contact Details</h2>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-[#B9D3C2] bg-[#EBF2ED] px-4 py-2.5 text-sm font-medium text-[#1B4332]">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#1B4332]" aria-hidden="true" />
              <span>{savedMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Phone Number
              </label>
              <input
                id="prof-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-email" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Email Address
            </label>
            <input
              id="prof-email"
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-60 transition-colors"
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
