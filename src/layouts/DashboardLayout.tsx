import React, { useState } from 'react';
import {
  BarChart3,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import type { AppRoute, User } from '../lib/types';

interface DashboardLayoutProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  user: User;
  onLogout: () => void;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ route: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { route: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { route: '/students', label: 'Students', icon: Users },
  { route: '/students/new', label: 'Add Student', icon: UserPlus },
  { route: '/attendance', label: 'Attendance', icon: CalendarCheck },
  { route: '/reports', label: 'Reports', icon: BarChart3 },
  { route: '/settings', label: 'Settings', icon: Settings },
];

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  currentRoute,
  onNavigate,
  user,
  onLogout,
  title,
  subtitle,
  actions,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#101216] text-[#F5F5F5] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-[#303640] bg-[#191D25] transition-all duration-200 sticky top-0 h-screen ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <div className="h-[68px] flex items-center justify-between px-4 border-b border-[#303640]">
          {collapsed ? (
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="mx-auto cursor-pointer"
              aria-label="SCHOLARA Home"
            >
              <svg viewBox="0 0 64 64" fill="none" className="h-8 w-8">
                <rect width="64" height="64" rx="14" fill="#101216" />
                <path d="M32 10L41 19L32 25L23 19L32 10Z" fill="#A7E8D2" />
                <path d="M12 26C19 25 26 27 32 32V49C26 44 19 42 12 43V26Z" stroke="#F5F5F5" strokeWidth="3" strokeLinejoin="round" />
                <path d="M52 26C45 25 38 27 32 32V49C38 44 45 42 52 43V26Z" stroke="#A7E8D2" strokeWidth="3" strokeLinejoin="round" />
              </svg>
            </button>
          ) : (
            <Logo size="sm" onClick={() => onNavigate('/')} />
          )}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#303640] text-[#A5AAB4] hover:text-[#F5F5F5] hover:bg-[#222833] transition-colors cursor-pointer ${
              collapsed ? 'hidden' : ''
            }`}
            aria-label="Collapse sidebar"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#222833] text-[#A7E8D2]'
                    : 'text-[#A5AAB4] hover:text-[#F5F5F5] hover:bg-[#222833]/60'
                } ${collapsed ? 'justify-center' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#303640] space-y-2">
          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="w-full flex items-center justify-center rounded-lg py-2 text-[#A5AAB4] hover:text-[#F5F5F5] hover:bg-[#222833] transition-colors cursor-pointer"
              aria-label="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            title={collapsed ? 'Logout' : undefined}
            className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-[#A5AAB4] hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer whitespace-nowrap ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-[#101216]/80 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-[#191D25] border-r border-[#303640] flex flex-col h-full">
            <div className="h-[68px] flex items-center justify-between px-5 border-b border-[#303640]">
              <Logo size="sm" onClick={() => { setMobileOpen(false); onNavigate('/'); }} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#303640] text-[#A5AAB4]"
                aria-label="Close sidebar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = currentRoute === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onNavigate(item.route);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#222833] text-[#A7E8D2]'
                        : 'text-[#A5AAB4] hover:text-[#F5F5F5] hover:bg-[#222833]/60'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-[#303640]">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#A5AAB4] hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-[68px] flex items-center justify-between gap-4 border-b border-[#303640] bg-[#101216]/90 backdrop-blur-lg px-5 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#303640] bg-[#191D25] text-[#F5F5F5] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#A5AAB4] truncate">
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard')}
                  className="hover:text-[#F5F5F5] cursor-pointer"
                >
                  Workspace
                </button>
                <span aria-hidden="true">/</span>
                <span className="text-[#F5F5F5] truncate">{title}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {actions && <div className="hidden sm:flex items-center gap-2.5">{actions}</div>}
            <button
              type="button"
              onClick={() => onNavigate('/settings')}
              className="flex items-center gap-2.5 rounded-lg border border-[#303640] bg-[#191D25] pl-2 pr-3 py-1.5 hover:border-[#A7E8D2]/50 transition-colors cursor-pointer"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#222833] text-xs font-semibold text-[#A7E8D2]">
                {initials || 'U'}
              </span>
              <div className="hidden md:block text-left">
                <p className="text-xs font-semibold text-[#F5F5F5] leading-none truncate max-w-[140px]">
                  {user.name}
                </p>
                <p className="mt-1 text-[11px] text-[#A5AAB4] leading-none capitalize">
                  {user.role === 'admin' ? 'Administrator' : 'Member'}
                </p>
              </div>
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-5 lg:px-8 py-7 max-w-[1400px] w-full mx-auto">
          <div className="mb-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F5F5]">
                {title}
              </h1>
              {subtitle && <p className="mt-1 text-sm text-[#A5AAB4]">{subtitle}</p>}
            </div>
            {actions && <div className="flex sm:hidden flex-wrap items-center gap-2">{actions}</div>}
          </div>

          {children}
        </main>
      </div>
    </div>
  );
};
