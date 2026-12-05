import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BrainCircuit,
  Briefcase,
  Building2,
  CalendarCheck,
  Clock,
  Dumbbell,
  FolderKanban,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Star,
  Stethoscope,
  UserCheck,
  UserCircle,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/formatters';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

const RESIDENT_NAV: NavItem[] = [
  { label: 'Overview', to: '/resident/dashboard', icon: LayoutDashboard },
  { label: 'Service Marketplace', to: '/resident/services', icon: Wrench },
  { label: 'My Bookings', to: '/resident/bookings', icon: CalendarCheck },
  { label: 'Complaints', to: '/resident/complaints', icon: AlertCircle },
  { label: 'Doctors', to: '/resident/doctors', icon: Stethoscope },
  { label: 'Tutors', to: '/resident/tutors', icon: GraduationCap },
  { label: 'Gyms & Fitness', to: '/resident/gyms', icon: Dumbbell },
  { label: 'My Profile', to: '/resident/profile', icon: UserCircle },
];

const VENDOR_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/vendor/dashboard', icon: LayoutDashboard },
  { label: 'Job Requests', to: '/vendor/requests', icon: Briefcase },
  { label: 'Availability', to: '/vendor/availability', icon: Clock },
  { label: 'Ratings & Reviews', to: '/vendor/reviews', icon: Star },
  { label: 'Vendor Profile', to: '/vendor/profile', icon: UserCircle },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Executive Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Complaints Queue', to: '/admin/complaints', icon: AlertCircle },
  { label: 'Bookings', to: '/admin/bookings', icon: CalendarCheck },
  { label: 'Residents', to: '/admin/residents', icon: Users },
  { label: 'Residential Units', to: '/admin/units', icon: Home },
  { label: 'Vendors', to: '/admin/vendors', icon: UserCheck },
  { label: 'Service Categories', to: '/admin/categories', icon: Wrench },
  { label: 'Departments', to: '/admin/departments', icon: FolderKanban },
  { label: 'Community Directory', to: '/admin/directory', icon: Stethoscope },
  { label: 'AI Insights', to: '/admin/ai-insights', icon: BrainCircuit },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
];

export function DashboardLayout() {
  const { user, society, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const navItems =
    user.role === 'admin' ? ADMIN_NAV : user.role === 'vendor' ? VENDOR_NAV : RESIDENT_NAV;

  const roleMeta =
    user.role === 'admin'
      ? { label: 'Society Management', sidebarBg: 'bg-[#0B1120]', accentText: 'text-sky-300', activeBg: 'bg-sky-600/20 text-white border-sky-400/40' }
      : user.role === 'vendor'
      ? { label: 'Service Provider Portal', sidebarBg: 'bg-[#172033]', accentText: 'text-amber-300', activeBg: 'bg-amber-500/20 text-white border-amber-400/40' }
      : { label: 'Resident Portal', sidebarBg: 'bg-slate-900', accentText: 'text-teal-300', activeBg: 'bg-teal-600/25 text-white border-teal-400/40' };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
          <Link to={navItems[0].to} className="flex items-center gap-2.5 text-white">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
              <Building2 className="w-4 h-4 text-white" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight font-display">
                SmartSociety
              </span>
              <span className={`block text-[11px] font-medium ${roleMeta.accentText}`}>
                {roleMeta.label}
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="px-3 py-4 space-y-1" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? `${roleMeta.activeBg} border`
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3 mb-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-semibold text-white">
            {getInitials(user.fullName)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{user.fullName}</p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block w-64 shrink-0 ${roleMeta.sidebarBg} sticky top-0 h-screen overflow-y-auto`}>
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className={`relative w-72 max-w-[85vw] ${roleMeta.sidebarBg} h-full overflow-y-auto z-10`}>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-8 h-14">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-600 min-w-0">
              <span className="font-semibold text-slate-900 truncate">
                {society?.name || 'Oakridge Residences'}
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-300">
                /
              </span>
              <span className="hidden sm:inline capitalize whitespace-nowrap">{user.role} Workspace</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
              {user.fullName}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
