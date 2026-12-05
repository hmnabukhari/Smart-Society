import { useState } from 'react';
import { Bell } from 'lucide-react';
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
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-slate-700" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Email Notifications</h2>
          </div>
          <p className="text-xs text-slate-500 max-w-xl">{ROLE_DESCRIPTIONS[role]}</p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`text-xs font-semibold ${
              enabled ? 'text-emerald-700' : 'text-slate-500'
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
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:opacity-60 ${
              enabled ? 'bg-emerald-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
    </section>
  );
}
