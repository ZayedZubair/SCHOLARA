import React, { useState } from 'react';
import { ArrowLeft, UserPlus } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../lib/api';
import type { AppRoute, StudentStatus, User } from '../lib/types';

interface AddStudentPageProps {
  user: User;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

const DEPARTMENTS = [
  'Computer Science',
  'Software Engineering',
  'Data Science',
  'Cybersecurity',
  'Electrical Engineering',
];

export const AddStudentPage: React.FC<AddStudentPageProps> = ({ user, onNavigate, onLogout }) => {
  const isAdmin = user.role === 'admin';
  const [form, setForm] = useState({
    full_name: '',
    roll_number: '',
    email: '',
    department: 'Computer Science',
    semester: 1,
    phone: '',
    enrollment_date: new Date().toISOString().slice(0, 10),
    status: 'Active' as StudentStatus,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await apiRequest('/api/students', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setSuccess(`Successfully registered ${form.full_name}.`);
      setForm({
        full_name: '',
        roll_number: '',
        email: '',
        department: 'Computer Science',
        semester: 1,
        phone: '',
        enrollment_date: new Date().toISOString().slice(0, 10),
        status: 'Active',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register student.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      currentRoute="/students/new"
      onNavigate={onNavigate}
      user={user}
      onLogout={onLogout}
      title="Add Student"
      subtitle="Register a new student profile into the central academic database."
      actions={
        <button
          type="button"
          onClick={() => onNavigate('/students')}
          className="inline-flex items-center gap-2 rounded-lg border border-[#303640] bg-[#191D25] px-4 py-2 text-xs font-medium text-[#F5F5F5] hover:bg-[#222833] cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Students
        </button>
      }
    >
      {!isAdmin ? (
        <div className="max-w-xl rounded-xl border border-[#303640] bg-[#191D25] p-6 text-sm text-[#A5AAB4]">
          Administrator access is required to register new students. Contact your system administrator or sign in with an admin account.
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="max-w-3xl rounded-2xl border border-[#303640] bg-[#191D25] p-6 sm:p-8 space-y-6"
        >
          <div className="grid sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="add-full-name" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Full Name
              </label>
              <input
                id="add-full-name"
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="e.g. Ayesha Siddiqui"
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="add-roll" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Roll Number
              </label>
              <input
                id="add-roll"
                type="text"
                required
                value={form.roll_number}
                onChange={(e) => setForm({ ...form, roll_number: e.target.value })}
                placeholder="e.g. IMS-2026-041"
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm font-mono text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="add-email" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Email Address
              </label>
              <input
                id="add-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="student@edu.pk"
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="add-phone" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Phone Number
              </label>
              <input
                id="add-phone"
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+1 555-312-9900"
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="add-dept" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Department
              </label>
              <select
                id="add-dept"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="add-sem" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Semester
              </label>
              <select
                id="add-sem"
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={sem}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="add-date" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Enrollment Date
              </label>
              <input
                id="add-date"
                type="date"
                required
                value={form.enrollment_date}
                onChange={(e) => setForm({ ...form, enrollment_date: e.target.value })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm font-mono text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="add-status" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Status
              </label>
              <select
                id="add-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as StudentStatus })}
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Graduated">Graduated</option>
              </select>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300" role="alert">
              {error}
            </p>
          )}
          {success && (
            <div className="rounded-lg border border-[#A7E8D2]/30 bg-[#A7E8D2]/10 px-4 py-3 text-sm text-[#A7E8D2] flex flex-wrap items-center justify-between gap-2">
              <span>{success}</span>
              <button
                type="button"
                onClick={() => onNavigate('/students')}
                className="text-xs font-semibold underline cursor-pointer"
              >
                View Directory
              </button>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/students')}
              className="rounded-lg border border-[#303640] bg-[#222833] px-5 py-2.5 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c3341] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#A7E8D2] px-5 py-2.5 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Registering...' : 'Register Student'}
            </button>
          </div>
        </form>
      )}
    </DashboardLayout>
  );
};
