import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner } from '../../components/common/CommonUI';
import { NotificationPreferenceCard } from '../../components/common/NotificationPreferenceCard';
import { ChangePasswordCard } from '../../components/common/ChangePasswordCard';

interface NotificationSettingsResponse {
  emailNotificationsEnabled: boolean;
  societyEmailNotificationsEnabled: boolean;
  brevoConfigured: boolean;
}

export function AdminSettingsPage() {
  const { society, refreshSession } = useAuth();
  const queryClient = useQueryClient();
  const [savingSociety, setSavingSociety] = useState(false);
  const [societyError, setSocietyError] = useState('');
  const [societyFeedback, setSocietyFeedback] = useState('');

  const { data: settings } = useQuery<NotificationSettingsResponse>({
    queryKey: ['notification-settings'],
    queryFn: async () => {
      const res = await api.get('/auth/notifications');
      return res.data.data;
    },
  });

  const societyEnabled =
    settings?.societyEmailNotificationsEnabled ?? society?.emailNotificationsEnabled !== false;

  const handleToggleSociety = async () => {
    setSocietyError('');
    setSocietyFeedback('');
    setSavingSociety(true);
    try {
      const nextValue = !societyEnabled;
      const res = await api.patch('/auth/society-notifications', {
        emailNotificationsEnabled: nextValue,
      });
      await Promise.all([
        refreshSession(),
        queryClient.invalidateQueries({ queryKey: ['notification-settings'] }),
      ]);
      setSocietyFeedback(
        res.data?.message || `Society-wide email notifications turned ${nextValue ? 'ON' : 'OFF'}.`
      );
    } catch (err) {
      setSocietyError(getApiErrorMessage(err));
    } finally {
      setSavingSociety(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Admin Settings & Email Controls
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage society-wide Brevo email delivery, your personal admin alerts, and account security.
        </p>
      </div>

      {/* Society-Wide Master Email Switch */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <MailCheck className="w-4 h-4 text-sky-700" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Society-Wide Email Notifications (Brevo)
              </h2>
            </div>
            <p className="text-xs text-slate-500 max-w-xl">
              Master switch for automated transactional emails across {society?.name || 'the society'}.
              When ON, residents and vendors can still individually toggle their own preference.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span
              className={`text-xs font-semibold ${
                societyEnabled ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {societyEnabled ? 'ON' : 'OFF'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={societyEnabled}
              aria-label="Toggle society-wide email notifications"
              disabled={savingSociety}
              onClick={handleToggleSociety}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:opacity-60 ${
                societyEnabled ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  societyEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {societyError && <ErrorBanner message={societyError} />}
        {societyFeedback && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800">
            {societyFeedback}
          </div>
        )}
      </section>

      {/* Personal Admin Email Alert Preference */}
      <NotificationPreferenceCard role="admin" />

      {/* Admin Password Update */}
      <ChangePasswordCard />
    </div>
  );
}
