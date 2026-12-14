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

  const roleLabel =
    user.role === 'admin'
      ? 'Society Management'
      : user.role === 'vendor'
      ? 'Service Provider Portal'
      : 'Resident Portal';

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // Handled safely; local session is cleared
    } finally {
      navigate('/login', { replace: true });
    }
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
          <Link to={navItems[0].to} className="flex items-center gap-3 text-white">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#8FB89D]/35 bg-[#1B4332]/85 text-[#DCE8E0] shadow-xs">
              <Building2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight font-display">
                SmartSociety
              </span>
              <span className="block text-[11px] font-medium text-[#95B89E]">
                {roleLabel}
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-xl p-1.5 text-slate-300 hover:bg-white/10"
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
                  `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#1B4332] text-white border border-[#8FB89D]/35 shadow-sm'
                      : 'text-slate-300 hover:bg-white/6 hover:text-white border border-transparent'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive ? 'text-[#DCE8E0]' : 'text-slate-400 group-hover:text-[#95B89E]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-white/10 p-4 bg-[#07101F]/70">
        <div className="flex items-center gap-3 mb-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold bg-[#1B4332]/85 text-[#DCE8E0] border border-[#8FB89D]/30">
            {getInitials(user.fullName)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/12 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen app-canvas flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-gradient-to-b from-[#0A1527] via-[#0F1E36] to-[#12263A] sticky top-0 h-screen overflow-y-auto border-r border-[#091426]/40">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#091426]/65 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-gradient-to-b from-[#0A1527] via-[#0F1E36] to-[#12263A] h-full overflow-y-auto z-10 shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#E6E4DD] bg-white/90 backdrop-blur-md px-4 sm:px-8 h-14">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-xl p-1.5 text-[#0F1E36] hover:bg-[#F4F3EE]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-600 min-w-0">
              <span className="font-bold text-[#0F1E36] truncate font-display">
                {society?.name || 'Oakridge Residences'}
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-[#D5D1C7]">
                /
              </span>
              <span className="hidden sm:inline capitalize font-medium text-[#2D5A43] whitespace-nowrap">
                {user.role} Workspace
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2.5 text-xs text-slate-600">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EBF2ED] font-bold text-[#1B4332] text-[11px] border border-[#DCE8E0]">
                {getInitials(user.fullName)}
              </span>
              <span className="font-semibold text-[#0F1E36] whitespace-nowrap">{user.fullName}</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden rounded-xl border border-[#D5D1C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F1E36] hover:bg-[#F7F6F2] whitespace-nowrap shrink-0"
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
