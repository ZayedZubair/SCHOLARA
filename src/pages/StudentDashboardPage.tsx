import React, { useCallback, useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  Bell,
  BookOpen,
  CalendarCheck,
  Check,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { apiRequest } from '../lib/api';
import { CHART_COLORS, CHART_FONT_FAMILY } from '../lib/charts';
import type { AppRoute, AttendanceStatus, StudentPortalData, User } from '../lib/types';

type StudentTab = 'overview' | 'courses' | 'attendance' | 'notifications' | 'profile';

interface StudentDashboardPageProps {
  user: User;
  onUserUpdated: (user: User) => void;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

export const StudentDashboardPage: React.FC<StudentDashboardPageProps> = ({
  user,
  onUserUpdated,
  onNavigate,
  onLogout,
}) => {
  const [tab, setTab] = useState<StudentTab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [data, setData] = useState<StudentPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Selected course for detailed attendance history
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');

  // Profile edit state
  const [nameInput, setNameInput] = useState(user.name);
  const [phoneInput, setPhoneInput] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState('');

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<StudentPortalData>('/api/student/me');
      setData(res);
      setNameInput(res.profile.full_name);
      setPhoneInput(res.profile.phone);
      if (res.courseAttendance.length > 0) {
        setSelectedCourseId((prev) => prev || String(res.courseAttendance[0].course_id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your student portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const handleMarkRead = async (id: number) => {
    try {
      await apiRequest(`/api/student/notifications/${id}/read`, { method: 'POST' });
      setData((prev) =>
        prev
          ? {
              ...prev,
              notifications: prev.notifications.map((n) =>
                n.id === id ? { ...n, is_read: 1 } : n
              ),
            }
          : prev
      );
    } catch {
      // Silently ignore transient mark-read failures
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback('');
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ name: nameInput, email: user.email, phone: phoneInput }),
      });
      onUserUpdated(res.user);
      setProfileFeedback('Personal profile updated.');
      await loadPortal();
    } catch (err) {
      setProfileFeedback(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const unreadCount = data ? data.notifications.filter((n) => n.is_read === 0).length : 0;

  const navItems: Array<{ id: StudentTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'courses', label: 'My Courses', icon: BookOpen },
    { id: 'attendance', label: 'My Attendance', icon: CalendarCheck },
    { id: 'notifications', label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}`, icon: Bell },
    { id: 'profile', label: 'My Profile', icon: UserIcon },
  ];

  const performanceChart =
    data && data.academic.courses.length > 0
      ? {
          labels: data.academic.courses.map((c) => c.course_code),
          datasets: [
            {
              label: 'Score (%)',
              data: data.academic.courses.map((c) => c.score),
              backgroundColor: CHART_COLORS.mint,
              borderRadius: 6,
              maxBarThickness: 38,
            },
          ],
        }
      : null;

  const courseAttendanceChart =
    data && data.courseAttendance.length > 0
      ? {
          labels: data.courseAttendance.map((c) => c.course_code),
          datasets: [
            {
              label: 'Attendance (%)',
              data: data.courseAttendance.map((c) => c.percentage),
              backgroundColor: CHART_COLORS.mint,
              borderRadius: 6,
              maxBarThickness: 40,
            },
          ],
        }
      : null;

  const activeCourseSummary =
    data?.courseAttendance.find((c) => String(c.course_id) === selectedCourseId) ||
    data?.courseAttendance[0] ||
    null;

  const statusColor = (status: AttendanceStatus) => {
    if (status === 'Present') return 'text-[#A7E8D2]';
    if (status === 'Late') return 'text-amber-300';
    return 'text-rose-300';
  };

  return (
    <div className="min-h-screen bg-[#101216] text-[#F5F5F5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-[248px] shrink-0 border-r border-[#303640] bg-[#191D25] sticky top-0 h-screen">
        <div className="h-[68px] flex items-center px-5 border-b border-[#303640]">
          <Logo size="sm" onClick={() => onNavigate('/')} />
        </div>

        <div className="px-5 py-4 border-b border-[#303640]/70">
          <p className="text-[11px] font-medium text-[#A7E8D2]">Student Portal</p>
          <p className="mt-1 text-sm font-semibold text-[#F5F5F5] truncate">{user.name}</p>
          {data && (
            <p className="text-xs font-mono text-[#A5AAB4] tabular-nums">{data.profile.roll_number}</p>
          )}
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-[#222833] text-[#A7E8D2]' : 'text-[#A5AAB4] hover:text-[#F5F5F5] hover:bg-[#222833]/60'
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
            onClick={onLogout}
            className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#A5AAB4] hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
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
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setTab(item.id); setMobileOpen(false); }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium cursor-pointer ${
                      tab === item.id ? 'bg-[#222833] text-[#A7E8D2]' : 'text-[#A5AAB4] hover:text-[#F5F5F5]'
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
                onClick={() => { setMobileOpen(false); onLogout(); }}
                className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#A5AAB4] hover:text-rose-300 cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-[68px] flex items-center justify-between gap-4 border-b border-[#303640] bg-[#101216]/90 backdrop-blur-lg px-5 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#303640] bg-[#191D25] text-[#F5F5F5] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-xs text-[#A5AAB4]">
              Student Portal <span aria-hidden="true" className="mx-1.5">/</span>
              <span className="text-[#F5F5F5] capitalize">{tab}</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs font-mono text-[#A7E8D2]">
              {data?.profile.roll_number || 'Student'}
            </span>
            <button
              type="button"
              onClick={() => setTab('profile')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#303640] bg-[#191D25] text-[#A7E8D2] cursor-pointer"
              aria-label="View profile"
            >
              <GraduationCap className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 px-5 lg:px-8 py-7 max-w-[1320px] w-full mx-auto">
          {error && (
            <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 rounded-xl border border-[#303640] bg-[#191D25] animate-pulse" />
              ))}
            </div>
          ) : data ? (
            <div className="space-y-6">
              {/* Welcome Banner */}
              <div className="rounded-2xl border border-[#303640] bg-[#191D25] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#A7E8D2] mb-1">Welcome Back</p>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F5F5]">
                    {data.profile.full_name}
                  </h1>
                  <p className="mt-1.5 text-sm text-[#A5AAB4]">
                    {data.profile.department} <span aria-hidden="true" className="mx-1.5">·</span> Semester {data.profile.semester}{' '}
                    <span aria-hidden="true" className="mx-1.5">·</span>{' '}
                    <span className="font-mono text-xs text-[#F5F5F5]">{data.profile.roll_number}</span>
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-[#A5AAB4]">Enrollment Status</p>
                  <p className="mt-1 text-sm font-semibold text-[#A7E8D2]">{data.profile.status}</p>
                </div>
              </div>

              {tab === 'overview' && (
                <>
                  {/* Student Summary Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
                    <div className="rounded-xl border border-[#303640] bg-[#191D25] p-5">
                      <p className="text-xs text-[#A5AAB4]">Current GPA</p>
                      <p className="mt-3 font-display text-3xl font-bold text-[#A7E8D2] tabular-nums">
                        {data.academic.completedCourses > 0 ? data.academic.gpa.toFixed(2) : '—'}
                      </p>
                      <p className="mt-1 text-xs text-[#A5AAB4]">4.0 scale</p>
                    </div>
                    <div className="rounded-xl border border-[#303640] bg-[#191D25] p-5">
                      <p className="text-xs text-[#A5AAB4]">Enrolled Courses</p>
                      <p className="mt-3 font-display text-3xl font-bold text-[#F5F5F5] tabular-nums">
                        {data.courseAttendance.length}
                      </p>
                      <p className="mt-1 text-xs text-[#A5AAB4]">
                        Tracked independently
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#303640] bg-[#191D25] p-5">
                      <p className="text-xs text-[#A5AAB4]">Enrolled Credits</p>
                      <p className="mt-3 font-display text-3xl font-bold text-[#F5F5F5] tabular-nums">
                        {data.academic.totalCredits}
                      </p>
                      <p className="mt-1 text-xs text-[#A5AAB4]">
                        {data.academic.completedCourses} courses graded
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#303640] bg-[#191D25] p-5">
                      <p className="text-xs text-[#A5AAB4]">Average Score</p>
                      <p className="mt-3 font-display text-3xl font-bold text-[#F5F5F5] tabular-nums">
                        {data.academic.completedCourses > 0 ? `${data.academic.averageScore}%` : '—'}
                      </p>
                      <p className="mt-1 text-xs text-[#A5AAB4]">Current term</p>
                    </div>
                  </div>

                  {/* Charts */}
                  <div className="grid lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-6 rounded-xl border border-[#303640] bg-[#191D25] p-6">
                      <h2 className="font-display text-base font-semibold text-[#F5F5F5] mb-1">
                        Academic Performance Overview
                      </h2>
                      <p className="text-xs text-[#A5AAB4] mb-5">Your scores by enrolled course</p>
                      <div className="h-[250px] flex items-center justify-center">
                        {performanceChart ? (
                          <Bar
                            data={performanceChart}
                            options={{
                              responsive: true,
                              maintainAspectRatio: false,
                              plugins: { legend: { display: false } },
                              scales: {
                                x: { grid: { display: false }, ticks: { color: CHART_COLORS.tick, font: { family: CHART_FONT_FAMILY, size: 11 } } },
                                y: { min: 0, max: 100, grid: { color: CHART_COLORS.grid }, ticks: { color: CHART_COLORS.tick, font: { family: CHART_FONT_FAMILY, size: 11 } } },
                              },
                            }}
                          />
                        ) : (
                          <p className="text-sm text-[#A5AAB4]">Course grades will appear once published by faculty.</p>
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-6 rounded-xl border border-[#303640] bg-[#191D25] p-6 flex flex-col">
                      <h2 className="font-display text-base font-semibold text-[#F5F5F5] mb-1">
                        Course-Wise Attendance (%)
                      </h2>
                      <p className="text-xs text-[#A5AAB4] mb-5">Calculated independently for every enrolled subject</p>
                      <div className="flex-1 min-h-[250px] flex items-center justify-center">
                        {courseAttendanceChart ? (
                          <Bar
                            data={courseAttendanceChart}
                            options={{
                              responsive: true,
                              maintainAspectRatio: false,
                              plugins: { legend: { display: false } },
                              scales: {
                                x: { grid: { display: false }, ticks: { color: CHART_COLORS.tick, font: { family: CHART_FONT_FAMILY, size: 11 } } },
                                y: { min: 0, max: 100, grid: { color: CHART_COLORS.grid }, ticks: { color: CHART_COLORS.tick, font: { family: CHART_FONT_FAMILY, size: 11 } } },
                              },
                            }}
                          />
                        ) : (
                          <p className="text-sm text-[#A5AAB4]">No course attendance records yet.</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Independent Course-Wise Attendance Table */}
                  <div className="rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#303640] flex items-center justify-between gap-4">
                      <div>
                        <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                          Course-Wise Attendance Summary
                        </h2>
                        <p className="text-xs text-[#A5AAB4] mt-0.5">
                          Each course is tracked independently — percentages are never combined.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('attendance')}
                        className="text-xs font-medium text-[#A7E8D2] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Full history
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                            <th className="py-3 px-6">Course</th>
                            <th className="py-3 px-4">Code</th>
                            <th className="py-3 px-4 text-right">Total Classes</th>
                            <th className="py-3 px-4 text-right">Attended</th>
                            <th className="py-3 px-4 text-right">Missed</th>
                            <th className="py-3 px-6 text-right w-52">Attendance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#303640]/60">
                          {data.courseAttendance.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-10 text-center text-sm text-[#A5AAB4]">
                                No enrolled courses found yet.
                              </td>
                            </tr>
                          ) : (
                            data.courseAttendance.map((c) => (
                              <tr key={c.course_id} className="hover:bg-[#222833]/50 transition-colors">
                                <td className="py-3.5 px-6 font-medium text-[#F5F5F5] whitespace-nowrap">{c.course_title}</td>
                                <td className="py-3.5 px-4 font-mono text-xs text-[#A7E8D2] whitespace-nowrap">{c.course_code}</td>
                                <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">{c.total_classes}</td>
                                <td className="py-3.5 px-4 text-right font-mono text-xs text-[#F5F5F5] tabular-nums">{c.attended}</td>
                                <td className="py-3.5 px-4 text-right font-mono text-xs text-rose-300 tabular-nums">{c.missed}</td>
                                <td className="py-3.5 px-6">
                                  <div className="flex items-center justify-end gap-3">
                                    <div className="w-24 h-1.5 rounded-full bg-[#303640] overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-[#A7E8D2]"
                                        style={{ width: `${Math.min(100, c.percentage)}%` }}
                                      />
                                    </div>
                                    <span className="font-mono text-xs font-semibold text-[#A7E8D2] tabular-nums w-12 text-right">
                                      {c.percentage}%
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Activity & Notifications */}
                  <div className="grid lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 rounded-xl border border-[#303640] bg-[#191D25] p-6">
                      <h2 className="font-display text-base font-semibold text-[#F5F5F5] mb-4">
                        Recent Activity
                      </h2>
                      <div className="divide-y divide-[#303640]/60">
                        {data.recentActivity.map((act) => (
                          <div key={act.id} className="py-3 flex items-center justify-between gap-4">
                            <div>
                              <p className="text-sm font-medium text-[#F5F5F5]">{act.title}</p>
                              <p className="text-xs text-[#A5AAB4]">{act.detail}</p>
                            </div>
                            <span className="font-mono text-xs text-[#A5AAB4] tabular-nums shrink-0">{act.date}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-5 rounded-xl border border-[#303640] bg-[#191D25] p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="font-display text-base font-semibold text-[#F5F5F5]">Notifications</h2>
                        <button
                          type="button"
                          onClick={() => setTab('notifications')}
                          className="text-xs font-medium text-[#A7E8D2] hover:underline cursor-pointer"
                        >
                          View all
                        </button>
                      </div>
                      <div className="space-y-3">
                        {data.notifications.slice(0, 3).map((n) => (
                          <div
                            key={n.id}
                            className={`rounded-lg border p-3.5 ${
                              n.is_read ? 'border-[#303640]/60 bg-[#101216]/50' : 'border-[#A7E8D2]/35 bg-[#101216]'
                            }`}
                          >
                            <p className="text-xs font-medium text-[#A7E8D2]">{n.category}</p>
                            <p className="mt-1 text-sm font-semibold text-[#F5F5F5]">{n.title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-[#A5AAB4]">{n.message}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {tab === 'courses' && (
                <div className="rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#303640]">
                    <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                      Academic Performance &amp; Courses
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                          <th className="py-3.5 px-6">Code</th>
                          <th className="py-3.5 px-4">Course Title</th>
                          <th className="py-3.5 px-4">Instructor</th>
                          <th className="py-3.5 px-4 text-right">Credits</th>
                          <th className="py-3.5 px-4 text-right">Score</th>
                          <th className="py-3.5 px-6 text-right">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#303640]/60">
                        {data.academic.courses.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-sm text-[#A5AAB4]">
                              No courses have been assigned to your profile yet.
                            </td>
                          </tr>
                        ) : (
                          data.academic.courses.map((c) => (
                            <tr key={c.id} className="hover:bg-[#222833]/50 transition-colors">
                              <td className="py-3.5 px-6 font-mono text-xs text-[#A7E8D2] whitespace-nowrap">{c.course_code}</td>
                              <td className="py-3.5 px-4 font-medium text-[#F5F5F5] whitespace-nowrap">{c.course_title}</td>
                              <td className="py-3.5 px-4 text-xs text-[#A5AAB4] whitespace-nowrap">{c.instructor}</td>
                              <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">{c.credits}</td>
                              <td className="py-3.5 px-4 text-right font-mono text-xs text-[#F5F5F5] tabular-nums">{c.score}%</td>
                              <td className="py-3.5 px-6 text-right font-mono text-xs font-semibold text-[#A7E8D2]">{c.grade}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'attendance' && (
                <div className="space-y-6">
                  {/* Per-Course Chart */}
                  <div className="rounded-xl border border-[#303640] bg-[#191D25] p-6">
                    <h2 className="font-display text-base font-semibold text-[#F5F5F5] mb-1">
                      Attendance Percentage by Course
                    </h2>
                    <p className="text-xs text-[#A5AAB4] mb-5">
                      Formula per subject: (Classes Attended ÷ Total Classes) × 100
                    </p>
                    <div className="h-[250px]">
                      {courseAttendanceChart ? (
                        <Bar
                          data={courseAttendanceChart}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: { legend: { display: false } },
                            scales: {
                              x: { grid: { display: false }, ticks: { color: CHART_COLORS.tick, font: { family: CHART_FONT_FAMILY, size: 11 } } },
                              y: { min: 0, max: 100, grid: { color: CHART_COLORS.grid }, ticks: { color: CHART_COLORS.tick, font: { family: CHART_FONT_FAMILY, size: 11 } } },
                            },
                          }}
                        />
                      ) : (
                        <p className="text-sm text-[#A5AAB4]">No enrolled courses yet.</p>
                      )}
                    </div>
                  </div>

                  {/* Per-Course Table */}
                  <div className="rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#303640]">
                      <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                        Course-Wise Attendance Breakdown
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                            <th className="py-3.5 px-6">Course</th>
                            <th className="py-3.5 px-4">Code</th>
                            <th className="py-3.5 px-4 text-right">Total Classes</th>
                            <th className="py-3.5 px-4 text-right">Attended</th>
                            <th className="py-3.5 px-4 text-right">Late</th>
                            <th className="py-3.5 px-4 text-right">Missed</th>
                            <th className="py-3.5 px-6 text-right w-52">Attendance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#303640]/60">
                          {data.courseAttendance.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-12 text-center text-sm text-[#A5AAB4]">
                                No course attendance records recorded yet.
                              </td>
                            </tr>
                          ) : (
                            data.courseAttendance.map((c) => {
                              const isSelected = activeCourseSummary?.course_id === c.course_id;
                              return (
                                <tr
                                  key={c.course_id}
                                  onClick={() => setSelectedCourseId(String(c.course_id))}
                                  className={`cursor-pointer transition-colors ${
                                    isSelected ? 'bg-[#222833]/80' : 'hover:bg-[#222833]/40'
                                  }`}
                                >
                                  <td className="py-3.5 px-6 font-medium text-[#F5F5F5] whitespace-nowrap">{c.course_title}</td>
                                  <td className="py-3.5 px-4 font-mono text-xs text-[#A7E8D2] whitespace-nowrap">{c.course_code}</td>
                                  <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">{c.total_classes}</td>
                                  <td className="py-3.5 px-4 text-right font-mono text-xs text-[#F5F5F5] tabular-nums">{c.attended}</td>
                                  <td className="py-3.5 px-4 text-right font-mono text-xs text-amber-300 tabular-nums">{c.late}</td>
                                  <td className="py-3.5 px-4 text-right font-mono text-xs text-rose-300 tabular-nums">{c.missed}</td>
                                  <td className="py-3.5 px-6">
                                    <div className="flex items-center justify-end gap-3">
                                      <div className="w-24 h-1.5 rounded-full bg-[#303640] overflow-hidden">
                                        <div
                                          className="h-full rounded-full bg-[#A7E8D2]"
                                          style={{ width: `${Math.min(100, c.percentage)}%` }}
                                        />
                                      </div>
                                      <span className="font-mono text-xs font-semibold text-[#A7E8D2] tabular-nums w-12 text-right">
                                        {c.percentage}%
                                      </span>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Course-Specific History */}
                  {activeCourseSummary && (
                    <div className="rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
                      <div className="px-6 py-4 border-b border-[#303640] flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                            {activeCourseSummary.course_code} — Attendance History
                          </h2>
                          <p className="text-xs text-[#A5AAB4] mt-0.5 tabular-nums">
                            {activeCourseSummary.attended} attended · {activeCourseSummary.missed} missed · {activeCourseSummary.percentage}%
                          </p>
                        </div>
                        <select
                          value={String(activeCourseSummary.course_id)}
                          onChange={(e) => setSelectedCourseId(e.target.value)}
                          aria-label="Select course history"
                          className="rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2 text-xs text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                        >
                          {data.courseAttendance.map((c) => (
                            <option key={c.course_id} value={c.course_id}>
                              {c.course_code} — {c.course_title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                              <th className="py-3.5 px-6">Session Date</th>
                              <th className="py-3.5 px-6 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#303640]/60">
                            {activeCourseSummary.history.length === 0 ? (
                              <tr>
                                <td colSpan={2} className="py-10 text-center text-sm text-[#A5AAB4]">
                                  No sessions logged for this course yet.
                                </td>
                              </tr>
                            ) : (
                              activeCourseSummary.history.map((h) => (
                                <tr key={h.id} className="hover:bg-[#222833]/50 transition-colors">
                                  <td className="py-3 px-6 font-mono text-xs text-[#F5F5F5] tabular-nums">
                                    {h.attendance_date}
                                  </td>
                                  <td className="py-3 px-6 text-right text-xs font-semibold">
                                    <span className={statusColor(h.status)}>{h.status}</span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'notifications' && (
                <div className="space-y-4">
                  {data.notifications.length === 0 ? (
                    <div className="rounded-xl border border-[#303640] bg-[#191D25] p-8 text-center text-sm text-[#A5AAB4]">
                      You have no notifications right now.
                    </div>
                  ) : (
                    data.notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-xl border p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                          n.is_read ? 'border-[#303640] bg-[#191D25]' : 'border-[#A7E8D2]/40 bg-[#191D25]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2 text-xs text-[#A5AAB4]">
                            <span className="text-[#A7E8D2] font-medium">{n.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{n.created_at.slice(0, 10)}</span>
                            {!n.is_read && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#F5F5F5] font-medium">Unread</span>
                              </>
                            )}
                          </div>
                          <h3 className="mt-1.5 font-display text-base font-semibold text-[#F5F5F5]">{n.title}</h3>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#A5AAB4]">{n.message}</p>
                        </div>
                        {!n.is_read && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(n.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#303640] bg-[#101216] px-3 py-1.5 text-xs font-medium text-[#A7E8D2] hover:border-[#A7E8D2]/50 shrink-0 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Mark read
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'profile' && (
                <div className="grid lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 rounded-xl border border-[#303640] bg-[#191D25] p-6 space-y-4">
                    <h2 className="font-display text-base font-semibold text-[#F5F5F5]">Academic Identity</h2>
                    <dl className="space-y-3 text-sm pt-2 border-t border-[#303640]">
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#A5AAB4]">Student ID</dt>
                        <dd className="font-mono text-xs text-[#A7E8D2]">{data.profile.roll_number}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#A5AAB4]">Department</dt>
                        <dd className="text-[#F5F5F5]">{data.profile.department}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#A5AAB4]">Semester</dt>
                        <dd className="font-mono text-xs text-[#F5F5F5] tabular-nums">Semester {data.profile.semester}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#A5AAB4]">Enrolled On</dt>
                        <dd className="font-mono text-xs text-[#F5F5F5] tabular-nums">{data.profile.enrollment_date}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#A5AAB4]">Account Email</dt>
                        <dd className="text-xs text-[#F5F5F5]">{user.email}</dd>
                      </div>
                    </dl>
                  </div>

                  <form
                    onSubmit={handleUpdateProfile}
                    className="lg:col-span-7 rounded-xl border border-[#303640] bg-[#191D25] p-6 space-y-4"
                  >
                    <h2 className="font-display text-base font-semibold text-[#F5F5F5]">Update Personal Details</h2>
                    <div>
                      <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Full Name</label>
                      <input
                        type="text"
                        required
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Phone Number</label>
                      <input
                        type="text"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                      />
                    </div>
                    {profileFeedback && <p className="text-xs text-[#A7E8D2]">{profileFeedback}</p>}
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="rounded-lg bg-[#A7E8D2] px-5 py-2.5 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] disabled:opacity-60 cursor-pointer"
                      >
                        {savingProfile ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
};
