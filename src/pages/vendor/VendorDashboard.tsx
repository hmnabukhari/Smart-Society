import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  Star,
  Wrench,
  XCircle,
} from 'lucide-react';
import { api, type VendorItem } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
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
  const { user, loading } = useAuth();
  const scope = !loading && user?.role === 'vendor' &&
    [user._id, user.vendorId, user.societyId].every(id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id))
    ? `vendor:${user._id}:${user.vendorId}:${user.societyId}` : null;

  const { data, isLoading, isError } = useQuery<VendorAnalytics>({
    queryKey: ['vendor-analytics', scope],
    enabled: Boolean(scope),
    queryFn: async ({ signal }) => {
      const res = await api.get('/analytics/vendor', { signal });
      return res.data.data;
    },
  });

  if (loading || isLoading) return <LoadingState rows={4} />;
  if (!scope) return <ErrorBanner message="Your vendor account could not be verified. Sign in again to view your dashboard." />;
  if (isError || !data) return <ErrorBanner message="Unable to load vendor dashboard." />;

  const catName =
    data.vendor && typeof data.vendor.categoryId === 'object'
      ? data.vendor.categoryId.name
      : 'Community Service Trade';

  return (
    <div className="space-y-8">
      {/* Vendor Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#091426] via-[#0F1E36] to-[#1B4332] p-6 sm:p-8 text-white shadow-lg border border-[#1E3554]">
        <img
          src="/src/assets/images/community_pavilion_hero_1796675122721.jpg"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-38"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#091426]/95 via-[#0F1E36]/84 to-[#1B4332]/72"
          aria-hidden="true"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#95B89E]">
              <Wrench className="w-4 h-4" aria-hidden="true" />
              <span>{catName} · Verified Provider</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {data.vendor?.businessName || 'Vendor Dashboard'}
            </h1>
            <p className="text-sm text-slate-200/90 leading-relaxed max-w-xl">
              Track incoming resident service requests, manage active appointments, and monitor your verified community ratings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <StatusBadge
              status={data.vendor?.availability?.isAvailable ? 'Available' : 'Unavailable'}
            />
            <Link
              to="/vendor/requests"
              className="inline-flex items-center gap-2 rounded-xl bg-[#EBF2ED] px-5 py-2.5 text-sm font-bold text-[#0F1E36] shadow-sm hover:bg-white transition-colors whitespace-nowrap"
            >
              <span>Manage Requests</span>
              <ArrowRight className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          label="Incoming Requests"
          value={data.kpis.incomingRequests}
          subtext="Pending your response"
          tone="warning"
          icon={Clock}
        />
        <StatCard
          label="Accepted / Active"
          value={data.kpis.acceptedJobs}
          subtext="Scheduled or in progress"
          tone="accent"
          icon={Briefcase}
        />
        <StatCard
          label="Completed Jobs"
          value={data.kpis.completedJobs}
          subtext="Total jobs delivered"
          tone="success"
          icon={CheckCircle2}
        />
        <StatCard
          label="Rejected Requests"
          value={data.kpis.rejectedRequests}
          subtext="Declined bookings"
          icon={XCircle}
        />
        <StatCard
          label="Average Rating"
          value={`${data.kpis.averageRating.toFixed(1)} ★`}
          subtext={`${data.kpis.totalReviews} verified review(s)`}
          tone="warning"
          icon={Star}
        />
      </div>

      <section className="surface-card rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
              <Star className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-[#0F1E36]">Recent Resident Reviews</h2>
          </div>
          <Link
            to="/vendor/reviews"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332] hover:text-[#143326] hover:underline"
          >
            <span>View all reviews</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
        {data.recentReviews.length === 0 ? (
          <EmptyState
            title="No reviews yet"
            description="Completed bookings can be rated by residents."
          />
        ) : (
          <div className="divide-y divide-[#EFECE4]">
            {data.recentReviews.map((rev) => (
              <div key={rev._id} className="py-4 first:pt-1 last:pb-1 flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[#0F1E36]">
                    {rev.residentId?.fullName || 'Resident'} · {rev.residentId?.block}
                  </p>
                  <p className="mt-1 text-sm text-slate-600 leading-relaxed">{rev.comment}</p>
                </div>
                <div className="text-right shrink-0">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 tabular-nums">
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
