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
import { BrainCircuit, ShieldAlert, Star } from 'lucide-react';
import { api } from '../../services/api';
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

const CHART_COLORS = ['#0F172A', '#0D9488', '#2563EB', '#D97706', '#DC2626', '#64748B'];

export function AdminDashboard() {
  const { data, isLoading, isError } = useQuery<AdminAnalytics>({
    queryKey: ['admin-analytics'],
    queryFn: async () => {
      const res = await api.get('/analytics/admin');
      return res.data.data;
    },
  });

  if (isLoading) return <LoadingState rows={5} />;
  if (isError || !data) return <ErrorBanner message="Failed to load society analytics." />;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Society Executive Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live operational analytics across residents, vendor services, and complaint resolution.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/admin/complaints"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Complaints Queue
          </Link>
          <Link
            to="/admin/ai-insights"
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <BrainCircuit className="w-4 h-4" aria-hidden="true" />
            <span>Ask AI Analyst</span>
          </Link>
        </div>
      </div>

      {data.kpis.criticalComplaints > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-5 py-4 text-red-900">
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <ShieldAlert className="w-5 h-5 text-red-700 shrink-0" aria-hidden="true" />
            <span>
              {data.kpis.criticalComplaints} critical safety complaint(s) require immediate management attention.
            </span>
          </div>
          <Link
            to="/admin/complaints"
            className="text-xs font-bold underline text-red-800 whitespace-nowrap"
          >
            Review Critical Queue
          </Link>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard label="Residents" value={data.kpis.totalResidents} />
        <StatCard label="Active Vendors" value={data.kpis.totalVendors} />
        <StatCard label="Total Bookings" value={data.kpis.totalBookings} tone="accent" />
        <StatCard label="Total Complaints" value={data.kpis.totalComplaints} />
        <StatCard label="Pending Issues" value={data.kpis.pendingComplaints} tone="warning" />
        <StatCard label="Resolved Issues" value={data.kpis.resolvedComplaints} tone="success" />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Monthly Bookings & Complaints</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Volume trend computed directly from MongoDB records
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="bookings" name="Bookings" fill="#0F172A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="complaints" name="Complaints" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Complaint Distribution</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Breakdown by complaint category</p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.complaintDistribution}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="48%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={2}
                >
                  {data.complaintDistribution.map((entry, index) => (
                    <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Most Requested Service Categories</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Total bookings per service trade</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.requestedCategories} layout="vertical" margin={{ left: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12, fill: '#0F172A' }} />
                <Tooltip />
                <Bar dataKey="bookings" name="Bookings" fill="#2563EB" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-1">Vendor Performance</h2>
          <p className="text-xs text-slate-500 mb-4">Top providers ranked by completed jobs and ratings</p>
          <div className="divide-y divide-slate-100">
            {data.vendorPerformance.map((v) => (
              <div key={v.name} className="py-3 flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-slate-900 truncate">{v.name}</span>
                <div className="flex items-center gap-4 shrink-0 tabular-nums">
                  <span className="font-mono text-xs text-slate-600">{v.completedJobs} jobs</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden="true" />
                    {v.averageRating.toFixed(1)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
