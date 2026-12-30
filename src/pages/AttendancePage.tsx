import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  BookOpen,
  CalendarCheck,
  Check,
  Download,
  Pencil,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { Modal } from '../components/Modal';
import { apiRequest, downloadReportCsv } from '../lib/api';
import { CHART_COLORS, CHART_FONT_FAMILY } from '../lib/charts';
import type {
  AppRoute,
  AttendanceStatus,
  Course,
  CourseAttendanceRecord,
  CourseAttendanceReportRow,
  Student,
  StudentCourseAttendanceSummary,
  User,
} from '../lib/types';

type AttendanceTab = 'records' | 'courses' | 'reports';

interface AttendancePageProps {
  user: User;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

interface EnrollmentStudent {
  id: number;
  full_name: string;
  roll_number: string;
  email?: string;
  department: string;
  semester: number;
  status: string;
}

interface CourseFormState {
  course_code: string;
  course_title: string;
  instructor: string;
  department: string;
  credits: number;
  semester: number;
}

const EMPTY_COURSE_FORM: CourseFormState = {
  course_code: '',
  course_title: '',
  instructor: '',
  department: 'Computer Science',
  credits: 3,
  semester: 6,
};

const DEPARTMENTS = [
  'Computer Science',
  'Software Engineering',
  'Data Science',
  'Information Technology',
  'Cybersecurity',
];

const STATUS_OPTIONS: AttendanceStatus[] = ['Present', 'Late', 'Absent'];

function statusTextClass(status: AttendanceStatus): string {
  if (status === 'Present') return 'text-[#A7E8D2]';
  if (status === 'Late') return 'text-amber-300';
  return 'text-rose-300';
}

function statusButtonClass(active: boolean, status: AttendanceStatus): string {
  if (!active) {
    return 'border-[#303640] bg-[#101216] text-[#A5AAB4] hover:text-[#F5F5F5]';
  }
  if (status === 'Present') return 'border-[#A7E8D2] bg-[#A7E8D2]/15 text-[#A7E8D2]';
  if (status === 'Late') return 'border-amber-300/70 bg-amber-300/15 text-amber-300';
  return 'border-rose-400/70 bg-rose-400/15 text-rose-300';
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export const AttendancePage: React.FC<AttendancePageProps> = ({
  user,
  onNavigate,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<AttendanceTab>('records');
  const [courses, setCourses] = useState<Course[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loadingBase, setLoadingBase] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Tab 1: Record & Logs
  const [recordCourseId, setRecordCourseId] = useState<string>('');
  const [recordDate, setRecordDate] = useState<string>(todayISO());
  const [singleStudentId, setSingleStudentId] = useState<string>('');
  const [singleStatus, setSingleStatus] = useState<AttendanceStatus>('Present');
  const [savingSingle, setSavingSingle] = useState(false);

  const [rosterStudents, setRosterStudents] = useState<EnrollmentStudent[]>([]);
  const [rosterStatuses, setRosterStatuses] = useState<Record<number, AttendanceStatus>>({});
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [savingRoster, setSavingRoster] = useState(false);

  const [filterCourseId, setFilterCourseId] = useState<string>('');
  const [filterStudentId, setFilterStudentId] = useState<string>('');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [records, setRecords] = useState<CourseAttendanceRecord[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    present: 0,
    late: 0,
    absent: 0,
    attended: 0,
    percentage: 0,
  });
  const [loadingRecords, setLoadingRecords] = useState(false);

  // Tab 2: Courses & Enrollment
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [courseForm, setCourseForm] = useState<CourseFormState>(EMPTY_COURSE_FORM);
  const [savingCourse, setSavingCourse] = useState(false);

  const [manageCourseId, setManageCourseId] = useState<number | null>(null);
  const [enrolledList, setEnrolledList] = useState<EnrollmentStudent[]>([]);
  const [availableList, setAvailableList] = useState<EnrollmentStudent[]>([]);
  const [loadingEnrollments, setLoadingEnrollments] = useState(false);
  const [assignStudentId, setAssignStudentId] = useState<string>('');

  // Tab 3: Reports
  const [courseReports, setCourseReports] = useState<CourseAttendanceReportRow[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [reportStudentId, setReportStudentId] = useState<string>('');
  const [studentCoursesReport, setStudentCoursesReport] = useState<{
    student: { id: number; full_name: string; roll_number: string; department: string; semester: number };
    courses: StudentCourseAttendanceSummary[];
  } | null>(null);
  const [loadingStudentReport, setLoadingStudentReport] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  const flashFeedback = (msg: string) => {
    setFeedback(msg);
    setError('');
  };

  const loadBaseData = useCallback(async () => {
    setLoadingBase(true);
    setError('');
    try {
      const [coursesRes, studentsRes] = await Promise.all([
        apiRequest<{ courses: Course[] }>('/api/courses'),
        apiRequest<{ students: Student[] }>('/api/students'),
      ]);
      setCourses(coursesRes.courses);
      setStudents(studentsRes.students);
      if (coursesRes.courses.length > 0) {
        setRecordCourseId((prev) => prev || String(coursesRes.courses[0].id));
        setManageCourseId((prev) => prev ?? coursesRes.courses[0].id);
      }
      if (studentsRes.students.length > 0) {
        setSingleStudentId((prev) => prev || String(studentsRes.students[0].id));
        setReportStudentId((prev) => prev || String(studentsRes.students[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load courses and students.');
    } finally {
      setLoadingBase(false);
    }
  }, []);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  const loadRecords = useCallback(async () => {
    setLoadingRecords(true);
    try {
      const params = new URLSearchParams();
      if (filterCourseId) params.set('course_id', filterCourseId);
      if (filterStudentId) params.set('student_id', filterStudentId);
      if (filterDate) params.set('date', filterDate);
      if (filterStatus) params.set('status', filterStatus);
      const qs = params.toString();
      const res = await apiRequest<{
        records: CourseAttendanceRecord[];
        summary: { total: number; present: number; late: number; absent: number; attended: number; percentage: number };
      }>(`/api/attendance/courses${qs ? `?${qs}` : ''}`);
      setRecords(res.records);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load course attendance logs.');
    } finally {
      setLoadingRecords(false);
    }
  }, [filterCourseId, filterStudentId, filterDate, filterStatus]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  // Load enrolled roster + existing status for selected course/date
  const loadRoster = useCallback(async () => {
    if (!recordCourseId || !recordDate) {
      setRosterStudents([]);
      setRosterStatuses({});
      return;
    }
    setLoadingRoster(true);
    try {
      const [enrollRes, existingRes] = await Promise.all([
        apiRequest<{ enrolled: EnrollmentStudent[] }>(`/api/courses/${recordCourseId}/enrollments`),
        apiRequest<{ records: CourseAttendanceRecord[] }>(
          `/api/attendance/courses?course_id=${encodeURIComponent(recordCourseId)}&date=${encodeURIComponent(recordDate)}`
        ),
      ]);
      setRosterStudents(enrollRes.enrolled);
      const existingMap = new Map<number, AttendanceStatus>();
      existingRes.records.forEach((r) => existingMap.set(r.student_id, r.status));
      const initialStatuses: Record<number, AttendanceStatus> = {};
      enrollRes.enrolled.forEach((s) => {
        initialStatuses[s.id] = existingMap.get(s.id) ?? 'Present';
      });
      setRosterStatuses(initialStatuses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load enrolled roster.');
    } finally {
      setLoadingRoster(false);
    }
  }, [recordCourseId, recordDate]);

  useEffect(() => {
    if (activeTab === 'records') {
      loadRoster();
    }
  }, [activeTab, loadRoster]);

  // Load enrollment manager for Tab 2
  const loadEnrollments = useCallback(async (courseId: number | null) => {
    if (!courseId) {
      setEnrolledList([]);
      setAvailableList([]);
      return;
    }
    setLoadingEnrollments(true);
    try {
      const res = await apiRequest<{ enrolled: EnrollmentStudent[]; available: EnrollmentStudent[] }>(
        `/api/courses/${courseId}/enrollments`
      );
      setEnrolledList(res.enrolled);
      setAvailableList(res.available);
      setAssignStudentId(res.available.length > 0 ? String(res.available[0].id) : '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load course enrollments.');
    } finally {
      setLoadingEnrollments(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'courses' && manageCourseId) {
      loadEnrollments(manageCourseId);
    }
  }, [activeTab, manageCourseId, loadEnrollments]);

  // Load Course Reports for Tab 3
  const loadCourseReports = useCallback(async () => {
    setLoadingReports(true);
    try {
      const res = await apiRequest<{ courseReports: CourseAttendanceReportRow[] }>(
        '/api/attendance/courses/reports'
      );
      setCourseReports(res.courseReports);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load course reports.');
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'reports') {
      loadCourseReports();
    }
  }, [activeTab, loadCourseReports]);

  useEffect(() => {
    if (activeTab !== 'reports' || !reportStudentId) return;
    setLoadingStudentReport(true);
    apiRequest<{
      student: { id: number; full_name: string; roll_number: string; department: string; semester: number };
      courses: StudentCourseAttendanceSummary[];
    }>(`/api/attendance/students/${reportStudentId}/courses`)
      .then((res) => setStudentCoursesReport(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load student report.'))
      .finally(() => setLoadingStudentReport(false));
  }, [activeTab, reportStudentId]);

  const handleRecordSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordCourseId || !singleStudentId) {
      setError('Select a course and student first.');
      return;
    }
    setSavingSingle(true);
    setError('');
    setFeedback('');
    try {
      await apiRequest('/api/attendance/courses', {
        method: 'POST',
        body: JSON.stringify({
          course_id: Number(recordCourseId),
          student_id: Number(singleStudentId),
          attendance_date: recordDate,
          status: singleStatus,
        }),
      });
      flashFeedback(`Recorded ${singleStatus} attendance for ${recordDate}.`);
      await Promise.all([loadRecords(), loadRoster(), loadBaseData()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save attendance entry.');
    } finally {
      setSavingSingle(false);
    }
  };

  const handleSaveRoster = async () => {
    if (!recordCourseId || rosterStudents.length === 0) return;
    setSavingRoster(true);
    setError('');
    setFeedback('');
    try {
      const entries = rosterStudents.map((s) => ({
        student_id: s.id,
        status: rosterStatuses[s.id] ?? 'Present',
      }));
      const res = await apiRequest<{ message: string }>('/api/attendance/courses/bulk', {
        method: 'POST',
        body: JSON.stringify({
          course_id: Number(recordCourseId),
          attendance_date: recordDate,
          entries,
        }),
      });
      flashFeedback(res.message);
      await Promise.all([loadRecords(), loadBaseData()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save roster attendance.');
    } finally {
      setSavingRoster(false);
    }
  };

  const handleUpdateRecordStatus = async (id: number, status: AttendanceStatus) => {
    setError('');
    try {
      await apiRequest(`/api/attendance/courses/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      flashFeedback('Attendance status updated.');
      await Promise.all([loadRecords(), loadRoster()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update record.');
    }
  };

  const handleDeleteRecord = async (id: number) => {
    setError('');
    try {
      await apiRequest(`/api/attendance/courses/${id}`, { method: 'DELETE' });
      flashFeedback('Attendance entry deleted.');
      await Promise.all([loadRecords(), loadRoster(), loadBaseData()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
    }
  };

  const openAddCourse = () => {
    setEditingCourse(null);
    setCourseForm(EMPTY_COURSE_FORM);
    setCourseModalOpen(true);
  };

  const openEditCourse = (course: Course) => {
    setEditingCourse(course);
    setCourseForm({
      course_code: course.course_code,
      course_title: course.course_title,
      instructor: course.instructor,
      department: course.department,
      credits: course.credits,
      semester: course.semester,
    });
    setCourseModalOpen(true);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCourse(true);
    setError('');
    try {
      if (editingCourse) {
        await apiRequest(`/api/courses/${editingCourse.id}`, {
          method: 'PUT',
          body: JSON.stringify(courseForm),
        });
        flashFeedback(`Updated course ${courseForm.course_code.toUpperCase()}.`);
      } else {
        const res = await apiRequest<{ course: Course }>('/api/courses', {
          method: 'POST',
          body: JSON.stringify(courseForm),
        });
        flashFeedback(`Added course ${res.course.course_code}.`);
        setManageCourseId(res.course.id);
      }
      setCourseModalOpen(false);
      await loadBaseData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save course.');
    } finally {
      setSavingCourse(false);
    }
  };

  const handleDeleteCourse = async (course: Course) => {
    setError('');
    try {
      await apiRequest(`/api/courses/${course.id}`, { method: 'DELETE' });
      flashFeedback(`Removed course ${course.course_code}.`);
      const next = courses.filter((c) => c.id !== course.id);
      if (manageCourseId === course.id) {
        setManageCourseId(next.length > 0 ? next[0].id : null);
      }
      if (recordCourseId === String(course.id)) {
        setRecordCourseId(next.length > 0 ? String(next[0].id) : '');
      }
      await Promise.all([loadBaseData(), loadRecords()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete course.');
    }
  };

  const handleAssignStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manageCourseId || !assignStudentId) return;
    setError('');
    try {
      await apiRequest(`/api/courses/${manageCourseId}/enrollments`, {
        method: 'POST',
        body: JSON.stringify({ student_id: Number(assignStudentId) }),
      });
      flashFeedback('Student assigned to course.');
      await Promise.all([loadEnrollments(manageCourseId), loadBaseData()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign student.');
    }
  };

  const handleUnassignStudent = async (studentId: number) => {
    if (!manageCourseId) return;
    setError('');
    try {
      await apiRequest(`/api/courses/${manageCourseId}/enrollments/${studentId}`, {
        method: 'DELETE',
      });
      flashFeedback('Student removed from course.');
      await Promise.all([loadEnrollments(manageCourseId), loadBaseData()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove student.');
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setError('');
    try {
      await downloadReportCsv('attendance');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export attendance CSV.');
    } finally {
      setExportingCsv(false);
    }
  };

  const selectedManageCourse = useMemo(
    () => courses.find((c) => c.id === manageCourseId) ?? null,
    [courses, manageCourseId]
  );

  const selectedRecordCourse = useMemo(
    () => courses.find((c) => String(c.id) === recordCourseId) ?? null,
    [courses, recordCourseId]
  );

  const courseChartData = useMemo(
    () => ({
      labels: courseReports.map((c) => c.course_code),
      datasets: [
        {
          label: 'Attendance %',
          data: courseReports.map((c) => c.percentage),
          backgroundColor: CHART_COLORS.mint,
          borderRadius: 6,
          maxBarThickness: 42,
        },
      ],
    }),
    [courseReports]
  );

  return (
    <DashboardLayout
      currentRoute="/attendance"
      onNavigate={onNavigate}
      user={user}
      onLogout={onLogout}
      title="Course-Wise Attendance"
      subtitle="Manage courses, student enrollments, independent per-course attendance logs, and analytics."
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exportingCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-[#303640] bg-[#191D25] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#A7E8D2]/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#A7E8D2]" />
            {exportingCsv ? 'Exporting...' : 'Export CSV'}
          </button>
          <button
            type="button"
            onClick={openAddCourse}
            className="inline-flex items-center gap-2 rounded-lg bg-[#A7E8D2] px-3.5 py-2 text-xs font-semibold text-[#101216] hover:bg-[#b8f0dc] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Course
          </button>
        </div>
      }
    >
      {/* Segmented Navigation Tabs */}
      <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-[#303640] pb-4">
        {(
          [
            { id: 'records', label: 'Record & Logs', icon: CalendarCheck },
            { id: 'courses', label: 'Courses & Enrollment', icon: BookOpen },
            { id: 'reports', label: 'Course Reports', icon: Users },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveTab(t.id);
                setError('');
                setFeedback('');
              }}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#A7E8D2]/60 bg-[#222833] text-[#A7E8D2]'
                  : 'border-[#303640] bg-[#191D25] text-[#A5AAB4] hover:text-[#F5F5F5]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="mb-5 rounded-xl border border-[#A7E8D2]/30 bg-[#A7E8D2]/10 px-4 py-3 text-sm text-[#A7E8D2]">
          {feedback}
        </div>
      )}

      {loadingBase ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl border border-[#303640] bg-[#191D25] animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* TAB 1: RECORD & LOGS */}
          {activeTab === 'records' && (
            <div className="space-y-6">
              {/* Roster Bulk Marking & Single Entry */}
              <div className="grid lg:grid-cols-12 gap-6 items-start">
                {/* Roster Bulk Panel */}
                <section className="lg:col-span-8 rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#303640] flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                        Mark Course Session Roster
                      </h2>
                      <p className="text-xs text-[#A5AAB4] mt-0.5">
                        Record Present, Late, or Absent separately for each enrolled student on a date.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <select
                        value={recordCourseId}
                        onChange={(e) => setRecordCourseId(e.target.value)}
                        aria-label="Select course for attendance"
                        className="rounded-lg border border-[#303640] bg-[#101216] px-3 py-2 text-xs text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                      >
                        {courses.length === 0 ? (
                          <option value="">No courses</option>
                        ) : (
                          courses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.course_code} — {c.course_title}
                            </option>
                          ))
                        )}
                      </select>
                      <input
                        type="date"
                        value={recordDate}
                        onChange={(e) => setRecordDate(e.target.value)}
                        aria-label="Attendance session date"
                        className="rounded-lg border border-[#303640] bg-[#101216] px-3 py-2 text-xs font-mono text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                      />
                    </div>
                  </div>

                  {loadingRoster ? (
                    <div className="p-8 text-center text-sm text-[#A5AAB4]">Loading enrolled students...</div>
                  ) : rosterStudents.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#A5AAB4]">
                      No students enrolled in {selectedRecordCourse ? selectedRecordCourse.course_title : 'this course'} yet.{' '}
                      <button
                        type="button"
                        onClick={() => setActiveTab('courses')}
                        className="text-[#A7E8D2] hover:underline cursor-pointer"
                      >
                        Assign students
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="px-6 py-3 border-b border-[#303640]/70 flex flex-wrap items-center justify-between gap-3 bg-[#101216]/40">
                        <span className="text-xs text-[#A5AAB4] tabular-nums">
                          {rosterStudents.length} enrolled · {recordDate}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const next: Record<number, AttendanceStatus> = {};
                              rosterStudents.forEach((s) => {
                                next[s.id] = 'Present';
                              });
                              setRosterStatuses(next);
                            }}
                            className="rounded-lg border border-[#303640] bg-[#191D25] px-3 py-1.5 text-xs font-medium text-[#A5AAB4] hover:text-[#A7E8D2] cursor-pointer whitespace-nowrap"
                          >
                            All Present
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveRoster}
                            disabled={savingRoster}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#A7E8D2] px-3.5 py-1.5 text-xs font-semibold text-[#101216] hover:bg-[#b8f0dc] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {savingRoster ? 'Saving...' : 'Save Roster'}
                          </button>
                        </div>
                      </div>
                      <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                        <table className="w-full text-sm">
                          <thead className="sticky top-0 bg-[#191D25] z-10">
                            <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                              <th className="py-3 px-6">Student</th>
                              <th className="py-3 px-4">Roll No.</th>
                              <th className="py-3 px-6 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#303640]/60">
                            {rosterStudents.map((s) => {
                              const current = rosterStatuses[s.id] ?? 'Present';
                              return (
                                <tr key={s.id} className="hover:bg-[#222833]/40 transition-colors">
                                  <td className="py-3 px-6 font-medium text-[#F5F5F5] whitespace-nowrap">
                                    {s.full_name}
                                  </td>
                                  <td className="py-3 px-4 font-mono text-xs text-[#A5AAB4] whitespace-nowrap tabular-nums">
                                    {s.roll_number}
                                  </td>
                                  <td className="py-3 px-6">
                                    <div className="flex items-center justify-end gap-1.5">
                                      {STATUS_OPTIONS.map((st) => (
                                        <button
                                          key={st}
                                          type="button"
                                          onClick={() =>
                                            setRosterStatuses((prev) => ({ ...prev, [s.id]: st }))
                                          }
                                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${statusButtonClass(
                                            current === st,
                                            st
                                          )}`}
                                        >
                                          {st}
                                        </button>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>

                {/* Single Entry Form */}
                <form
                  onSubmit={handleRecordSingle}
                  className="lg:col-span-4 rounded-xl border border-[#303640] bg-[#191D25] p-6 space-y-4"
                >
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                      Quick Single Entry
                    </h2>
                    <p className="text-xs text-[#A5AAB4] mt-0.5">
                      Log one student&apos;s attendance for the selected course and date.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Student</label>
                    <select
                      value={singleStudentId}
                      onChange={(e) => setSingleStudentId(e.target.value)}
                      className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                    >
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name} ({s.roll_number})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Status</label>
                    <div className="grid grid-cols-3 gap-2">
                      {STATUS_OPTIONS.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setSingleStatus(st)}
                          className={`rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${statusButtonClass(
                            singleStatus === st,
                            st
                          )}`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-[#A5AAB4] tabular-nums">
                    Course: <span className="text-[#F5F5F5] font-medium">{selectedRecordCourse?.course_code || '—'}</span>
                    {' · '}
                    Date: <span className="font-mono text-[#F5F5F5]">{recordDate}</span>
                  </p>
                  <button
                    type="submit"
                    disabled={savingSingle || !recordCourseId || !singleStudentId}
                    className="w-full rounded-lg bg-[#A7E8D2] px-4 py-2.5 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {savingSingle ? 'Saving...' : 'Record Attendance'}
                  </button>
                </form>
              </div>

              {/* Filter Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                <div className="rounded-xl border border-[#303640] bg-[#191D25] p-4">
                  <p className="text-xs text-[#A5AAB4]">Filtered Logs</p>
                  <p className="mt-1.5 font-display text-2xl font-bold text-[#F5F5F5] tabular-nums">
                    {summary.total}
                  </p>
                </div>
                <div className="rounded-xl border border-[#303640] bg-[#191D25] p-4">
                  <p className="text-xs text-[#A5AAB4]">Present</p>
                  <p className="mt-1.5 font-display text-2xl font-bold text-[#A7E8D2] tabular-nums">
                    {summary.present}
                  </p>
                </div>
                <div className="rounded-xl border border-[#303640] bg-[#191D25] p-4">
                  <p className="text-xs text-[#A5AAB4]">Late</p>
                  <p className="mt-1.5 font-display text-2xl font-bold text-amber-300 tabular-nums">
                    {summary.late}
                  </p>
                </div>
                <div className="rounded-xl border border-[#303640] bg-[#191D25] p-4">
                  <p className="text-xs text-[#A5AAB4]">Absent</p>
                  <p className="mt-1.5 font-display text-2xl font-bold text-rose-300 tabular-nums">
                    {summary.absent}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-xl border border-[#303640] bg-[#191D25] p-4">
                  <p className="text-xs text-[#A5AAB4]">Rate</p>
                  <p className="mt-1.5 font-display text-2xl font-bold text-[#A7E8D2] tabular-nums">
                    {summary.percentage}%
                  </p>
                </div>
              </div>

              {/* Filterable & Editable Attendance Logs Table */}
              <section className="rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#303640] flex flex-wrap items-center justify-between gap-4">
                  <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                    Course-Wise Attendance Logs
                  </h2>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={filterCourseId}
                      onChange={(e) => setFilterCourseId(e.target.value)}
                      aria-label="Filter by course"
                      className="rounded-lg border border-[#303640] bg-[#101216] px-3 py-1.5 text-xs text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                    >
                      <option value="">All Courses</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.course_code} — {c.course_title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={filterStudentId}
                      onChange={(e) => setFilterStudentId(e.target.value)}
                      aria-label="Filter by student"
                      className="rounded-lg border border-[#303640] bg-[#101216] px-3 py-1.5 text-xs text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                    >
                      <option value="">All Students</option>
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={filterDate}
                      onChange={(e) => setFilterDate(e.target.value)}
                      aria-label="Filter by date"
                      className="rounded-lg border border-[#303640] bg-[#101216] px-3 py-1.5 text-xs font-mono text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                    />
                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                      aria-label="Filter by status"
                      className="rounded-lg border border-[#303640] bg-[#101216] px-3 py-1.5 text-xs text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                    >
                      <option value="">All Statuses</option>
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {(filterCourseId || filterStudentId || filterDate || filterStatus) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilterCourseId('');
                          setFilterStudentId('');
                          setFilterDate('');
                          setFilterStatus('');
                        }}
                        className="text-xs font-medium text-[#A7E8D2] hover:underline cursor-pointer px-1"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                        <th className="py-3.5 px-6">Date</th>
                        <th className="py-3.5 px-4">Course</th>
                        <th className="py-3.5 px-4">Student</th>
                        <th className="py-3.5 px-4">Roll No.</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-6 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303640]/60">
                      {loadingRecords ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-sm text-[#A5AAB4]">
                            Loading attendance records...
                          </td>
                        </tr>
                      ) : records.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-sm text-[#A5AAB4]">
                            No attendance records match the current filters.
                          </td>
                        </tr>
                      ) : (
                        records.map((rec) => (
                          <tr key={rec.id} className="hover:bg-[#222833]/50 transition-colors">
                            <td className="py-3 px-6 font-mono text-xs text-[#F5F5F5] whitespace-nowrap tabular-nums">
                              {rec.attendance_date}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className="font-mono text-xs text-[#A7E8D2] mr-2">
                                {rec.course_code}
                              </span>
                              <span className="text-xs text-[#A5AAB4]">{rec.course_title}</span>
                            </td>
                            <td className="py-3 px-4 font-medium text-[#F5F5F5] whitespace-nowrap">
                              {rec.full_name}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-[#A5AAB4] whitespace-nowrap tabular-nums">
                              {rec.roll_number}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <select
                                value={rec.status}
                                onChange={(e) =>
                                  handleUpdateRecordStatus(
                                    rec.id,
                                    e.target.value as AttendanceStatus
                                  )
                                }
                                aria-label={`Status for ${rec.full_name} on ${rec.attendance_date}`}
                                className={`rounded-md border border-[#303640] bg-[#101216] px-2.5 py-1 text-xs font-semibold focus:border-[#A7E8D2] focus:outline-none ${statusTextClass(
                                  rec.status
                                )}`}
                              >
                                {STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st} className="text-[#F5F5F5]">
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-6 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteRecord(rec.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#303640] text-[#A5AAB4] hover:text-rose-300 hover:border-rose-400/40 transition-colors cursor-pointer"
                                aria-label="Delete attendance record"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: COURSES & ENROLLMENT */}
          {activeTab === 'courses' && (
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-7 rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#303640] flex items-center justify-between gap-4">
                  <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                    Academic Courses ({courses.length})
                  </h2>
                  <button
                    type="button"
                    onClick={openAddCourse}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A7E8D2] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Course
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                        <th className="py-3 px-6">Course</th>
                        <th className="py-3 px-4">Instructor</th>
                        <th className="py-3 px-4 text-right">Enrolled</th>
                        <th className="py-3 px-4 text-right">Sessions</th>
                        <th className="py-3 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303640]/60">
                      {courses.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-sm text-[#A5AAB4]">
                            No courses created yet.
                          </td>
                        </tr>
                      ) : (
                        courses.map((c) => {
                          const selected = manageCourseId === c.id;
                          return (
                            <tr
                              key={c.id}
                              onClick={() => setManageCourseId(c.id)}
                              className={`cursor-pointer transition-colors ${
                                selected ? 'bg-[#222833]/80' : 'hover:bg-[#222833]/40'
                              }`}
                            >
                              <td className="py-3.5 px-6">
                                <p className="font-medium text-[#F5F5F5]">{c.course_title}</p>
                                <p className="text-xs font-mono text-[#A7E8D2] mt-0.5">
                                  {c.course_code} · {c.credits} cr · Sem {c.semester}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 text-xs text-[#A5AAB4] whitespace-nowrap">
                                {c.instructor}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono text-xs text-[#F5F5F5] tabular-nums">
                                {c.enrolled_count ?? 0}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">
                                {c.sessions_count ?? 0}
                              </td>
                              <td
                                className="py-3.5 px-6 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditCourse(c)}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#303640] text-[#A5AAB4] hover:text-[#A7E8D2] cursor-pointer"
                                    aria-label={`Edit ${c.course_code}`}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCourse(c)}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#303640] text-[#A5AAB4] hover:text-rose-300 cursor-pointer"
                                    aria-label={`Delete ${c.course_code}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Enrollment Manager */}
              <section className="lg:col-span-5 rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#303640]">
                  <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                    {selectedManageCourse
                      ? `${selectedManageCourse.course_code} Roster`
                      : 'Course Enrollment'}
                  </h2>
                  <p className="text-xs text-[#A5AAB4] mt-0.5">
                    {selectedManageCourse
                      ? selectedManageCourse.course_title
                      : 'Select a course row to manage student assignments.'}
                  </p>
                </div>

                {selectedManageCourse && (
                  <div className="p-5 space-y-4">
                    <form onSubmit={handleAssignStudent} className="flex items-center gap-2">
                      <select
                        value={assignStudentId}
                        onChange={(e) => setAssignStudentId(e.target.value)}
                        disabled={availableList.length === 0}
                        aria-label="Select student to assign"
                        className="flex-1 min-w-0 rounded-lg border border-[#303640] bg-[#101216] px-3 py-2 text-xs text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                      >
                        {availableList.length === 0 ? (
                          <option value="">All students enrolled</option>
                        ) : (
                          availableList.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.full_name} ({s.roll_number})
                            </option>
                          ))
                        )}
                      </select>
                      <button
                        type="submit"
                        disabled={!assignStudentId || availableList.length === 0}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#A7E8D2] px-3.5 py-2 text-xs font-semibold text-[#101216] hover:bg-[#b8f0dc] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Assign
                      </button>
                    </form>

                    {loadingEnrollments ? (
                      <p className="text-xs text-[#A5AAB4] py-4 text-center">Loading roster...</p>
                    ) : enrolledList.length === 0 ? (
                      <p className="text-xs text-[#A5AAB4] py-4 text-center">
                        No students assigned to this course yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#303640]/60 max-h-[380px] overflow-y-auto">
                        {enrolledList.map((s) => (
                          <li
                            key={s.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[#F5F5F5] truncate">{s.full_name}</p>
                              <p className="text-xs font-mono text-[#A5AAB4] tabular-nums">
                                {s.roll_number} · {s.department}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleUnassignStudent(s.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#303640] px-2.5 py-1 text-xs text-[#A5AAB4] hover:text-rose-300 hover:border-rose-400/40 cursor-pointer shrink-0"
                            >
                              <UserMinus className="h-3 w-3" />
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 3: COURSE REPORTS */}
          {activeTab === 'reports' && (
            <div className="space-y-6">
              <div className="grid lg:grid-cols-12 gap-6">
                <section className="lg:col-span-7 rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#303640]">
                    <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                      Independent Course-Wise Attendance Report
                    </h2>
                    <p className="text-xs text-[#A5AAB4] mt-0.5">
                      Percentage = ((Present + Late) ÷ Total Classes) × 100 per course.
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                          <th className="py-3 px-6">Course</th>
                          <th className="py-3 px-3 text-right">Enrolled</th>
                          <th className="py-3 px-3 text-right">Records</th>
                          <th className="py-3 px-3 text-right">Attended</th>
                          <th className="py-3 px-3 text-right">Absent</th>
                          <th className="py-3 px-6 text-right">Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#303640]/60">
                        {loadingReports ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-sm text-[#A5AAB4]">
                              Loading reports...
                            </td>
                          </tr>
                        ) : (
                          courseReports.map((r) => (
                            <tr key={r.course_id} className="hover:bg-[#222833]/50 transition-colors">
                              <td className="py-3.5 px-6">
                                <p className="font-medium text-[#F5F5F5]">{r.course_title}</p>
                                <p className="text-xs font-mono text-[#A7E8D2]">{r.course_code}</p>
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">
                                {r.enrolled_count}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">
                                {r.total_records}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-xs text-[#F5F5F5] tabular-nums">
                                {r.attended}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-xs text-rose-300 tabular-nums">
                                {r.absent}
                              </td>
                              <td className="py-3.5 px-6 text-right font-mono text-xs font-semibold text-[#A7E8D2] tabular-nums">
                                {r.percentage}%
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="lg:col-span-5 rounded-xl border border-[#303640] bg-[#191D25] p-6">
                  <h2 className="font-display text-base font-semibold text-[#F5F5F5] mb-1">
                    Attendance Rate by Course
                  </h2>
                  <p className="text-xs text-[#A5AAB4] mb-5">
                    Each subject tracked independently
                  </p>
                  <div className="h-[270px]">
                    {courseReports.length > 0 ? (
                      <Bar
                        data={courseChartData}
                        options={{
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
                              ticks: {
                                color: CHART_COLORS.tick,
                                font: { family: CHART_FONT_FAMILY, size: 11 },
                              },
                            },
                            y: {
                              min: 0,
                              max: 100,
                              grid: { color: CHART_COLORS.grid },
                              ticks: {
                                color: CHART_COLORS.tick,
                                font: { family: CHART_FONT_FAMILY, size: 11 },
                              },
                            },
                          },
                        }}
                      />
                    ) : (
                      <p className="text-sm text-[#A5AAB4]">No course data available.</p>
                    )}
                  </div>
                </section>
              </div>

              {/* Individual Student Across All Courses */}
              <section className="rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#303640] flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                      Individual Student Attendance Across Courses
                    </h2>
                    <p className="text-xs text-[#A5AAB4] mt-0.5">
                      Inspect any student&apos;s independent attendance breakdown per enrolled subject.
                    </p>
                  </div>
                  <select
                    value={reportStudentId}
                    onChange={(e) => setReportStudentId(e.target.value)}
                    aria-label="Select student for course attendance breakdown"
                    className="rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2 text-xs text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.roll_number})
                      </option>
                    ))}
                  </select>
                </div>

                {loadingStudentReport ? (
                  <div className="p-8 text-center text-sm text-[#A5AAB4]">
                    Loading student breakdown...
                  </div>
                ) : studentCoursesReport && studentCoursesReport.courses.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                          <th className="py-3 px-6">Course</th>
                          <th className="py-3 px-4 text-right">Total Classes</th>
                          <th className="py-3 px-4 text-right">Attended</th>
                          <th className="py-3 px-4 text-right">Late</th>
                          <th className="py-3 px-4 text-right">Missed</th>
                          <th className="py-3 px-6 text-right w-52">Attendance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#303640]/60">
                        {studentCoursesReport.courses.map((c) => (
                          <tr key={c.course_id} className="hover:bg-[#222833]/50 transition-colors">
                            <td className="py-3.5 px-6">
                              <p className="font-medium text-[#F5F5F5]">{c.course_title}</p>
                              <p className="text-xs font-mono text-[#A7E8D2]">{c.course_code}</p>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs text-[#A5AAB4] tabular-nums">
                              {c.total_classes}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs text-[#F5F5F5] tabular-nums">
                              {c.attended}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs text-amber-300 tabular-nums">
                              {c.late}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs text-rose-300 tabular-nums">
                              {c.missed}
                            </td>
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
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-8 text-center text-sm text-[#A5AAB4]">
                    This student is not currently enrolled in any courses.
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}

      {/* Add / Edit Course Modal */}
      <Modal
        open={courseModalOpen}
        title={editingCourse ? `Edit Course ${editingCourse.course_code}` : 'Add New Course'}
        description="Courses track independent enrollment rosters and attendance percentages."
        onClose={() => setCourseModalOpen(false)}
      >
        <form onSubmit={handleSaveCourse} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Course Code</label>
              <input
                type="text"
                required
                value={courseForm.course_code}
                onChange={(e) => setCourseForm((p) => ({ ...p, course_code: e.target.value }))}
                placeholder="CS-340"
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2.5 text-sm font-mono text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Department</label>
              <select
                value={courseForm.department}
                onChange={(e) => setCourseForm((p) => ({ ...p, department: e.target.value }))}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Course Title</label>
            <input
              type="text"
              required
              value={courseForm.course_title}
              onChange={(e) => setCourseForm((p) => ({ ...p, course_title: e.target.value }))}
              placeholder="Cloud Architecture"
              className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Instructor</label>
            <input
              type="text"
              required
              value={courseForm.instructor}
              onChange={(e) => setCourseForm((p) => ({ ...p, instructor: e.target.value }))}
              placeholder="Dr. Tariq Mahmood"
              className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Credits</label>
              <input
                type="number"
                min={1}
                max={6}
                required
                value={courseForm.credits}
                onChange={(e) => setCourseForm((p) => ({ ...p, credits: Number(e.target.value) }))}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2.5 text-sm font-mono text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Semester</label>
              <input
                type="number"
                min={1}
                max={12}
                required
                value={courseForm.semester}
                onChange={(e) => setCourseForm((p) => ({ ...p, semester: Number(e.target.value) }))}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2.5 text-sm font-mono text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCourseModalOpen(false)}
              className="rounded-lg border border-[#303640] bg-[#101216] px-4 py-2 text-sm font-medium text-[#A5AAB4] hover:text-[#F5F5F5] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCourse}
              className="rounded-lg bg-[#A7E8D2] px-5 py-2 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] disabled:opacity-60 cursor-pointer"
            >
              {savingCourse ? 'Saving...' : editingCourse ? 'Save Changes' : 'Create Course'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
};
