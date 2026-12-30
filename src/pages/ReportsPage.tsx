import React, { useEffect, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import { Download } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest, downloadReportCsv } from '../lib/api';
import { CHART_COLORS, CHART_FONT_FAMILY } from '../lib/charts';
import type { AppRoute, ReportSummary, User } from '../lib/types';

interface ReportsPageProps {
  user: User;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ user, onNavigate, onLogout }) => {
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState<'students' | 'attendance' | null>(null);

  useEffect(() => {
    setLoading(true);
    apiRequest<ReportSummary>('/api/reports/summary')
      .then((data) => setReport(data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load reports.'))
      .finally(() => setLoading(false));
  }, []);

  const handleExport = async (type: 'students' | 'attendance') => {
    setExporting(type);
    setError('');
    try {
      await downloadReportCsv(type);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export CSV.');
    } finally {
      setExporting(null);
    }
  };

  const deptChartData = report
    ? {
        labels: report.departmentBreakdown.map((d) => d.department),
        datasets: [
          {
            label: 'Students',
            data: report.departmentBreakdown.map((d) => d.studentCount),
            backgroundColor: CHART_COLORS.mint,
            borderRadius: 6,
            maxBarThickness: 38,
          },
        ],
      }
    : null;

  const rateChartData = report
    ? {
        labels: [...report.dailySummary].reverse().map((d) => d.date.slice(5)),
        datasets: [
          {
            label: 'Attendance Rate (%)',
            data: [...report.dailySummary].reverse().map((d) => d.rate),
            borderColor: CHART_COLORS.mint,
            backgroundColor: CHART_COLORS.mintSoft,
            fill: true,
            tension: 0.3,
            pointRadius: 3.5,
            pointBackgroundColor: '#101216',
            pointBorderColor: CHART_COLORS.mint,
            pointBorderWidth: 2,
          },
        ],
      }
    : null;

  const commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: CHART_COLORS.tooltipBg,
        borderColor: CHART_COLORS.tooltipBorder,
        borderWidth: 1,
        titleColor: CHART_COLORS.textPrimary,
        bodyColor: CHART_COLORS.tick,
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
        ticks: { color: CHART_COLORS.tick, font: { family: CHART_FONT_FAMILY, size: 11 } },
      },
    },
  };

  return (
    <DashboardLayout
      currentRoute="/reports"
      onNavigate={onNavigate}
      user={user}
      onLogout={onLogout}
      title="Reports"
      subtitle="Database-generated department analytics, daily summaries, and CSV exports."
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('students')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#303640] bg-[#191D25] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#A7E8D2]/50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#A7E8D2]" />
            {exporting === 'students' ? 'Exporting...' : 'Students CSV'}
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('attendance')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#A7E8D2] px-3.5 py-2 text-xs font-semibold text-[#101216] hover:bg-[#b8f0dc] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting === 'attendance' ? 'Exporting...' : 'Attendance CSV'}
          </button>
        </div>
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
            <div key={i} className="h-24 rounded-xl border border-[#303640] bg-[#191D25] animate-pulse" />
          ))}
        </div>
      ) : report ? (
        <div className="space-y-6">
          {/* Overview Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="rounded-xl border border-[#303640] bg-[#191D25] p-5">
              <p className="text-xs text-[#A5AAB4]">Total Registered</p>
              <p className="mt-2 font-display text-3xl font-bold text-[#F5F5F5] tabular-nums">
                {report.overview.totalStudents}
              </p>
            </div>
            <div className="rounded-xl border border-[#303640] bg-[#191D25] p-5">
              <p className="text-xs text-[#A5AAB4]">Attendance Percentage</p>
              <p className="mt-2 font-display text-3xl font-bold text-[#A7E8D2] tabular-nums">
                {report.overview.overallAttendanceRate}%
              </p>
            </div>
            <div className="rounded-xl border border-[#303640] bg-[#191D25] p-5">
              <p className="text-xs text-[#A5AAB4]">Total Present Logs</p>
              <p className="mt-2 font-display text-3xl font-bold text-[#F5F5F5] tabular-nums">
                {report.overview.totalPresent.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-[#303640] bg-[#191D25] p-5">
              <p className="text-xs text-[#A5AAB4]">Total Absent Logs</p>
              <p className="mt-2 font-display text-3xl font-bold text-[#F5F5F5] tabular-nums">
                {report.overview.totalAbsent.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#303640] bg-[#191D25] p-6">
              <h2 className="font-display text-base font-semibold text-[#F5F5F5] mb-1">
                Department-Wise Enrollment
              </h2>
              <p className="text-xs text-[#A5AAB4] mb-5">Number of registered students per department</p>
              <div className="h-[250px]">
                {deptChartData && <Bar data={deptChartData} options={commonOptions} />}
              </div>
            </div>

            <div className="rounded-xl border border-[#303640] bg-[#191D25] p-6">
              <h2 className="font-display text-base font-semibold text-[#F5F5F5] mb-1">
                Daily Attendance Rate (%)
              </h2>
              <p className="text-xs text-[#A5AAB4] mb-5">Recent daily attendance percentage trend</p>
              <div className="h-[250px]">
                {rateChartData && (
                  <Line
                    data={rateChartData}
                    options={{
                      ...commonOptions,
                      scales: {
                        ...commonOptions.scales,
                        y: { ...commonOptions.scales.y, max: 100 },
                      },
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Course-Wise Attendance Summary Table */}
          {report.courseReports && report.courseReports.length > 0 && (
            <div className="rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
              <div className="px-6 py-4 border-b border-[#303640]">
                <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                  Course-Wise Attendance Summary
                </h2>
                <p className="text-xs text-[#A5AAB4] mt-0.5">
                  Independent attendance rate per subject: ((Present + Late) ÷ Total Classes) × 100
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                      <th className="py-3 px-6">Course</th>
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4 text-right">Enrolled</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Present</th>
                      <th className="py-3 px-4 text-right">Late</th>
                      <th className="py-3 px-4 text-right">Absent</th>
                      <th className="py-3 px-6 text-right">Attendance %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#303640]/60">
                    {report.courseReports.map((c) => (
                      <tr key={c.course_id} className="hover:bg-[#222833]/50 transition-colors">
                        <td className="py-3.5 px-6 font-medium text-[#F5F5F5] whitespace-nowrap">{c.course_title}</td>
                        <td className="py-3.5 px-4 font-mono text-xs text-[#A7E8D2] whitespace-nowrap">{c.course_code}</td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">{c.enrolled_count}</td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">{c.total_records}</td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A7E8D2] tabular-nums">{c.present}</td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-amber-300 tabular-nums">{c.late}</td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-rose-300 tabular-nums">{c.absent}</td>
                        <td className="py-3.5 px-6 text-right font-mono text-xs font-semibold text-[#A7E8D2] tabular-nums">
                          {c.percentage}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Department Breakdown Table */}
          <div className="rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#303640]">
              <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                Department Breakdown
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                    <th className="py-3 px-6">Department</th>
                    <th className="py-3 px-4 text-right">Students</th>
                    <th className="py-3 px-4 text-right">Attendance Logs</th>
                    <th className="py-3 px-4 text-right">Present Count</th>
                    <th className="py-3 px-6 text-right">Attendance Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#303640]/60">
                  {report.departmentBreakdown.map((dept) => (
                    <tr key={dept.department} className="hover:bg-[#222833]/50 transition-colors">
                      <td className="py-3.5 px-6 font-medium text-[#F5F5F5]">{dept.department}</td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">
                        {dept.studentCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">
                        {dept.attendanceRecords}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">
                        {dept.presentCount}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono text-xs font-semibold text-[#A7E8D2] tabular-nums">
                        {dept.attendanceRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Daily & Monthly Summaries */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
              <div className="px-6 py-4 border-b border-[#303640]">
                <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                  Daily Attendance Summary
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                      <th className="py-3 px-6">Date</th>
                      <th className="py-3 px-4 text-right">Present</th>
                      <th className="py-3 px-4 text-right">Absent</th>
                      <th className="py-3 px-6 text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#303640]/60">
                    {report.dailySummary.map((d) => (
                      <tr key={d.date} className="hover:bg-[#222833]/50 transition-colors">
                        <td className="py-3 px-6 font-mono text-xs text-[#F5F5F5] tabular-nums">{d.date}</td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#A7E8D2] tabular-nums">
                          {d.present}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-rose-300 tabular-nums">
                          {d.absent}
                        </td>
                        <td className="py-3 px-6 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">
                          {d.rate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
              <div className="px-6 py-4 border-b border-[#303640]">
                <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                  Monthly Overview
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                      <th className="py-3 px-6">Month</th>
                      <th className="py-3 px-4 text-right">Logs</th>
                      <th className="py-3 px-6 text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#303640]/60">
                    {report.monthlyOverview.map((m) => (
                      <tr key={m.month} className="hover:bg-[#222833]/50 transition-colors">
                        <td className="py-3 px-6 font-mono text-xs text-[#F5F5F5] tabular-nums">{m.month}</td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">
                          {m.total}
                        </td>
                        <td className="py-3 px-6 text-right font-mono text-xs font-semibold text-[#A7E8D2] tabular-nums">
                          {m.rate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
};
