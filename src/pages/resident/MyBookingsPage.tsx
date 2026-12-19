import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Plus, Star } from 'lucide-react';
import { api, getApiErrorMessage, type BookingItem } from '../../services/api';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  Modal,
  StatusBadge,
} from '../../components/common/CommonUI';
import { formatCurrencyPKR } from '../../utils/formatters';
import { useVendorFavorites } from '../../components/common/VendorFavorites';

const STATUS_FILTERS = ['All', 'Pending', 'Accepted', 'In Progress', 'Completed', 'Cancelled', 'Rejected'];

const STATUS_DETAILS: Record<BookingItem['status'], string> = {
  Pending: 'Awaiting a decision. You can still cancel this request.',
  Accepted: 'Your booking is accepted. Cancellation is still available.',
  'In Progress': 'Service is in progress. Cancellation is no longer available.',
  Completed: 'This service is marked complete.',
  Cancelled: 'This booking is cancelled. Make a new booking if you still need service.',
  Rejected: 'This request was declined. You can choose another provider.',
};

export function MyBookingsPage() {
  const { scope } = useVendorFavorites();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('All');
  const [cancelTarget, setCancelTarget] = useState<BookingItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [reviewTarget, setReviewTarget] = useState<BookingItem | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [actionError, setActionError] = useState('');

  const { data: bookings = [], isLoading, isError } = useQuery<BookingItem[]>({
    queryKey: ['bookings', scope],
    enabled: Boolean(scope),
    queryFn: async ({ signal }) => {
      const res = await api.get('/bookings', { signal });
      return res.data.data;
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const res = await api.patch(`/bookings/${id}/status`, {
        status: 'Cancelled',
        cancellationReason: reason,
      });
      return res.data.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['resident-analytics'] });
      setCancelTarget(null);
      setCancelReason('');
      setActionError('');
    },
    onError: (err) => setActionError(getApiErrorMessage(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/reviews', {
        bookingId: reviewTarget!._id,
        rating,
        comment: comment.trim(),
      });
      return res.data.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['vendors'] });
      setReviewTarget(null);
      setRating(5);
      setComment('');
      setActionError('');
    },
    onError: (err) => setActionError(getApiErrorMessage(err)),
  });

  if (!scope) {
    return <ErrorBanner message="Your resident account could not be verified. Sign in again to view bookings." />;
  }

  const filtered =
    statusFilter === 'All' ? bookings : bookings.filter((b) => b.status === statusFilter);

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    if (comment.trim().length < 4) {
      setActionError('Please write a brief review comment (at least 4 characters).');
      return;
    }
    reviewMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">My Service Bookings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track service progress, cancel upcoming requests, or rate completed jobs.
          </p>
        </div>
        <Link
          to="/resident/services"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New Service Booking</span>
        </Link>
      </div>

      {/* Filter Tabs */}
      <div role="group" aria-label="Filter bookings by status" className="flex flex-wrap items-center gap-1 p-1.5 bg-[#EAE7DF] rounded-xl w-fit">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            aria-pressed={statusFilter === status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
              statusFilter === status
                ? 'bg-white text-[#0F1E36] shadow-sm'
                : 'text-slate-600 hover:text-[#0F1E36]'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      <p role="status" className="sr-only">
        {isLoading ? 'Loading bookings' : !isError && `${filtered.length} bookings shown. Filter: ${statusFilter}.`}
      </p>
      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Unable to load your bookings. Check your connection and refresh the page." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={bookings.length ? 'No bookings match this filter' : 'No bookings yet'}
          description={bookings.length
            ? 'Select All to see your other bookings.'
            : 'Book a verified service provider from the marketplace to get started.'}
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => {
            const canCancel = b.status === 'Pending' || b.status === 'Accepted';
            const canReview = b.status === 'Completed' && !b.hasReview;
            const knownStatus = Object.prototype.hasOwnProperty.call(STATUS_DETAILS, b.status);

            return (
              <article
                key={b._id}
                aria-labelledby={`booking-${b._id}`}
                className="surface-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332] mt-0.5">
                    <CalendarCheck className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="space-y-2 min-w-0 [overflow-wrap:anywhere]">
                    <h2 id={`booking-${b._id}`} className="text-base font-bold text-[#0F1E36]">
                      {b.vendorId?.businessName || 'Service Provider'}
                    </h2>
                    <div className="rounded-xl bg-[#F7F6F2] p-3 text-sm text-slate-700">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F1E36]">
                        Current status
                        <StatusBadge status={knownStatus ? b.status : 'Status unavailable'} />
                      </div>
                      {knownStatus && <p className="mt-1">{STATUS_DETAILS[b.status]}</p>}
                      {b.status === 'Cancelled' && b.cancellationReason?.trim() && (
                        <p className="mt-1">Cancellation reason: {b.cancellationReason}</p>
                      )}
                    </div>
                    <p className="text-sm text-slate-700">{b.problemDescription || 'No description provided'}</p>
                    <p className="text-sm text-slate-700">
                      Scheduled for {b.scheduledDate || 'date unavailable'} · {b.timeSlot || 'Time slot unavailable'}
                    </p>
                    <p className="text-xs text-slate-600">
                      {b.categoryId?.name || 'Category unavailable'} · Estimate{' '}
                      <span className="font-mono font-semibold text-[#0F1E36] tabular-nums">
                        {Number.isFinite(b.estimatedPrice) ? formatCurrencyPKR(b.estimatedPrice) : 'unavailable'}
                      </span>
                    </p>
                    {b.vendorNotes && (
                      <p className="text-xs text-[#1B4332] font-medium">
                        Provider note: <span className="italic">{b.vendorNotes}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 pl-13 lg:pl-0">
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => {
                        setActionError('');
                        setCancelTarget(b);
                      }}
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap transition-colors"
                    >
                      Cancel Booking
                    </button>
                  )}
                  {canReview && (
                    <button
                      type="button"
                      onClick={() => {
                        setActionError('');
                        setReviewTarget(b);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143326] whitespace-nowrap transition-colors"
                    >
                      <Star className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Rate & Review</span>
                    </button>
                  )}
                  {b.hasReview && (
                    <span className="text-xs font-semibold text-[#1B4332]">Review submitted</span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Cancel Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        title="Cancel Service Booking"
        onClose={() => setCancelTarget(null)}
      >
        <div className="space-y-4">
          {actionError && <ErrorBanner message={actionError} />}
          <p className="text-sm text-slate-600 leading-relaxed">
            Are you sure you want to cancel your booking with{' '}
            <strong>{cancelTarget?.vendorId?.businessName}</strong> on{' '}
            <strong>{cancelTarget?.scheduledDate}</strong>?
          </p>
          <div>
            <label htmlFor="cancel-reason" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Cancellation Reason (Optional)
            </label>
            <input
              id="cancel-reason"
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Rescheduling to another day"
              className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="rounded-xl border border-[#D5D1C7] px-4 py-2 text-sm font-medium text-[#0F1E36] hover:bg-[#F7F6F2]"
            >
              Keep Booking
            </button>
            <button
              type="button"
              disabled={cancelMutation.isPending}
              onClick={() =>
                cancelTarget &&
                cancelMutation.mutate({ id: cancelTarget._id, reason: cancelReason.trim() })
              }
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Review Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        title={`Rate ${reviewTarget?.vendorId?.businessName || 'Service Provider'}`}
        onClose={() => setReviewTarget(null)}
      >
        <form onSubmit={handleReviewSubmit} className="space-y-4">
          {actionError && <ErrorBanner message={actionError} />}
          <div>
            <span className="block text-xs font-semibold text-[#0F1E36] mb-2">Star Rating</span>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} stars`}
                  className="p-2 rounded-xl border border-[#E6E4DD] hover:border-amber-400 transition-colors"
                >
                  <Star
                    className={`w-5 h-5 ${
                      star <= rating ? 'text-amber-500 fill-amber-500' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-mono font-bold text-[#0F1E36]">{rating} / 5</span>
            </div>
          </div>

          <div>
            <label htmlFor="review-comment" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Written Review
            </label>
            <textarea
              id="review-comment"
              rows={3}
              required
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share feedback on punctuality, quality, and pricing..."
              className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="rounded-xl border border-[#D5D1C7] px-4 py-2 text-sm font-medium text-[#0F1E36] hover:bg-[#F7F6F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reviewMutation.isPending}
              className="rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-60"
            >
              {reviewMutation.isPending ? 'Submitting...' : 'Submit Review'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
