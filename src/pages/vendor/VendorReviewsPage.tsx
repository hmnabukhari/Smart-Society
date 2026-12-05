import { useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { api } from '../../services/api';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/common/CommonUI';
import { formatShortDate } from '../../utils/formatters';

interface ReviewItem {
  _id: string;
  rating: number;
  comment: string;
  createdAt: string;
  residentId?: { fullName: string; block: string; unitNumber: string };
  bookingId?: { scheduledDate: string; problemDescription: string };
}

export function VendorReviewsPage() {
  const { data: reviews = [], isLoading, isError } = useQuery<ReviewItem[]>({
    queryKey: ['vendor-my-reviews'],
    queryFn: async () => {
      const res = await api.get('/reviews/me');
      return res.data.data;
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Ratings & Reviews</h1>
        <p className="mt-1 text-sm text-slate-600">
          Verified resident feedback from your completed service jobs.
        </p>
      </div>

      {isLoading ? (
        <LoadingState rows={3} />
      ) : isError ? (
        <ErrorBanner message="Unable to load reviews." />
      ) : reviews.length === 0 ? (
        <EmptyState title="No reviews yet" description="Reviews appear after residents rate completed bookings." />
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <article key={rev._id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {rev.residentId?.fullName || 'Resident'} · {rev.residentId?.block} Unit{' '}
                    {rev.residentId?.unitNumber}
                  </h2>
                  {rev.bookingId && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      Job ({rev.bookingId.scheduledDate}): {rev.bookingId.problemDescription}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-600 tabular-nums">
                    <Star className="w-4 h-4 fill-amber-500 text-amber-500" aria-hidden="true" />
                    {rev.rating.toFixed(1)}
                  </span>
                  <p className="text-xs text-slate-400">{formatShortDate(rev.createdAt)}</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-700">{rev.comment}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
