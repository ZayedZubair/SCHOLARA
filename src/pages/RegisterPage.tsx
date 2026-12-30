import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { Logo } from '../components/Logo';
import { SafeImage } from '../components/SafeImage';
import { apiRequest, setAuthToken } from '../lib/api';
import type { AppRoute, User } from '../lib/types';

const CTA_IMG = '/src/assets/images/cta_campus_1798646747487.jpg';

const DEPARTMENTS = [
  'Computer Science',
  'Software Engineering',
  'Data Science',
  'Cybersecurity',
  'Electrical Engineering',
];

interface RegisterPageProps {
  onNavigate: (route: AppRoute) => void;
  onAuthSuccess: (user: User) => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({ onNavigate, onAuthSuccess }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          department,
          password,
          confirmPassword,
        }),
      });
      setAuthToken(res.token);
      onAuthSuccess(res.user);
      onNavigate('/student');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create student account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#101216] overflow-hidden">
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <SafeImage
          src={CTA_IMG}
          alt="University campus evening reflection"
          loading="eager"
          className="h-full w-full object-cover opacity-28 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#101216]/95 via-[#101216]/86 to-[#191D25]/92" />
      </div>

      <header className="relative z-10 flex items-center justify-between px-6 lg:px-10 py-6">
        <Logo onClick={() => onNavigate('/')} />
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#A5AAB4] hover:text-[#F5F5F5] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </button>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md rounded-2xl border border-[#303640] bg-[#191D25]/88 backdrop-blur-xl p-8 shadow-2xl"
        >
          <div className="mb-7">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F5F5]">
              Student Registration
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#A5AAB4]">
              Create your private SCHOLARA student account to view your profile, attendance, and academic records.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Full name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jordan Ellis"
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Email address
              </label>
              <input
                id="reg-email"
                type="text"
                inputMode="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@edu.pk"
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-dept" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Department
              </label>
              <select
                id="reg-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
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
              <label htmlFor="reg-password" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Password (min. 8 characters)
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a password"
                  className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 pr-11 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A5AAB4] hover:text-[#F5F5F5] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="reg-confirm" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Confirm password
              </label>
              <input
                id="reg-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your password"
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#A7E8D2] px-4 py-3 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? 'Creating Account...' : 'Create Student Account'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-7 pt-6 border-t border-[#303640] text-center text-xs text-[#A5AAB4]">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="font-semibold text-[#A7E8D2] hover:underline cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 py-5 text-center text-xs text-[#A5AAB4]/70">
        © 2026 SCHOLARA · Designed &amp; Developed by Zayed Zubair
      </footer>
    </div>
  );
};
