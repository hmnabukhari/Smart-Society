import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Service Requests & Jobs</h1>
        <p className="mt-1 text-sm text-slate-600">
          Accept incoming resident bookings, update job progress, and mark work completed.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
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
            <article key={b._id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-base font-semibold text-slate-900">
                      {b.residentId?.fullName} · {b.residentId?.block}, Unit {b.residentId?.unitNumber}
                    </h2>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="text-sm text-slate-700">{b.problemDescription}</p>
                  <p className="text-xs text-slate-500">
                    {b.scheduledDate} · {b.timeSlot} · Phone: {b.residentId?.phone} ·{' '}
                    <span className="font-mono font-medium text-slate-800">
                      {formatCurrencyPKR(b.estimatedPrice)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                        className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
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
                        className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap"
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
                      className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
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
                      className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                    >
                      Mark Completed
                    </button>
                  )}
                </div>
              </div>

              {['Pending', 'Accepted', 'In Progress'].includes(b.status) && (
                <div className="pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    value={notesById[b._id] ?? b.vendorNotes ?? ''}
                    onChange={(e) => setNotesById((prev) => ({ ...prev, [b._id]: e.target.value }))}
                    placeholder="Optional technician note for resident (e.g. bringing spare gasket)..."
                    aria-label="Technician note"
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800"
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
