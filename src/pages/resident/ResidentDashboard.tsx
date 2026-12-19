import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Star,
  Wrench,
} from 'lucide-react';
import { api, type BookingItem, type ComplaintItem, type VendorItem } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { FavoriteButton, useVendorFavorites } from '../../components/common/VendorFavorites';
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
  const { scope } = useVendorFavorites();

  const { data, isLoading, isError } = useQuery<ResidentAnalytics>({
    queryKey: ['resident-analytics', scope],
    enabled: Boolean(scope),
    queryFn: async ({ signal }) => {
      const res = await api.get('/analytics/resident', { signal });
      return res.data.data;
    },
  });

  if (!scope) {
    return <ErrorBanner message="Your resident account could not be verified. Sign in again to view the dashboard." />;
  }
  if (isLoading) return <LoadingState rows={5} />;
  if (isError || !data) {
    return <ErrorBanner message="Unable to load your resident dashboard metrics right now." />;
  }

  return (
    <div className="space-y-8">
      {/* Resident Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#091426] via-[#0F1E36] to-[#1B4332] p-6 sm:p-8 text-white shadow-lg border border-[#1E3554]">
        <img
          src="/src/assets/images/community_pavilion_hero_1796675122721.jpg"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#091426]/95 via-[#0F1E36]/84 to-[#1B4332]/72"
          aria-hidden="true"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#95B89E]">
              <Building2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {resident ? `${resident.block} · Unit ${resident.unitNumber}` : 'Residential Unit'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Welcome back, {user?.fullName}
            </h1>
            <p className="text-sm text-slate-200/90 leading-relaxed max-w-xl">
              Book verified technicians for your home, monitor ongoing society maintenance requests, and access community doctors, tutors, and fitness clubs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/resident/complaints"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 backdrop-blur-xs px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap"
            >
              <AlertCircle className="w-4 h-4 text-[#DCE8E0]" aria-hidden="true" />
              <span>Report Issue</span>
            </Link>
            <Link
              to="/resident/services"
              className="inline-flex items-center gap-2 rounded-xl bg-[#EBF2ED] px-5 py-2.5 text-sm font-bold text-[#0F1E36] shadow-sm hover:bg-white transition-colors whitespace-nowrap"
            >
              <Wrench className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
              <span>Book a Service</span>
            </Link>
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Bookings"
          value={data.kpis.totalBookings}
          subtext="All-time service requests"
          icon={CalendarCheck}
        />
        <StatCard
          label="Active & Pending"
          value={data.kpis.pendingBookings}
          subtext="Awaiting completion"
          tone="warning"
          icon={Clock}
        />
        <StatCard
          label="Completed Services"
          value={data.kpis.completedBookings}
          subtext="Ready to rate & review"
          tone="success"
          icon={CheckCircle2}
        />
        <StatCard
          label="Open Complaints"
          value={data.kpis.activeComplaints}
          subtext="In management queue"
          tone={data.kpis.activeComplaints > 0 ? 'accent' : 'neutral'}
          icon={AlertCircle}
        />
      </div>

      {/* Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="surface-card rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
                <CalendarCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 className="text-base font-bold text-[#0F1E36]">Recent Service Bookings</h2>
            </div>
            <Link
              to="/resident/bookings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332] hover:text-[#143326] hover:underline"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
          {data.recentBookings.length === 0 ? (
            <EmptyState
              title="No bookings yet"
              description="Explore the service marketplace to book a plumber, electrician, or cleaner."
            />
          ) : (
            <div className="divide-y divide-[#EFECE4]">
              {data.recentBookings.map((b) => (
                <div key={b._id} className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1E36] truncate">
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

        <section className="surface-card rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F1E36]/8 text-[#0F1E36]">
                <AlertCircle className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 className="text-base font-bold text-[#0F1E36]">Recent Society Complaints</h2>
            </div>
            <Link
              to="/resident/complaints"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332] hover:text-[#143326] hover:underline"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
          {data.recentComplaints.length === 0 ? (
            <EmptyState
              title="No complaints filed"
              description="Need society maintenance? File an issue and AI triage routes it automatically."
            />
          ) : (
            <div className="divide-y divide-[#EFECE4]">
              {data.recentComplaints.map((c) => (
                <div key={c._id} className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1E36] truncate">{c.title}</p>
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

      {/* Top Available Providers */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F1E36]">Top Available Providers</h2>
            <p className="text-xs text-slate-500">Verified community vendors ready for booking today</p>
          </div>
          <Link
            to="/resident/services"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4332] hover:text-[#143326] hover:underline"
          >
            <span>Browse Marketplace</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {data.recommendedVendors.map((v) => {
            const catName = typeof v.categoryId === 'object' ? v.categoryId.name : 'Service';
            return (
              <article
                key={v._id}
                className="relative surface-card surface-card-hover rounded-2xl p-5 flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#1B4332]">{catName}</p>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F1E36] tabular-nums">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden="true" />
                      {v.averageRating.toFixed(1)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <h3 className="min-w-0 break-words text-sm font-bold text-[#0F1E36] group-hover:text-[#1B4332] transition-colors">
                      <Link to={`/resident/vendors/${v._id}`} className="after:absolute after:inset-0">
                        {v.businessName}
                      </Link>
                    </h3>
                    <div className="relative"><FavoriteButton vendor={v} /></div>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {v.description}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-[#EFECE4] flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-[#0F1E36] tabular-nums">
                    {formatCurrencyPKR(v.basePrice)}
                  </span>
                  <span className="font-semibold text-[#1B4332] inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    <span>Book</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
