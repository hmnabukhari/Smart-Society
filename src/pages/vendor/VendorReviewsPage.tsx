import { useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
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
  const { user, society, resident, loading } = useAuth();
  const scope = !loading && user?.role === 'vendor' && !resident && !user.residentId &&
    society?._id === user.societyId &&
    [user._id, user.vendorId, user.societyId].every(id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id))
    ? `vendor:${user._id}:${user.vendorId}:${user.societyId}` : null;

  const { data: reviews = [], isLoading, isError } = useQuery<ReviewItem[]>({
    queryKey: ['vendor-my-reviews', scope],
    enabled: Boolean(scope),
    queryFn: async ({ signal }) => {
      const res = await api.get('/reviews/me', { signal });
      return res.data.data;
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
          Ratings & Reviews
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Verified resident feedback from your completed service jobs.
        </p>
      </div>

      {loading || isLoading ? (
        <LoadingState rows={3} />
      ) : !scope ? (
        <ErrorBanner message="Your vendor account could not be verified. Sign in again to view reviews." />
      ) : isError ? (
        <ErrorBanner message="Unable to load reviews." />
      ) : reviews.length === 0 ? (
        <EmptyState title="No reviews yet" description="Reviews appear after residents rate completed bookings." />
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <article key={rev._id} className="surface-card rounded-2xl p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
                    <Star className="w-4 h-4 fill-amber-500 text-amber-500" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#0F1E36]">
                      {rev.residentId?.fullName || 'Resident'} · {rev.residentId?.block} Unit{' '}
                      {rev.residentId?.unitNumber}
                    </h2>
                    {rev.bookingId && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        Job ({rev.bookingId.scheduledDate}): {rev.bookingId.problemDescription}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-600 tabular-nums">
                    <Star className="w-4 h-4 fill-amber-500 text-amber-500" aria-hidden="true" />
                    {rev.rating.toFixed(1)}
                  </span>
                  <p className="text-xs text-slate-400 mt-0.5">{formatShortDate(rev.createdAt)}</p>
                </div>
              </div>
              <p className="mt-3 pl-13 text-sm text-slate-700 leading-relaxed">{rev.comment}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
