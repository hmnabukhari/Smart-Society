import { useState } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminScope } from './AdminDashboard';
import { CheckCircle2, MailCheck } from 'lucide-react';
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
  return <AdminScope page={Settings} />;
}

function Settings({ scope }: { scope: string }) {
  const { society, refreshSession } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['notification-settings', scope];
  const mutationKey = ['society-notifications', scope];
  const savingSociety = useIsMutating({ mutationKey }) > 0;
  const [societyError, setSocietyError] = useState('');
  const [societyFeedback, setSocietyFeedback] = useState('');

  const { data: settings } = useQuery<NotificationSettingsResponse>({
    queryKey,
    queryFn: async ({ signal }) => {
      const res = await api.get('/auth/notifications', { signal });
      return res.data.data;
    },
  });

  const societyEnabled =
    settings?.societyEmailNotificationsEnabled ?? society?.emailNotificationsEnabled !== false;

  // AuthContext removes the original entry even if the next login reuses its key.
  const currentQuery = () => queryClient.getQueryCache().find({ queryKey });
  const toggle = useMutation({
    mutationKey,
    retry: false,
    networkMode: 'always',
    onMutate: currentQuery,
    mutationFn: async (nextValue: boolean) => {
      const res = await api.patch('/auth/society-notifications', {
        emailNotificationsEnabled: nextValue,
      });
      return res.data?.message;
    },
    onSuccess: async (message, nextValue, owner) => {
      if (!owner || currentQuery() !== owner) return;
      await refreshSession();
      if (currentQuery() !== owner) return;
      await queryClient.invalidateQueries({ queryKey });
      if (currentQuery() !== owner) return;
      setSocietyFeedback(
        message || `Society-wide email notifications turned ${nextValue ? 'ON' : 'OFF'}.`
      );
    },
    onError: (err, _, owner) => {
      if (owner && currentQuery() === owner) setSocietyError(getApiErrorMessage(err));
    },
  });

  const handleToggleSociety = () => {
    if (queryClient.isMutating({ mutationKey })) return;
    setSocietyError('');
    setSocietyFeedback('');
    toggle.mutate(!societyEnabled);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
          Admin Settings & Email Controls
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage society-wide Brevo email delivery, your personal admin alerts, and account security.
        </p>
      </div>

      {/* Society-Wide Master Email Switch */}
      <section className="surface-card rounded-2xl p-6 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                societyEnabled ? 'bg-[#EBF2ED] text-[#1B4332]' : 'bg-[#F4F3EE] text-slate-500'
              }`}
            >
              <MailCheck className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-base font-bold text-[#0F1E36]">
                Society-Wide Email Notifications (Brevo)
              </h2>
              <p className="text-xs text-slate-500 max-w-xl leading-relaxed">
                Master switch for automated transactional emails across {society?.name || 'the society'}.
                When ON, residents and vendors can still individually toggle their own preference.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
            <span
              className={`text-xs font-bold tracking-wide ${
                societyEnabled ? 'text-[#1B4332]' : 'text-slate-500'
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
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:ring-offset-2 disabled:opacity-60 ${
                societyEnabled ? 'bg-[#1B4332]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                  societyEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {societyError && <ErrorBanner message={societyError} />}
        {societyFeedback && (
          <div className="flex items-center gap-2 rounded-xl border border-[#B9D3C2] bg-[#EBF2ED] px-4 py-2 text-xs font-medium text-[#1B4332]">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#1B4332]" aria-hidden="true" />
            <span>{societyFeedback}</span>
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
