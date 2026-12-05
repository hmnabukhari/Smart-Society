import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { api, getApiErrorMessage, type BookingItem } from '../../services/api';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  Modal,
  StatusBadge,
} from '../../components/common/CommonUI';
import { formatCurrencyPKR } from '../../utils/formatters';

const STATUS_FILTERS = ['All', 'Pending', 'Accepted', 'In Progress', 'Completed', 'Cancelled', 'Rejected'];

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('All');
  const [cancelTarget, setCancelTarget] = useState<BookingItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [reviewTarget, setReviewTarget] = useState<BookingItem | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [actionError, setActionError] = useState('');

  const { data: bookings = [], isLoading, isError } = useQuery<BookingItem[]>({
    queryKey: ['bookings'],
    queryFn: async () => {
      const res = await api.get('/bookings');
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Service Bookings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track service progress, cancel upcoming requests, or rate completed jobs.
          </p>
        </div>
        <Link
          to="/resident/services"
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          New Service Booking
        </Link>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === status
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Unable to load your bookings." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No bookings match this filter"
          description="Book a verified service provider from the marketplace to get started."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => {
            const canCancel = b.status === 'Pending' || b.status === 'Accepted';
            const canReview = b.status === 'Completed' && !b.hasReview;

            return (
              <div
                key={b._id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-base font-semibold text-slate-900">
                      {b.vendorId?.businessName || 'Service Provider'}
                    </h2>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="text-sm text-slate-700">{b.problemDescription}</p>
                  <p className="text-xs text-slate-500">
                    {b.categoryId?.name} · {b.scheduledDate} · {b.timeSlot} ·{' '}
                    <span className="font-mono font-medium text-slate-700 tabular-nums">
                      {formatCurrencyPKR(b.estimatedPrice)}
                    </span>
                  </p>
                  {b.vendorNotes && (
                    <p className="text-xs text-slate-600">
                      Provider note: <span className="italic">{b.vendorNotes}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => {
                        setActionError('');
                        setCancelTarget(b);
                      }}
                      className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap"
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Star className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Rate & Review</span>
                    </button>
                  )}
                  {b.hasReview && (
                    <span className="text-xs font-medium text-emerald-700">Review submitted</span>
                  )}
                </div>
              </div>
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
          <p className="text-sm text-slate-600">
            Are you sure you want to cancel your booking with{' '}
            <strong>{cancelTarget?.vendorId?.businessName}</strong> on{' '}
            <strong>{cancelTarget?.scheduledDate}</strong>?
          </p>
          <div>
            <label htmlFor="cancel-reason" className="block text-xs font-medium text-slate-700 mb-1">
              Cancellation Reason (Optional)
            </label>
            <input
              id="cancel-reason"
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Rescheduling to another day"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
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
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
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
            <span className="block text-xs font-medium text-slate-700 mb-2">Star Rating</span>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} stars`}
                  className="p-1.5 rounded-lg border border-slate-200 hover:border-amber-400"
                >
                  <Star
                    className={`w-5 h-5 ${
                      star <= rating ? 'text-amber-500 fill-amber-500' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-mono font-semibold text-slate-900">{rating} / 5</span>
            </div>
          </div>

          <div>
            <label htmlFor="review-comment" className="block text-xs font-medium text-slate-700 mb-1">
              Written Review
            </label>
            <textarea
              id="review-comment"
              rows={3}
              required
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share feedback on punctuality, quality, and pricing..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reviewMutation.isPending}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {reviewMutation.isPending ? 'Submitting...' : 'Submit Review'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
