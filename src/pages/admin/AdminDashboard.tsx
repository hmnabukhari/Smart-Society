import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  BrainCircuit,
  CalendarCheck,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner, LoadingState, StatCard } from '../../components/common/CommonUI';

interface AdminAnalytics {
  kpis: {
    totalResidents: number;
    totalVendors: number;
    totalBookings: number;
    totalComplaints: number;
    pendingComplaints: number;
    resolvedComplaints: number;
    criticalComplaints: number;
  };
  requestedCategories: Array<{ name: string; bookings: number }>;
  complaintDistribution: Array<{ name: string; count: number }>;
  complaintStatuses: Array<{ name: string; count: number }>;
  vendorPerformance: Array<{ name: string; completedJobs: number; averageRating: number }>;
  monthlyTrends: Array<{ month: string; bookings: number; complaints: number }>;
}

const CHART_COLORS = ['#0F1E36', '#1B4332', '#3A634E', '#6B8E78', '#B45309', '#991B1B'];

const TOOLTIP_STYLE = {
  backgroundColor: '#0F1E36',
  border: '1px solid rgba(149, 184, 158, 0.25)',
  borderRadius: '12px',
  color: '#F7F6F2',
  fontSize: '12px',
  boxShadow: '0 10px 25px -5px rgba(15, 30, 54, 0.35)',
};

// Mount protected queries and local edits only for a verified administrator.
export function AdminScope({ page: Page }: { page: React.ComponentType<{ scope: string }> }) {
  const { loading, user, society, resident } = useAuth();
  if (loading) return <LoadingState rows={4} />;
  if (user?.role !== 'admin' || resident || user.residentId != null || user.vendorId != null ||
      society?._id !== user.societyId ||
      ![user._id, user.societyId].every(id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id))) {
    return <ErrorBanner message="Unable to verify your administrator account and society. Please sign in again." />;
  }
  const scope = `admin:${user._id}:${user.societyId}`;
  return <Page key={scope} scope={scope} />;
}

export function AdminDashboard() {
  return <AdminScope page={Dashboard} />;
}

function Dashboard({ scope }: { scope: string }) {
  const { data, isLoading, isError } = useQuery<AdminAnalytics>({
    queryKey: ['admin-analytics', scope],
    queryFn: async ({ signal }) => {
      const res = await api.get('/analytics/admin', { signal });
      return res.data.data;
    },
  });

  if (isLoading) return <LoadingState rows={5} />;
  if (isError || !data) return <ErrorBanner message="Failed to load society analytics." />;

  const maxJobs = Math.max(1, ...data.vendorPerformance.map((v) => v.completedJobs || 0));

  return (
    <div className="space-y-8">
      {/* Executive Hero Banner */}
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
            <p className="text-xs font-semibold uppercase tracking-widest text-[#95B89E]">
              Society Operations Command
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Society Executive Dashboard
            </h1>
            <p className="text-sm text-slate-200/90 leading-relaxed max-w-xl">
              Live operational analytics across residents, verified vendor performance, and departmental complaint resolution.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/admin/complaints"
              className="rounded-xl border border-white/25 bg-white/10 backdrop-blur-xs px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap"
            >
              Complaints Queue
            </Link>
            <Link
              to="/admin/ai-insights"
              className="inline-flex items-center gap-2 rounded-xl bg-[#EBF2ED] px-5 py-2.5 text-sm font-bold text-[#0F1E36] shadow-sm hover:bg-white transition-colors whitespace-nowrap"
            >
              <BrainCircuit className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
              <span>Ask AI Analyst</span>
            </Link>
          </div>
        </div>
      </section>

      {data.kpis.criticalComplaints > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-red-300 bg-gradient-to-r from-red-50 to-white px-5 py-4 text-red-900 shadow-xs">
          <div className="flex items-center gap-3 text-sm font-semibold">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <span>
              {data.kpis.criticalComplaints} critical safety complaint(s) require immediate management attention.
            </span>
          </div>
          <Link
            to="/admin/complaints"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-red-800 hover:underline whitespace-nowrap"
          >
            <span>Review Critical Queue</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard label="Residents" value={data.kpis.totalResidents} icon={Users} />
        <StatCard label="Active Vendors" value={data.kpis.totalVendors} icon={UserCheck} />
        <StatCard
          label="Total Bookings"
          value={data.kpis.totalBookings}
          tone="accent"
          icon={CalendarCheck}
        />
        <StatCard label="Total Complaints" value={data.kpis.totalComplaints} icon={AlertCircle} />
        <StatCard
          label="Pending Issues"
          value={data.kpis.pendingComplaints}
          tone="warning"
          icon={Clock}
        />
        <StatCard
          label="Resolved Issues"
          value={data.kpis.resolvedComplaints}
          tone="success"
          icon={CheckCircle2}
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 surface-card rounded-2xl p-6">
          <h2 className="text-base font-bold text-[#0F1E36]">Monthly Bookings & Complaints</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Volume trend computed directly from verified society records
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyTrends} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: '#F7F6F2' }} cursor={{ fill: '#F4F3EE' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="bookings" name="Bookings" fill="#0F1E36" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="complaints" name="Complaints" fill="#2D5A43" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 surface-card rounded-2xl p-6">
          <h2 className="text-base font-bold text-[#0F1E36]">Complaint Distribution</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">Breakdown by complaint category</p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.complaintDistribution}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="42%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                  strokeWidth={0}
                  isAnimationActive={false}
                >
                  {data.complaintDistribution.map((entry, index) => (
                    <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: '#F7F6F2' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 surface-card rounded-2xl p-6">
          <h2 className="text-base font-bold text-[#0F1E36]">Most Requested Service Categories</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">Total bookings per service trade</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.requestedCategories} layout="vertical" margin={{ left: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12, fill: '#0F1E36', fontWeight: 500 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: '#F7F6F2' }} cursor={{ fill: '#F4F3EE' }} />
                <Bar dataKey="bookings" name="Bookings" fill="#1B4332" radius={[0, 6, 6, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-6 surface-card rounded-2xl p-6">
          <h2 className="text-base font-bold text-[#0F1E36] mb-1">Vendor Performance</h2>
          <p className="text-xs text-slate-500 mb-5">Top providers ranked by completed jobs and ratings</p>
          <div className="divide-y divide-[#EFECE4]">
            {data.vendorPerformance.map((v) => {
              const pct = Math.max(8, Math.round((v.completedJobs / maxJobs) * 100));
              return (
                <div key={v.name} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-semibold text-[#0F1E36] truncate">{v.name}</span>
                    <div className="flex items-center gap-4 shrink-0 tabular-nums">
                      <span className="font-mono text-xs text-slate-600">{v.completedJobs} jobs</span>
                      <span className="inline-flex items-center gap-1 font-bold text-[#0F1E36]">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden="true" />
                        {v.averageRating.toFixed(1)}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#EFECE4] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0F1E36] to-[#2D6A4F]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
