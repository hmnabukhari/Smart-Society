import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Star } from 'lucide-react';
import { api, type VendorItem } from '../../services/api';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatCard,
  StatusBadge,
} from '../../components/common/CommonUI';
import { formatShortDate } from '../../utils/formatters';

interface VendorAnalytics {
  kpis: {
    incomingRequests: number;
    acceptedJobs: number;
    completedJobs: number;
    rejectedRequests: number;
    averageRating: number;
    totalReviews: number;
  };
  vendor: VendorItem;
  recentReviews: Array<{
    _id: string;
    rating: number;
    comment: string;
    createdAt: string;
    residentId?: { fullName: string; block: string; unitNumber: string };
  }>;
}

export function VendorDashboard() {
  const { data, isLoading, isError } = useQuery<VendorAnalytics>({
    queryKey: ['vendor-analytics'],
    queryFn: async () => {
      const res = await api.get('/analytics/vendor');
      return res.data.data;
    },
  });

  if (isLoading) return <LoadingState rows={4} />;
  if (isError || !data) return <ErrorBanner message="Unable to load vendor dashboard." />;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {data.vendor?.businessName || 'Vendor Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track incoming service requests, active jobs, and verified resident feedback.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <StatusBadge
            status={data.vendor?.availability?.isAvailable ? 'Available' : 'Unavailable'}
          />
          <Link
            to="/vendor/requests"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <span>Manage Requests</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          label="Incoming Requests"
          value={data.kpis.incomingRequests}
          subtext="Pending your response"
          tone="warning"
        />
        <StatCard
          label="Accepted / Active"
          value={data.kpis.acceptedJobs}
          subtext="Scheduled or in progress"
          tone="accent"
        />
        <StatCard
          label="Completed Jobs"
          value={data.kpis.completedJobs}
          subtext="Total jobs delivered"
          tone="success"
        />
        <StatCard label="Rejected Requests" value={data.kpis.rejectedRequests} subtext="Declined bookings" />
        <StatCard
          label="Average Rating"
          value={`${data.kpis.averageRating.toFixed(1)} ★`}
          subtext={`${data.kpis.totalReviews} verified review(s)`}
        />
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-slate-900">Recent Resident Reviews</h2>
          <Link to="/vendor/reviews" className="text-xs font-medium text-slate-700 hover:underline">
            View all reviews
          </Link>
        </div>
        {data.recentReviews.length === 0 ? (
          <EmptyState
            title="No reviews yet"
            description="Completed bookings can be rated by residents."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {data.recentReviews.map((rev) => (
              <div key={rev._id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {rev.residentId?.fullName || 'Resident'} · {rev.residentId?.block}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{rev.comment}</p>
                </div>
                <div className="text-right shrink-0">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                    {rev.rating.toFixed(1)}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-0.5">{formatShortDate(rev.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
