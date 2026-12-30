export type UserRole = 'admin' | 'student';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export type StudentStatus = 'Active' | 'Inactive' | 'Graduated';

export interface Student {
  id: number;
  user_id?: number | null;
  full_name: string;
  roll_number: string;
  email: string;
  department: string;
  semester: number;
  phone: string;
  enrollment_date: string;
  status: StudentStatus;
  created_at: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Late';

export interface Course {
  id: number;
  course_code: string;
  course_title: string;
  instructor: string;
  department: string;
  credits: number;
  semester: number;
  created_at: string;
  enrolled_count?: number;
  sessions_count?: number;
}

export interface CourseAttendanceRecord {
  id: number;
  course_id: number;
  student_id: number;
  attendance_date: string;
  status: AttendanceStatus;
  created_at: string;
  course_code: string;
  course_title: string;
  full_name: string;
  roll_number: string;
  department: string;
}

export interface CourseAttendanceReportRow {
  course_id: number;
  course_code: string;
  course_title: string;
  instructor: string;
  enrolled_count: number;
  total_records: number;
  present: number;
  late: number;
  absent: number;
  attended: number;
  percentage: number;
}

export interface StudentCourseAttendanceSummary {
  course_id: number;
  course_code: string;
  course_title: string;
  instructor: string;
  credits: number;
  total_classes: number;
  present: number;
  late: number;
  absent: number;
  attended: number;
  missed: number;
  percentage: number;
  history: Array<{
    id: number;
    attendance_date: string;
    status: AttendanceStatus;
    created_at: string;
  }>;
}

export interface AttendanceRecord {
  id: number;
  student_id: number;
  attendance_date: string;
  status: AttendanceStatus;
  created_at: string;
  full_name: string;
  roll_number: string;
  department: string;
  semester: number;
}

export interface AcademicCourse {
  id: number;
  student_id: number;
  course_code: string;
  course_title: string;
  instructor: string;
  credits: number;
  score: number;
  grade: string;
  semester: number;
}

export interface StudentNotification {
  id: number;
  title: string;
  message: string;
  category: string;
  is_read: number;
  created_at: string;
}

export interface StudentPortalData {
  profile: Student;
  academic: {
    gpa: number;
    totalCredits: number;
    averageScore: number;
    completedCourses: number;
    courses: AcademicCourse[];
  };
  courseAttendance: StudentCourseAttendanceSummary[];
  notifications: StudentNotification[];
  recentActivity: Array<{
    id: string;
    type: 'attendance' | 'grade' | 'notification';
    title: string;
    detail: string;
    date: string;
  }>;
}

export interface PublicStats {
  totalStudents: number;
  attendanceRecords: number;
  departments: number;
  modules: number;
}

export interface DashboardSummary {
  stats: {
    totalStudents: number;
    activeStudents: number;
    presentToday: number;
    absentToday: number;
    overallAttendanceRate: number;
  };
  attendanceTrend: Array<{ date: string; present: number; absent: number }>;
  departmentDistribution: Array<{ department: string; count: number }>;
  enrollmentTrend: Array<{ month: string; count: number }>;
  recentStudents: Array<{
    id: number;
    full_name: string;
    roll_number: string;
    department: string;
    semester: number;
    enrollment_date: string;
    status: StudentStatus;
  }>;
  recentAttendance: Array<{
    id: number;
    attendance_date: string;
    status: AttendanceStatus;
    full_name: string;
    roll_number: string;
    department: string;
  }>;
  today: string;
}

export interface ReportSummary {
  overview: {
    totalStudents: number;
    activeStudents: number;
    totalAttendanceRecords: number;
    totalPresent: number;
    totalAbsent: number;
    overallAttendanceRate: number;
    averageScore: number;
  };
  departmentBreakdown: Array<{
    department: string;
    studentCount: number;
    attendanceRecords: number;
    presentCount: number;
    attendanceRate: number;
  }>;
  dailySummary: Array<{
    date: string;
    total: number;
    present: number;
    absent: number;
    rate: number;
  }>;
  monthlyOverview: Array<{
    month: string;
    total: number;
    present: number;
    absent: number;
    rate: number;
  }>;
  courseReports?: CourseAttendanceReportRow[];
}

export type AppRoute =
  | '/'
  | '/login'
  | '/register'
  | '/dashboard'
  | '/students'
  | '/students/new'
  | '/attendance'
  | '/reports'
  | '/settings'
  | '/student';
