import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Search, Trash2, UserPlus } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { Modal } from '../components/Modal';
import { apiRequest } from '../lib/api';
import type { AppRoute, Student, StudentStatus, User } from '../lib/types';

interface StudentsPageProps {
  user: User;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

const DEFAULT_DEPARTMENTS = [
  'Computer Science',
  'Software Engineering',
  'Data Science',
  'Cybersecurity',
  'Electrical Engineering',
];

export const StudentsPage: React.FC<StudentsPageProps> = ({ user, onNavigate, onLogout }) => {
  const isAdmin = user.role === 'admin';

  const [students, setStudents] = useState<Student[]>([]);
  const [departments, setDepartments] = useState<string[]>(DEFAULT_DEPARTMENTS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [semesterFilter, setSemesterFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Edit modal
  const [editing, setEditing] = useState<Student | null>(null);
  const [formState, setFormState] = useState({
    full_name: '',
    roll_number: '',
    email: '',
    department: 'Computer Science',
    semester: 1,
    phone: '',
    enrollment_date: new Date().toISOString().slice(0, 10),
    status: 'Active' as StudentStatus,
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (departmentFilter !== 'All') params.set('department', departmentFilter);
      if (semesterFilter !== 'All') params.set('semester', semesterFilter);
      if (statusFilter !== 'All') params.set('status', statusFilter);

      const res = await apiRequest<{ students: Student[]; departments: string[] }>(
        `/api/students?${params.toString()}`
      );
      setStudents(res.students);
      if (res.departments.length > 0) {
        const merged = Array.from(new Set([...DEFAULT_DEPARTMENTS, ...res.departments])).sort();
        setDepartments(merged);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load students.');
    } finally {
      setLoading(false);
    }
  }, [search, departmentFilter, semesterFilter, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadStudents();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadStudents]);

  const openEdit = (student: Student) => {
    setEditing(student);
    setFormError('');
    setFormState({
      full_name: student.full_name,
      roll_number: student.roll_number,
      email: student.email,
      department: student.department,
      semester: student.semester,
      phone: student.phone,
      enrollment_date: student.enrollment_date,
      status: student.status,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFormError('');
    try {
      await apiRequest(`/api/students/${editing.id}`, {
        method: 'PUT',
        body: JSON.stringify(formState),
      });
      setEditing(null);
      setFeedback('Student details updated successfully.');
      await loadStudents();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to update student.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/students/${deleteTarget.id}`, { method: 'DELETE' });
      setFeedback(`Removed ${deleteTarget.full_name} from the directory.`);
      setDeleteTarget(null);
      await loadStudents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete student.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardLayout
      currentRoute="/students"
      onNavigate={onNavigate}
      user={user}
      onLogout={onLogout}
      title="Students"
      subtitle="Search, filter, update, and manage all registered student profiles."
      actions={
        isAdmin ? (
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
      {!isAdmin && (
        <div className="mb-5 rounded-xl border border-[#303640] bg-[#191D25] px-4 py-3 text-xs text-[#A5AAB4]">
          You are signed in with a read-only Member account. Sign in as an administrator to add, edit, or delete student records.
        </div>
      )}

      {feedback && (
        <div className="mb-5 rounded-xl border border-[#A7E8D2]/30 bg-[#A7E8D2]/10 px-4 py-3 text-sm text-[#A7E8D2] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="rounded-xl border border-[#303640] bg-[#191D25] p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-5 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A5AAB4]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, roll number, or email..."
            className="w-full rounded-lg border border-[#303640] bg-[#101216] pl-10 pr-4 py-2 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by department"
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="lg:col-span-3 rounded-lg border border-[#303640] bg-[#101216] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
        >
          <option value="All">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by semester"
          value={semesterFilter}
          onChange={(e) => setSemesterFilter(e.target.value)}
          className="lg:col-span-2 rounded-lg border border-[#303640] bg-[#101216] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
        >
          <option value="All">All Semesters</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
            <option key={sem} value={String(sem)}>
              Semester {sem}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="lg:col-span-2 rounded-lg border border-[#303640] bg-[#101216] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
        >
          <option value="All">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
          <option value="Graduated">Graduated</option>
        </select>
      </div>

      {/* Students Table */}
      <div className="rounded-xl border border-[#303640] bg-[#191D25] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#303640] text-left text-xs font-medium text-[#A5AAB4]">
                <th className="py-3.5 px-5">Student Name</th>
                <th className="py-3.5 px-4">Roll Number</th>
                <th className="py-3.5 px-4">Email</th>
                <th className="py-3.5 px-4">Department</th>
                <th className="py-3.5 px-4">Semester</th>
                <th className="py-3.5 px-4">Status</th>
                {isAdmin && <th className="py-3.5 px-5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#303640]/60">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="py-12 text-center text-sm text-[#A5AAB4]">
                    Loading student records...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="py-12 text-center">
                    <p className="text-sm text-[#A5AAB4]">No students matched your current filters.</p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onNavigate('/students/new')}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#A7E8D2] px-4 py-2 text-xs font-semibold text-[#101216] cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Register First Student
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                students.map((student) => (
                  <tr key={student.id} className="hover:bg-[#222833]/50 transition-colors">
                    <td className="py-3.5 px-5 font-medium text-[#F5F5F5] whitespace-nowrap">
                      {student.full_name}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#A5AAB4] tabular-nums whitespace-nowrap">
                      {student.roll_number}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#A5AAB4] whitespace-nowrap">{student.email}</td>
                    <td className="py-3.5 px-4 text-xs text-[#F5F5F5]/90 whitespace-nowrap">{student.department}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#A5AAB4] tabular-nums whitespace-nowrap">
                      Sem {student.semester}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          student.status === 'Active'
                            ? 'text-[#A7E8D2]'
                            : student.status === 'Graduated'
                            ? 'text-[#9BB5D9]'
                            : 'text-[#A5AAB4]'
                        }
                      >
                        {student.status}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(student)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#303640] text-[#A5AAB4] hover:text-[#A7E8D2] hover:border-[#A7E8D2]/50 transition-colors cursor-pointer"
                            aria-label={`Edit ${student.full_name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(student)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#303640] text-[#A5AAB4] hover:text-rose-300 hover:border-rose-400/50 transition-colors cursor-pointer"
                            aria-label={`Delete ${student.full_name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!loading && (
          <div className="border-t border-[#303640] px-5 py-3 text-xs text-[#A5AAB4] tabular-nums">
            Showing {students.length} student {students.length === 1 ? 'record' : 'records'}
          </div>
        )}
      </div>

      {/* Edit Student Modal */}
      <Modal
        open={Boolean(editing)}
        title="Edit Student Record"
        description="Update academic details and enrollment status."
        onClose={() => setEditing(null)}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={formState.full_name}
                onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Roll Number</label>
              <input
                type="text"
                required
                value={formState.roll_number}
                onChange={(e) => setFormState({ ...formState, roll_number: e.target.value })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2 text-sm font-mono text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Email</label>
              <input
                type="email"
                required
                value={formState.email}
                onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Phone Number</label>
              <input
                type="text"
                required
                value={formState.phone}
                onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Department</label>
              <select
                value={formState.department}
                onChange={(e) => setFormState({ ...formState, department: e.target.value })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Semester</label>
              <select
                value={formState.semester}
                onChange={(e) => setFormState({ ...formState, semester: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={sem}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Enrollment Date</label>
              <input
                type="date"
                required
                value={formState.enrollment_date}
                onChange={(e) => setFormState({ ...formState, enrollment_date: e.target.value })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2 text-sm font-mono text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A5AAB4] mb-1.5">Status</label>
              <select
                value={formState.status}
                onChange={(e) => setFormState({ ...formState, status: e.target.value as StudentStatus })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-3.5 py-2 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Graduated">Graduated</option>
              </select>
            </div>
          </div>

          {formError && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {formError}
            </p>
          )}

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-[#303640] bg-[#222833] px-4 py-2 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c3341] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#A7E8D2] px-4 py-2 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Delete Student Record"
        description="This action permanently removes the student profile and associated attendance logs."
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div>
            <p className="text-sm text-[#A5AAB4]">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-[#F5F5F5]">{deleteTarget.full_name}</span>{' '}
              (<span className="font-mono text-xs">{deleteTarget.roll_number}</span>)?
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#303640] bg-[#222833] px-4 py-2 text-sm font-medium text-[#F5F5F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-lg bg-rose-500 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-400 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete Student'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
};
