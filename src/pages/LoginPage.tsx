import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Eye, EyeOff, GraduationCap, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/Logo';
import { SafeImage } from '../components/SafeImage';
import { apiRequest, setAuthToken } from '../lib/api';
import type { AppRoute, User } from '../lib/types';

const HERO_IMG = '/src/assets/images/hero_campus_1798646745250.jpg';

interface LoginPageProps {
  onNavigate: (route: AppRoute) => void;
  onAuthSuccess: (user: User) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onNavigate, onAuthSuccess }) => {
  const [selectedDemo, setSelectedDemo] = useState<'admin' | 'student' | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fillDemo = (role: 'admin' | 'student') => {
    setError('');
    setSelectedDemo(role);
    if (role === 'admin') {
      setEmail('zayedadmin@edu.pk');
      setPassword('Admin@123');
    } else {
      setEmail('student@edu.pk');
      setPassword('Student@123');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password, remember }),
      });
      setAuthToken(res.token);
      onAuthSuccess(res.user);
      onNavigate(res.user.role === 'admin' ? '/dashboard' : '/student');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#101216] overflow-hidden">
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <SafeImage
          src={HERO_IMG}
          alt="University campus twilight backdrop"
          loading="eager"
          className="h-full w-full object-cover opacity-28 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#101216]/95 via-[#101216]/86 to-[#191D25]/92" />
        <div className="absolute -top-40 -right-40 h-[520px] w-[520px] rounded-full bg-[#A7E8D2]/[0.06] blur-3xl" />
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
          <div className="mb-6">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F5F5]">
              Welcome Back
            </h1>
            <p className="mt-1.5 text-sm text-[#A5AAB4]">
              Sign in to access your SCHOLARA academic portal.
            </p>
          </div>

          {/* Demo Role Selector */}
          <div className="mb-6">
            <p className="text-xs font-medium text-[#A5AAB4] mb-2.5">
              Quick Demo Access <span className="text-[#303640] mx-1">·</span> Auto-fill credentials
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => fillDemo('admin')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedDemo === 'admin'
                    ? 'border-[#A7E8D2] bg-[#A7E8D2]/15 text-[#A7E8D2]'
                    : 'border-[#303640] bg-[#101216] text-[#F5F5F5] hover:border-[#A7E8D2]/50'
                }`}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                Admin Demo
              </button>
              <button
                type="button"
                onClick={() => fillDemo('student')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedDemo === 'student'
                    ? 'border-[#A7E8D2] bg-[#A7E8D2]/15 text-[#A7E8D2]'
                    : 'border-[#303640] bg-[#101216] text-[#F5F5F5] hover:border-[#A7E8D2]/50'
                }`}
              >
                <GraduationCap className="h-4 w-4 shrink-0" />
                Student Demo
              </button>
            </div>
            {selectedDemo && (
              <p className="mt-2 text-[11px] text-[#A5AAB4]">
                {selectedDemo === 'admin'
                  ? 'Admin Demo selected — full access to student management, attendance, and analytics.'
                  : 'Student Demo selected — private portal access limited to your own academic records.'}
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Email address
              </label>
              <input
                id="login-email"
                type="text"
                inputMode="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="zayedadmin@edu.pk or student@edu.pk"
                className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 pr-11 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none transition-colors"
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

            <label className="flex items-center gap-2.5 text-xs text-[#A5AAB4] cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded border-[#303640] bg-[#101216] accent-[#A7E8D2]"
              />
              Keep me signed in securely
            </label>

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
              {loading ? 'Signing In...' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-7 pt-6 border-t border-[#303640] text-center text-xs text-[#A5AAB4]">
            New student?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="font-semibold text-[#A7E8D2] hover:underline cursor-pointer"
            >
              Create Student Account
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
