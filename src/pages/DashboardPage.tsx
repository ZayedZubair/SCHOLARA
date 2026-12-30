import React, { useEffect, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { ArrowRight, CalendarCheck, UserCheck, UserPlus, Users, UserX } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../lib/api';
import { CHART_COLORS, CHART_FONT_FAMILY, DEPARTMENT_PALETTE } from '../lib/charts';
import type { AppRoute, DashboardSummary, User } from '../lib/types';

interface DashboardPageProps {
  user: User;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ user, onNavigate, onLogout }) => {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiRequest<DashboardSummary>('/api/dashboard/summary')
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.'))
      .finally(() => setLoading(false));
  }, []);

  const kpis = data
    ? [
        { label: 'Total Students', value: data.stats.totalStudents, icon: Users, meta: 'Registered in database' },
        { label: 'Active Students', value: data.stats.activeStudents, icon: UserCheck, meta: 'Currently enrolled' },
        { label: 'Present Today', value: data.stats.presentToday, icon: CalendarCheck, meta: data.today },
        { label: 'Absent Today', value: data.stats.absentToday, icon: UserX, meta: data.today },
      ]
    : [];

  const enrollmentChartData = data
    ? {
        labels: data.enrollmentTrend.map((p) => p.month),
        datasets: [
          {
            label: 'New Enrollments',
            data: data.enrollmentTrend.map((p) => p.count),
            borderColor: CHART_COLORS.mint,
            backgroundColor: CHART_COLORS.mintSoft,
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointBackgroundColor: '#101216',
            pointBorderColor: CHART_COLORS.mint,
            pointBorderWidth: 2,
          },
        ],
      }
    : null;

  const attendanceChartData = data
    ? {
        labels: data.attendanceTrend.map((p) => p.date.slice(5)),
        datasets: [
          {
            label: 'Present',
            data: data.attendanceTrend.map((p) => p.present),
            backgroundColor: CHART_COLORS.mint,
            borderRadius: 5,
            maxBarThickness: 22,
          },
          {
            label: 'Absent',
            data: data.attendanceTrend.map((p) => p.absent),
            backgroundColor: '#3B4455',
            borderRadius: 5,
            maxBarThickness: 22,
          },
        ],
      }
    : null;

  const departmentChartData = data
    ? {
        labels: data.departmentDistribution.map((d) => d.department),
        datasets: [
          {
            data: data.departmentDistribution.map((d) => d.count),
            backgroundColor: DEPARTMENT_PALETTE,
            borderColor: '#191D25',
            borderWidth: 2,
            hoverOffset: 6,
          },
        ],
      }
    : null;

  const baseAxisOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        position: 'top' as const,
        align: 'end' as const,
        labels: {
          color: CHART_COLORS.tick,
          boxWidth: 10,
          boxHeight: 10,
          usePointStyle: true,
          font: { family: CHART_FONT_FAMILY, size: 12 },
        },
      },
      tooltip: {
        backgroundColor: CHART_COLORS.tooltipBg,
        borderColor: CHART_COLORS.tooltipBorder,
        borderWidth: 1,
        titleColor: CHART_COLORS.textPrimary,
        bodyColor: CHART_COLORS.tick,
        padding: 10,
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: CHART_COLORS.tick, font: { family: CHART_FONT_FAMILY, size: 11 } },
      },
      y: {
        beginAtZero: true,
        grid: { color: CHART_COLORS.grid },
        ticks: {
          color: CHART_COLORS.tick,
          precision: 0,
          font: { family: CHART_FONT_FAMILY, size: 11 },
        },
      },
    },
  };

  return (
    <DashboardLayout
      currentRoute="/dashboard"
      onNavigate={onNavigate}
      user={user}
      onLogout={onLogout}
      title="Dashboard"
      subtitle="Live overview of student enrollment, daily attendance, and department activity."
      actions={
        user.role === 'admin' ? (
          <button
            type="button"
            onClick={() => onNavigate('/students/new')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#A7E8D2] px-4 py-2 text-xs font-semibold text-[#101216] hover:bg-[#b8f0dc] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add Student
          </button>
        ) : undefined
      }
    >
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
          {/* Four KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {kpis.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="rounded-xl border border-[#303640] bg-[#191D25] p-5 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-[#A5AAB4]">{item.label}</p>
                    <Icon className="h-4 w-4 text-[#A7E8D2]" />
                  </div>
                  <p className="mt-4 font-display text-3xl font-bold text-[#F5F5F5] tabular-nums">
                    {item.value.toLocaleString()}
                  </p>
                  <p className="mt-1 text-xs text-[#A5AAB4]/80 font-mono">{item.meta}</p>
                </div>
              );
            })}
          </div>

          {/* Primary Charts Grid */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-xl border border-[#303640] bg-[#191D25] p-6">
              <div className="mb-5">
                <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                  Attendance Overview
                </h2>
                <p className="text-xs text-[#A5AAB4]">Present vs. absent entries across recent sessions</p>
              </div>
              <div className="h-[270px]">
                {attendanceChartData && <Bar data={attendanceChartData} options={baseAxisOptions} />}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-[#303640] bg-[#191D25] p-6 flex flex-col">
              <div className="mb-5">
                <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                  Department Distribution
                </h2>
                <p className="text-xs text-[#A5AAB4]">Share of registered students per faculty</p>
              </div>
              <div className="flex-1 min-h-[270px] flex items-center justify-center">
                {departmentChartData && (
                  <Doughnut
                    data={departmentChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      cutout: '64%',
                      plugins: {
                        legend: {
                          position: 'bottom',
                          labels: {
                            color: CHART_COLORS.tick,
                            boxWidth: 10,
                            padding: 14,
                            usePointStyle: true,
                            font: { family: CHART_FONT_FAMILY, size: 11 },
                          },
                        },
                        tooltip: {
                          backgroundColor: CHART_COLORS.tooltipBg,
                          borderColor: CHART_COLORS.tooltipBorder,
                          borderWidth: 1,
                          titleColor: CHART_COLORS.textPrimary,
                          bodyColor: CHART_COLORS.tick,
                        },
                      },
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Enrollment Trend Chart */}
          <div className="rounded-xl border border-[#303640] bg-[#191D25] p-6">
            <div className="mb-5">
              <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                Student Enrollment Trend
              </h2>
              <p className="text-xs text-[#A5AAB4]">Registrations grouped by enrollment month</p>
            </div>
            <div className="h-[230px]">
              {enrollmentChartData && <Line data={enrollmentChartData} options={baseAxisOptions} />}
            </div>
          </div>

          {/* Recent Activity Tables */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-xl border border-[#303640] bg-[#191D25] p-6">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                    Recent Student Registrations
                  </h2>
                  <p className="text-xs text-[#A5AAB4]">Latest records added to the directory</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/students')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#A7E8D2] hover:underline cursor-pointer"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                      <th className="pb-3 pr-4">Student</th>
                      <th className="pb-3 pr-4">Roll No.</th>
                      <th className="pb-3 pr-4">Department</th>
                      <th className="pb-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#303640]/60">
                    {data.recentStudents.map((s) => (
                      <tr key={s.id} className="hover:bg-[#222833]/50 transition-colors">
                        <td className="py-3 pr-4 font-medium text-[#F5F5F5] whitespace-nowrap">{s.full_name}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-[#A5AAB4] tabular-nums whitespace-nowrap">
                          {s.roll_number}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#A5AAB4] whitespace-nowrap">{s.department}</td>
                        <td className="py-3 text-right text-xs font-medium whitespace-nowrap">
                          <span className={s.status === 'Active' ? 'text-[#A7E8D2]' : 'text-[#A5AAB4]'}>
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {data.recentStudents.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-sm text-[#A5AAB4]">
                          No student records yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-[#303640] bg-[#191D25] p-6">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                    Recent Attendance Activity
                  </h2>
                  <p className="text-xs text-[#A5AAB4]">Latest logged student statuses</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/attendance')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#A7E8D2] hover:underline cursor-pointer"
                >
                  Manage
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="divide-y divide-[#303640]/60">
                {data.recentAttendance.map((r) => (
                  <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F5F5F5] truncate">{r.full_name}</p>
                      <p className="text-xs text-[#A5AAB4] font-mono tabular-nums">
                        {r.roll_number} · {r.attendance_date}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        r.status === 'Present' ? 'text-[#A7E8D2]' : 'text-rose-300'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                ))}
                {data.recentAttendance.length === 0 && (
                  <p className="py-8 text-center text-sm text-[#A5AAB4]">No attendance entries yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
};
