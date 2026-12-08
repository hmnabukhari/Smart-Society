import { useState } from 'react';
import { Bell, CheckCircle2 } from 'lucide-react';
import { api, getApiErrorMessage, type UserRole } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner } from './CommonUI';

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  resident:
    'Receive email notifications for booking confirmations, vendor job updates, complaint progress, and security alerts.',
  vendor:
    'Receive email notifications for new service booking requests, resident cancellations, ratings/reviews, and account updates.',
  admin:
    'Receive email alerts for critical emergency safety complaints, low vendor ratings, and account security updates.',
};

export function NotificationPreferenceCard({ role }: { role: UserRole }) {
  const { user, refreshSession } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const enabled = user?.emailNotificationsEnabled !== false;

  const handleToggle = async () => {
    setError('');
    setFeedback('');
    setSaving(true);
    try {
      const nextValue = !enabled;
      const res = await api.patch('/auth/notifications', {
        emailNotificationsEnabled: nextValue,
      });
      await refreshSession();
      setFeedback(
        res.data?.message || `Email notifications turned ${nextValue ? 'ON' : 'OFF'}.`
      );
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="surface-card rounded-2xl p-6 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              enabled ? 'bg-[#EBF2ED] text-[#1B4332]' : 'bg-[#F4F3EE] text-slate-500'
            }`}
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-base font-bold text-[#0F1E36]">Email Notifications</h2>
            <p className="text-xs text-slate-500 max-w-xl leading-relaxed">{ROLE_DESCRIPTIONS[role]}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
          <span
            className={`text-xs font-bold tracking-wide ${
              enabled ? 'text-[#1B4332]' : 'text-slate-500'
            }`}
          >
            {enabled ? 'ON' : 'OFF'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Toggle personal email notifications"
            disabled={saving}
            onClick={handleToggle}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:ring-offset-2 disabled:opacity-60 ${
              enabled ? 'bg-[#1B4332]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-[#B9D3C2] bg-[#EBF2ED] px-4 py-2 text-xs font-medium text-[#1B4332]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#1B4332]" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}
    </section>
  );
}
