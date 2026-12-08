import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase } from 'lucide-react';
import { api, getApiErrorMessage, type BookingItem } from '../../services/api';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from '../../components/common/CommonUI';
import { formatCurrencyPKR } from '../../utils/formatters';

const TABS = ['All', 'Pending', 'Accepted', 'In Progress', 'Completed', 'Rejected', 'Cancelled'];

export function VendorRequestsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('All');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const { data: bookings = [], isLoading, isError } = useQuery<BookingItem[]>({
    queryKey: ['bookings'],
    queryFn: async () => {
      const res = await api.get('/bookings');
      return res.data.data;
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({
      id,
      status,
      vendorNotes,
    }: {
      id: string;
      status: string;
      vendorNotes?: string;
    }) => {
      const res = await api.patch(`/bookings/${id}/status`, { status, vendorNotes });
      return res.data.data;
    },
    onSuccess: async () => {
      setError('');
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['vendor-analytics'] });
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const filtered = tab === 'All' ? bookings : bookings.filter((b) => b.status === tab);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
          Service Requests & Jobs
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Accept incoming resident bookings, update job progress, and mark work completed.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1.5 bg-[#EAE7DF] rounded-xl w-fit">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
              tab === t ? 'bg-white text-[#0F1E36] shadow-sm' : 'text-slate-600 hover:text-[#0F1E36]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} />}

      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Failed to load vendor bookings." />
      ) : filtered.length === 0 ? (
        <EmptyState title="No jobs in this status" description="Incoming resident service bookings will appear here." />
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => (
            <article key={b._id} className="surface-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332] mt-0.5">
                    <Briefcase className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-base font-bold text-[#0F1E36]">
                        {b.residentId?.fullName} · {b.residentId?.block}, Unit {b.residentId?.unitNumber}
                      </h2>
                      <StatusBadge status={b.status} />
                    </div>
                    <p className="text-sm text-slate-700">{b.problemDescription}</p>
                    <p className="text-xs text-slate-500">
                      {b.scheduledDate} · {b.timeSlot} · Phone: {b.residentId?.phone} ·{' '}
                      <span className="font-mono font-semibold text-[#0F1E36]">
                        {formatCurrencyPKR(b.estimatedPrice)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-13 md:pl-0">
                  {b.status === 'Pending' && (
                    <>
                      <button
                        type="button"
                        disabled={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            id: b._id,
                            status: 'Accepted',
                            vendorNotes: notesById[b._id],
                          })
                        }
                        className="rounded-xl bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143326] whitespace-nowrap transition-colors"
                      >
                        Accept Job
                      </button>
                      <button
                        type="button"
                        disabled={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            id: b._id,
                            status: 'Rejected',
                            vendorNotes: notesById[b._id],
                          })
                        }
                        className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap transition-colors"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {b.status === 'Accepted' && (
                    <button
                      type="button"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({
                          id: b._id,
                          status: 'In Progress',
                          vendorNotes: notesById[b._id],
                        })
                      }
                      className="rounded-xl bg-[#0F1E36] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#162947] whitespace-nowrap transition-colors"
                    >
                      Start Job
                    </button>
                  )}
                  {(b.status === 'Accepted' || b.status === 'In Progress') && (
                    <button
                      type="button"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({
                          id: b._id,
                          status: 'Completed',
                          vendorNotes: notesById[b._id],
                        })
                      }
                      className="rounded-xl bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143326] whitespace-nowrap transition-colors"
                    >
                      Mark Completed
                    </button>
                  )}
                </div>
              </div>

              {['Pending', 'Accepted', 'In Progress'].includes(b.status) && (
                <div className="pt-3 border-t border-[#EFECE4]">
                  <input
                    type="text"
                    value={notesById[b._id] ?? b.vendorNotes ?? ''}
                    onChange={(e) => setNotesById((prev) => ({ ...prev, [b._id]: e.target.value }))}
                    placeholder="Optional technician note for resident (e.g. bringing spare gasket)..."
                    aria-label="Technician note"
                    className="w-full rounded-xl border border-[#DFDDD4] bg-[#F7F6F2] px-3.5 py-2 text-xs text-[#0F1E36] focus:bg-white"
                  />
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
