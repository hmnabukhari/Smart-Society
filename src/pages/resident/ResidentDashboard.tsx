import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, Star, Wrench } from 'lucide-react';
import { api, type BookingItem, type ComplaintItem, type VendorItem } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatCard,
  StatusBadge,
} from '../../components/common/CommonUI';
import { formatCurrencyPKR, formatShortDate } from '../../utils/formatters';

interface ResidentAnalytics {
  kpis: {
    totalBookings: number;
    pendingBookings: number;
    completedBookings: number;
    activeComplaints: number;
  };
  recentBookings: BookingItem[];
  recentComplaints: ComplaintItem[];
  recommendedVendors: VendorItem[];
}

export function ResidentDashboard() {
  const { user, resident } = useAuth();

  const { data, isLoading, isError } = useQuery<ResidentAnalytics>({
    queryKey: ['resident-analytics'],
    queryFn: async () => {
      const res = await api.get('/analytics/resident');
      return res.data.data;
    },
  });

  if (isLoading) return <LoadingState rows={5} />;
  if (isError || !data) {
    return <ErrorBanner message="Unable to load your resident dashboard metrics right now." />;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {user?.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {resident ? `${resident.block} · Unit ${resident.unitNumber}` : 'Residential Unit'} ·{' '}
            Manage your home services and society requests.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/resident/complaints"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <AlertCircle className="w-4 h-4" aria-hidden="true" />
            <span>Report Issue</span>
          </Link>
          <Link
            to="/resident/services"
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Wrench className="w-4 h-4" aria-hidden="true" />
            <span>Book a Service</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Bookings" value={data.kpis.totalBookings} subtext="All-time service requests" />
        <StatCard
          label="Active & Pending"
          value={data.kpis.pendingBookings}
          subtext="Awaiting completion"
          tone="warning"
        />
        <StatCard
          label="Completed Services"
          value={data.kpis.completedBookings}
          subtext="Ready to rate & review"
          tone="success"
        />
        <StatCard
          label="Open Complaints"
          value={data.kpis.activeComplaints}
          subtext="In management queue"
          tone={data.kpis.activeComplaints > 0 ? 'accent' : 'neutral'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Service Bookings</h2>
            <Link to="/resident/bookings" className="text-xs font-medium text-teal-700 hover:underline">
              View all
            </Link>
          </div>
          {data.recentBookings.length === 0 ? (
            <EmptyState
              title="No bookings yet"
              description="Explore the service marketplace to book a plumber, electrician, or cleaner."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentBookings.map((b) => (
                <div key={b._id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {b.vendorId?.businessName || 'Service Provider'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {b.categoryId?.name} · {b.scheduledDate} · {b.timeSlot}
                    </p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Society Complaints</h2>
            <Link to="/resident/complaints" className="text-xs font-medium text-teal-700 hover:underline">
              View all
            </Link>
          </div>
          {data.recentComplaints.length === 0 ? (
            <EmptyState
              title="No complaints filed"
              description="Need society maintenance? File an issue and AI triage routes it automatically."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentComplaints.map((c) => (
                <div key={c._id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{c.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {c.category} · {c.priority} · {formatShortDate(c.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Top Available Providers</h2>
            <p className="text-xs text-slate-500">Verified community vendors ready for booking today</p>
          </div>
          <Link
            to="/resident/services"
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
          >
            <span>Browse Marketplace</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {data.recommendedVendors.map((v) => {
            const catName = typeof v.categoryId === 'object' ? v.categoryId.name : 'Service';
            return (
              <Link
                key={v._id}
                to={`/resident/vendors/${v._id}`}
                className="rounded-xl border border-slate-200 p-4 hover:border-slate-400 transition-colors flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs font-medium text-teal-700">{catName}</p>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">{v.businessName}</h3>
                  <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{v.description}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-800 tabular-nums">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden="true" />
                    {v.averageRating.toFixed(1)}
                  </span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatCurrencyPKR(v.basePrice)}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
