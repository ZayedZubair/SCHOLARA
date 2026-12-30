import React, { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronDown,
  Clock,
  Github,
  Layers,
  Linkedin,
  Lock,
  Mail,
  MapPin,
  Menu,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { SafeImage } from '../components/SafeImage';
import { CountUp } from '../components/CountUp';
import { apiRequest } from '../lib/api';
import type { AppRoute, PublicStats, User } from '../lib/types';

const HERO_IMG = '/src/assets/images/hero_campus_1798646745250.jpg';
const ABOUT_IMG = '/src/assets/images/about_library_1798646746553.jpg';
const FEATURE_STUDENTS_IMG = '/src/assets/images/feature_students_1798646746162.jpg';
const FEATURE_ATTENDANCE_IMG = '/src/assets/images/feature_attendance_1798646746745.jpg';
const FEATURE_ANALYTICS_IMG = '/src/assets/images/feature_analytics_1798646747666.jpg';
const CTA_IMG = '/src/assets/images/cta_campus_1798646747487.jpg';

interface LandingPageProps {
  onNavigate: (route: AppRoute) => void;
  currentUser: User | null;
}

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] as const } },
};

const clipReveal = {
  hidden: { clipPath: 'inset(8% 0% 0% 0% round 16px)', opacity: 0.65, scale: 1.03 },
  visible: {
    clipPath: 'inset(0% 0% 0% 0% round 16px)',
    opacity: 1,
    scale: 1,
    transition: { duration: 0.85, ease: [0.16, 1, 0.3, 1] as const },
  },
};

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate, currentUser }) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [publicStats, setPublicStats] = useState<PublicStats>({
    totalStudents: 18,
    attendanceRecords: 210,
    departments: 5,
    modules: 3,
  });

  // Contact inquiry form
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [contactFeedback, setContactFeedback] = useState('');

  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroParallaxY = useTransform(scrollYProgress, [0, 1], ['0%', '14%']);
  const heroOverlayOpacity = useTransform(scrollYProgress, [0, 1], [0.52, 0.84]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    apiRequest<PublicStats>('/api/stats/public')
      .then((data) => setPublicStats(data))
      .catch(() => {
        // Keep initial figures if offline
      });
  }, []);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = contactName.trim();
    const trimmedEmail = contactEmail.trim();
    const trimmedSubject = contactSubject.trim();
    const trimmedMessage = contactMessage.trim();

    if (trimmedName.length < 2) {
      setContactStatus('error');
      setContactFeedback('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$/.test(trimmedEmail)) {
      setContactStatus('error');
      setContactFeedback('Please enter a valid email address.');
      return;
    }
    if (trimmedSubject.length < 2) {
      setContactStatus('error');
      setContactFeedback('Please enter a subject for your message.');
      return;
    }
    if (trimmedMessage.length < 10) {
      setContactStatus('error');
      setContactFeedback('Message must be at least 10 characters long.');
      return;
    }

    setContactStatus('submitting');
    setContactFeedback('');
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          subject: trimmedSubject,
          message: trimmedMessage,
        }),
      });
      setContactStatus('success');
      setContactFeedback(res.message);
      setContactName('');
      setContactEmail('');
      setContactSubject('');
      setContactMessage('');
    } catch (err) {
      setContactStatus('error');
      setContactFeedback(err instanceof Error ? err.message : 'Unable to send message.');
    }
  };

  const dashboardRoute: AppRoute = currentUser?.role === 'admin' ? '/dashboard' : '/student';
  const primaryCtaRoute: AppRoute = currentUser ? dashboardRoute : '/register';

  return (
    <div id="home" className="min-h-screen bg-[#101216] text-[#F5F5F5]">
      {/* Sticky Transparent-to-Blur Top Navigation Bar */}
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
          scrolled
            ? 'bg-[#101216]/85 backdrop-blur-xl border-b border-[#303640]/80 py-3.5'
            : 'bg-transparent border-b border-transparent py-5'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 lg:px-10">
          <Logo onClick={() => scrollToSection('home')} />

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A5AAB4]">
            <button type="button" onClick={() => scrollToSection('about')} className="hover:text-[#F5F5F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              About
            </button>
            <button type="button" onClick={() => scrollToSection('features')} className="hover:text-[#F5F5F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Features
            </button>
            <button type="button" onClick={() => scrollToSection('benefits')} className="hover:text-[#F5F5F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Benefits
            </button>
            <button type="button" onClick={() => scrollToSection('how-it-works')} className="hover:text-[#F5F5F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              How It Works
            </button>
            <button type="button" onClick={() => scrollToSection('contact')} className="hover:text-[#F5F5F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Contact
            </button>
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={() => onNavigate(dashboardRoute)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#A7E8D2] px-4 py-2 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {currentUser.role === 'admin' ? 'Admin Dashboard' : 'Student Portal'}
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="text-sm font-medium text-[#F5F5F5] hover:text-[#A7E8D2] transition-colors whitespace-nowrap shrink-0 cursor-pointer px-2.5 py-2"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#A7E8D2] px-4 py-2 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Get Started
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#303640] bg-[#191D25]/70 text-[#F5F5F5] cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-[#101216]/95 backdrop-blur-xl border-b border-[#303640] px-6 py-5 space-y-1">
            {[
              { label: 'About', id: 'about' },
              { label: 'Features', id: 'features' },
              { label: 'Benefits', id: 'benefits' },
              { label: 'How It Works', id: 'how-it-works' },
              { label: 'Contact', id: 'contact' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="block w-full text-left py-2.5 text-sm font-medium text-[#A5AAB4] hover:text-[#F5F5F5] cursor-pointer"
              >
                {item.label}
              </button>
            ))}
            <div className="pt-4 mt-3 border-t border-[#303640] flex flex-col gap-2.5">
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate(dashboardRoute);
                  }}
                  className="w-full rounded-lg bg-[#A7E8D2] px-4 py-2.5 text-sm font-semibold text-[#101216] cursor-pointer"
                >
                  Open Portal
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate('/login');
                    }}
                    className="w-full rounded-lg border border-[#303640] bg-[#191D25] px-4 py-2.5 text-sm font-medium text-[#F5F5F5] cursor-pointer"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate('/register');
                    }}
                    className="w-full rounded-lg bg-[#A7E8D2] px-4 py-2.5 text-sm font-semibold text-[#101216] cursor-pointer"
                  >
                    Get Started
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* 1. Full-Screen Cinematic Hero Section */}
      <section
        ref={heroRef}
        className="relative min-h-[100svh] flex flex-col justify-between overflow-hidden pt-28 pb-10"
      >
        <motion.div
          style={{ y: heroParallaxY }}
          className="absolute inset-0 z-0 pointer-events-none"
          aria-hidden="true"
        >
          <SafeImage
            src={HERO_IMG}
            alt="Modern university campus with glass architecture at twilight"
            loading="eager"
            className="h-full w-full object-cover animate-hero-zoom opacity-90"
          />
          <motion.div style={{ opacity: heroOverlayOpacity }} className="absolute inset-0 bg-[#101216]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101216] via-[#101216]/35 to-[#101216]/65" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#101216]/90 via-[#101216]/45 to-transparent" />
        </motion.div>

        <div className="relative z-10 mx-auto w-full max-w-7xl px-6 lg:px-10 my-auto py-12">
          <div className="grid lg:grid-cols-12 gap-12 items-end">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-8"
            >
              <p className="text-sm font-medium tracking-wide text-[#A7E8D2] mb-4">
                Academic Management System
              </p>
              <h1 className="font-display text-[clamp(2.75rem,6vw,5.25rem)] font-extrabold leading-[1.03] tracking-[0.02em] text-[#F5F5F5]">
                SCHOL<span className="text-[#A7E8D2]">ARA</span>
              </h1>
              <p className="mt-4 font-display text-xl sm:text-2xl font-medium text-[#F5F5F5]/95 italic">
                Where Academic Excellence Meets Innovation.
              </p>
              <p className="mt-5 max-w-xl text-base sm:text-lg leading-relaxed text-[#A5AAB4]">
                Manage Academic Activities, Simplify Student Records, and Improve Educational Management with One Intelligent Platform.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => scrollToSection('features')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#A7E8D2] px-6 py-3.5 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Explore Platform
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(primaryCtaRoute)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#303640] bg-[#191D25]/75 backdrop-blur-md px-6 py-3.5 text-sm font-semibold text-[#F5F5F5] hover:border-[#A7E8D2]/50 hover:bg-[#222833]/85 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Get Started
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="inline-flex items-center gap-2 rounded-lg px-4 py-3.5 text-sm font-medium text-[#A5AAB4] hover:text-[#A7E8D2] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Login
                </button>
              </div>
            </motion.div>

            {/* Quick Summary Cards */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3"
            >
              {[
                {
                  icon: Users,
                  title: 'Role-Based Portals',
                  meta: 'Dedicated dashboards for Administrators & Students',
                },
                {
                  icon: CalendarCheck,
                  title: 'Attendance Intelligence',
                  meta: `${publicStats.attendanceRecords.toLocaleString()} verified daily records tracked`,
                },
                {
                  icon: BarChart3,
                  title: 'Academic Analytics',
                  meta: `${publicStats.totalStudents} students across ${publicStats.departments} faculties`,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="rounded-xl border border-[#303640]/80 bg-[#191D25]/65 backdrop-blur-md px-5 py-4 hover:border-[#A7E8D2]/40 transition-colors"
                  >
                    <div className="flex items-start gap-3.5">
                      <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#222833] text-[#A7E8D2]">
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[#F5F5F5]">{card.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#A5AAB4] tabular-nums">{card.meta}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </motion.div>
          </div>
        </div>

        <div className="relative z-10 flex justify-center pt-4">
          <button
            type="button"
            onClick={() => scrollToSection('about')}
            className="inline-flex flex-col items-center gap-1.5 text-xs text-[#A5AAB4] hover:text-[#A7E8D2] transition-colors cursor-pointer"
            aria-label="Scroll to about section"
          >
            <span>Scroll to explore</span>
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* 2. About SCHOLARA */}
      <section id="about" className="py-24 lg:py-32 bg-[#101216] border-t border-[#303640]/50">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
            <motion.div
              variants={fadeUp}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              className="lg:col-span-5 flex flex-col justify-between"
            >
              <div>
                <p className="text-sm font-medium text-[#A7E8D2] mb-4">About SCHOLARA</p>
                <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold leading-[1.12] tracking-[-0.025em] text-[#F5F5F5]">
                  Unified Academic Governance Built for Modern Campuses.
                </h2>
                <p className="mt-6 text-base leading-relaxed text-[#A5AAB4]">
                  SCHOLARA brings student administration, daily attendance logs, course performance records, and real-time analytics together inside one secure platform—replacing fragmented spreadsheets with clarity.
                </p>
                <p className="mt-4 text-base leading-relaxed text-[#A5AAB4]">
                  Administrators manage institutional records and reporting with full control, while every student enjoys a private, read-only portal dedicated strictly to their own academic journey.
                </p>
              </div>

              <div className="mt-10 pt-8 border-t border-[#303640] grid grid-cols-2 gap-6">
                <div>
                  <p className="font-display text-2xl font-bold text-[#F5F5F5]">2 Portals</p>
                  <p className="mt-1 text-xs text-[#A5AAB4]">Admin &amp; Student RBAC isolation</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-bold text-[#F5F5F5]">Cloud Ready</p>
                  <p className="mt-1 text-xs text-[#A5AAB4]">Docker, Jenkins, Actions &amp; Azure</p>
                </div>
              </div>
            </motion.div>

            <motion.div
              variants={clipReveal}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="lg:col-span-7 overflow-hidden rounded-2xl border border-[#303640] bg-[#191D25] min-h-[360px]"
            >
              <SafeImage
                src={ABOUT_IMG}
                alt="Contemporary university library interior at twilight"
                className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
              />
            </motion.div>
          </div>
        </div>
      </section>

      {/* 3. Platform Features (3 Academic Modules) */}
      <section id="features" className="py-24 lg:py-32 bg-[#191D25] border-y border-[#303640]/70">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="max-w-2xl mb-16"
          >
            <p className="text-sm font-medium text-[#A7E8D2] mb-4">Platform Modules</p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold leading-[1.12] tracking-[-0.025em] text-[#F5F5F5]">
              Three Core Academic Modules. One Connected Database.
            </h2>
          </motion.div>

          <div className="grid lg:grid-cols-12 gap-6 items-stretch">
            <motion.article
              variants={fadeUp}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="lg:col-span-6 group rounded-2xl border border-[#303640] bg-[#222833] overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/10] overflow-hidden bg-[#101216]">
                <SafeImage
                  src={FEATURE_STUDENTS_IMG}
                  alt="Students studying in modern campus commons"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              </div>
              <div className="p-7 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#A5AAB4] mb-3">
                    <span className="font-mono text-[#A7E8D2]">01</span>
                    <span aria-hidden="true">·</span>
                    <span>Module 1</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#F5F5F5]">Student Management</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#A5AAB4]">
                    Centralized registration, student profiles, lifecycle status management, and real-time multi-filter directory search.
                  </p>
                  <ul className="mt-6 grid sm:grid-cols-2 gap-3 text-sm text-[#F5F5F5]/90">
                    {['Student registration', 'Student profiles', 'Add, edit & delete CRUD', 'Search & department filters'].map((item) => (
                      <li key={item} className="flex items-center gap-2.5">
                        <Check className="h-4 w-4 text-[#A7E8D2] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </motion.article>

            <motion.article
              variants={fadeUp}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: 0.08 }}
              className="lg:col-span-6 group rounded-2xl border border-[#303640] bg-[#222833] overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/10] overflow-hidden bg-[#101216]">
                <SafeImage
                  src={FEATURE_ATTENDANCE_IMG}
                  alt="Modern tiered university lecture auditorium"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              </div>
              <div className="p-7 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#A5AAB4] mb-3">
                    <span className="font-mono text-[#A7E8D2]">02</span>
                    <span aria-hidden="true">·</span>
                    <span>Module 2</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#F5F5F5]">Attendance Management</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#A5AAB4]">
                    Independent course-wise Present, Late &amp; Absent recording with database-enforced duplicate prevention, roster bulk marking, and live per-course reports.
                  </p>
                  <ul className="mt-6 grid sm:grid-cols-2 gap-3 text-sm text-[#F5F5F5]/90">
                    {['Course-wise attendance logs', 'Present, Absent & Late tracking', 'Roster bulk marking & filters', 'Independent course percentages'].map((item) => (
                      <li key={item} className="flex items-center gap-2.5">
                        <Check className="h-4 w-4 text-[#A7E8D2] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </motion.article>

            <motion.article
              variants={fadeUp}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="lg:col-span-12 group rounded-2xl border border-[#303640] bg-[#222833] overflow-hidden grid lg:grid-cols-12 items-stretch"
            >
              <div className="lg:col-span-5 p-8 lg:p-10 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#A5AAB4] mb-3">
                    <span className="font-mono text-[#A7E8D2]">03</span>
                    <span aria-hidden="true">·</span>
                    <span>Module 3</span>
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F5]">
                    Academic Dashboard &amp; Reports
                  </h3>
                  <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#A5AAB4]">
                    Turn raw academic data into actionable insight with Chart.js visualizations, student performance overviews, and downloadable CSV reports.
                  </p>
                  <ul className="mt-7 grid sm:grid-cols-2 gap-3 text-sm text-[#F5F5F5]/90">
                    {['Academic statistics', 'Performance overview', 'Interactive Chart.js graphs', 'Report generation & CSV'].map((item) => (
                      <li key={item} className="flex items-center gap-2.5">
                        <Check className="h-4 w-4 text-[#A7E8D2] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-8 pt-6 border-t border-[#303640]">
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#A7E8D2] hover:text-[#c4f3e2] transition-colors cursor-pointer"
                  >
                    Try Admin or Student Demo
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="lg:col-span-7 overflow-hidden bg-[#101216] min-h-[300px]">
                <SafeImage
                  src={FEATURE_ANALYTICS_IMG}
                  alt="Dark executive desk displaying academic analytics graphs"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                />
              </div>
            </motion.article>
          </div>
        </div>
      </section>

      {/* 4. Academic Management Benefits */}
      <section id="benefits" className="py-24 lg:py-32 bg-[#101216]">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="max-w-2xl mb-16"
          >
            <p className="text-sm font-medium text-[#A7E8D2] mb-4">Institutional Value</p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold leading-[1.12] tracking-[-0.025em] text-[#F5F5F5]">
              Designed to Save Time and Strengthen Academic Clarity.
            </h2>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: Clock,
                title: 'Faster Administration',
                description: 'Cut repetitive manual record updates with instant search, inline status toggles, and structured SQLite persistence.',
              },
              {
                icon: Lock,
                title: 'Strict Data Privacy',
                description: 'Students can only inspect their own grades, attendance, and profile—admin endpoints enforce server-side role checks.',
              },
              {
                icon: TrendingUp,
                title: 'Transparent Performance',
                description: 'Monitor attendance percentages, enrollment growth, and department distributions in real time through clear visual charts.',
              },
              {
                icon: Layers,
                title: 'Automated Delivery',
                description: 'Containerized with Docker and paired with Jenkins & GitHub Actions pipelines targeting Microsoft Azure App Service.',
              },
            ].map((benefit, idx) => {
              const Icon = benefit.icon;
              return (
                <motion.div
                  key={benefit.title}
                  variants={fadeUp}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ delay: idx * 0.06 }}
                  className="rounded-2xl border border-[#303640] bg-[#191D25] p-6 hover:border-[#A7E8D2]/40 transition-colors"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#222833] text-[#A7E8D2] mb-5">
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <h3 className="font-display text-lg font-bold text-[#F5F5F5]">{benefit.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#A5AAB4]">{benefit.description}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. How It Works */}
      <section id="how-it-works" className="py-24 bg-[#191D25] border-y border-[#303640]/70">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="max-w-2xl mb-16"
          >
            <p className="text-sm font-medium text-[#A7E8D2] mb-4">How It Works</p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold leading-[1.12] tracking-[-0.025em] text-[#F5F5F5]">
              Three Simple Steps From Sign-In to Insight.
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8 lg:gap-10">
            {[
              {
                step: '01',
                icon: ShieldCheck,
                title: 'Role-Aware Authentication',
                description: 'Sign in as an Administrator or Student. Salted password hashes and secure sessions route each user to their dedicated workspace.',
              },
              {
                step: '02',
                icon: BookOpen,
                title: 'Organize Academic Records',
                description: 'Admins manage student profiles, departments, and daily attendance while students track courses, GPA, and notifications.',
              },
              {
                step: '03',
                icon: BarChart3,
                title: 'Analyze & Export Reports',
                description: 'Review live charts, attendance percentages, and department breakdowns—or export clean CSV reports with one click.',
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  variants={fadeUp}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ delay: idx * 0.08 }}
                  className="pt-7 border-t border-[#303640]"
                >
                  <div className="flex items-center justify-between mb-6">
                    <span className="font-mono text-2xl font-medium text-[#A7E8D2] tabular-nums">{item.step}</span>
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#303640] bg-[#101216] text-[#F5F5F5]">
                      <Icon className="h-4.5 w-4.5" strokeWidth={1.75} />
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#F5F5F5]">{item.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#A5AAB4]">{item.description}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Animated Statistics Section */}
      <section className="py-24 bg-[#101216]">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-12 border-y border-[#303640] py-14">
            {[
              { label: 'Total Students', value: publicStats.totalStudents, detail: 'Active & archived profiles' },
              { label: 'Attendance Records', value: publicStats.attendanceRecords, detail: 'Verified daily logs' },
              { label: 'Academic Departments', value: publicStats.departments, detail: 'Faculties represented' },
              { label: 'Core Modules', value: publicStats.modules, detail: 'Integrated workflows' },
            ].map((stat, idx) => (
              <motion.div
                key={stat.label}
                variants={fadeUp}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.3 }}
                transition={{ delay: idx * 0.07 }}
              >
                <p className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#F5F5F5]">
                  <CountUp value={stat.value} />
                </p>
                <p className="mt-3 text-sm font-semibold text-[#A7E8D2]">{stat.label}</p>
                <p className="mt-1 text-xs text-[#A5AAB4]">{stat.detail}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="py-24 bg-[#191D25] border-t border-[#303640]/70">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-16">
            <motion.div
              variants={fadeUp}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              className="lg:col-span-5"
            >
              <p className="text-sm font-medium text-[#A7E8D2] mb-4">Contact</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight tracking-[-0.025em] text-[#F5F5F5]">
                Connect With SCHOLARA
              </h2>
              <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#A5AAB4]">
                Have questions about academic management, course-wise attendance, Azure App Service configuration, or demo access? Send a direct inquiry below.
              </p>
              <div className="mt-8 space-y-4 text-sm text-[#A5AAB4]">
                <div className="flex items-start gap-3">
                  <Mail className="h-4 w-4 text-[#A7E8D2] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#F5F5F5] font-medium">Email:</span>{' '}
                    <a
                      href="mailto:mian.zayed7@gmail.com"
                      className="hover:text-[#A7E8D2] transition-colors underline decoration-[#303640] underline-offset-4 hover:decoration-[#A7E8D2]"
                    >
                      mian.zayed7@gmail.com
                    </a>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 text-[#A7E8D2] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#F5F5F5] font-medium">Location:</span>{' '}
                    <span>Institute of Management Sciences (IMSciences), Peshawar</span>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Layers className="h-4 w-4 text-[#A7E8D2] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#F5F5F5] font-medium">Project:</span>{' '}
                    <span>Cloud Computing &amp; DevOps Project · Microsoft Azure</span>
                  </div>
                </div>
              </div>
            </motion.div>

            <motion.form
              onSubmit={handleContactSubmit}
              noValidate
              variants={fadeUp}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              className="lg:col-span-7 rounded-2xl border border-[#303640] bg-[#101216] p-7 sm:p-8 space-y-5"
            >
              <div className="grid sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-medium text-[#A5AAB4] mb-2">
                    Full Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-lg border border-[#303640] bg-[#191D25] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-medium text-[#A5AAB4] mb-2">
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="name@edu.pk"
                    className="w-full rounded-lg border border-[#303640] bg-[#191D25] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="contact-subject" className="block text-xs font-medium text-[#A5AAB4] mb-2">
                  Subject
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={contactSubject}
                  onChange={(e) => setContactSubject(e.target.value)}
                  placeholder="Course-wise attendance, demo access, or Azure setup"
                  className="w-full rounded-lg border border-[#303640] bg-[#191D25] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="contact-message" className="block text-xs font-medium text-[#A5AAB4] mb-2">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Write your message here (at least 10 characters)..."
                  className="w-full rounded-lg border border-[#303640] bg-[#191D25] px-4 py-2.5 text-sm text-[#F5F5F5] placeholder-[#A5AAB4]/50 focus:border-[#A7E8D2] focus:outline-none resize-none"
                />
              </div>

              {contactFeedback && (
                <p
                  role={contactStatus === 'error' ? 'alert' : 'status'}
                  className={`text-sm ${contactStatus === 'success' ? 'text-[#A7E8D2]' : 'text-rose-400'}`}
                >
                  {contactFeedback}
                </p>
              )}

              <button
                type="submit"
                disabled={contactStatus === 'submitting'}
                className="inline-flex items-center gap-2 rounded-lg bg-[#A7E8D2] px-6 py-3 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {contactStatus === 'submitting' ? 'Sending...' : 'Send Message'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.form>
          </div>
        </div>
      </section>

      {/* 7. Call-to-Action Section */}
      <section className="relative py-28 lg:py-36 overflow-hidden">
        <div className="absolute inset-0 z-0" aria-hidden="true">
          <SafeImage
            src={CTA_IMG}
            alt="Illuminated modern university campus pavilions reflected at twilight"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-[#101216]/72" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101216] via-[#101216]/40 to-[#101216]/80" />
        </div>

        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="relative z-10 mx-auto max-w-4xl px-6 text-center"
        >
          <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-[#F5F5F5]">
            Elevate Academic Management with <span className="text-[#A7E8D2]">SCHOLARA</span>.
          </h2>
          <p className="mt-5 text-base sm:text-lg text-[#A5AAB4] max-w-xl mx-auto">
            Sign in with the Admin or Student demo portal to experience connected academic workflows firsthand.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#A7E8D2] px-7 py-3.5 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] transition-colors cursor-pointer"
            >
              Open Login Portal
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#303640] bg-[#191D25]/80 px-7 py-3.5 text-sm font-semibold text-[#F5F5F5] hover:border-[#A7E8D2]/50 transition-colors cursor-pointer"
            >
              Register Student Account
            </button>
          </div>
        </motion.div>
      </section>

      {/* 8. Footer */}
      <footer className="bg-[#101216] border-t border-[#303640] py-16">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-[#303640]">
            <div className="md:col-span-5">
              <Logo onClick={() => scrollToSection('home')} />
              <p className="mt-3 text-sm font-medium text-[#F5F5F5]">Academic Management Platform</p>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#A5AAB4]">
                Where Academic Excellence Meets Innovation. Built for modern educational administration and automated cloud deployment.
              </p>
            </div>

            <div className="md:col-span-2">
              <p className="text-sm font-semibold text-[#F5F5F5] mb-4">Navigation</p>
              <ul className="space-y-2.5 text-sm text-[#A5AAB4]">
                <li><button type="button" onClick={() => scrollToSection('about')} className="hover:text-[#F5F5F5] cursor-pointer">About</button></li>
                <li><button type="button" onClick={() => scrollToSection('features')} className="hover:text-[#F5F5F5] cursor-pointer">Features</button></li>
                <li><button type="button" onClick={() => scrollToSection('benefits')} className="hover:text-[#F5F5F5] cursor-pointer">Benefits</button></li>
                <li><button type="button" onClick={() => scrollToSection('how-it-works')} className="hover:text-[#F5F5F5] cursor-pointer">How It Works</button></li>
              </ul>
            </div>

            <div className="md:col-span-2">
              <p className="text-sm font-semibold text-[#F5F5F5] mb-4">Access</p>
              <ul className="space-y-2.5 text-sm text-[#A5AAB4]">
                <li><button type="button" onClick={() => onNavigate('/login')} className="hover:text-[#F5F5F5] cursor-pointer">Login</button></li>
                <li><button type="button" onClick={() => onNavigate('/register')} className="hover:text-[#F5F5F5] cursor-pointer">Register</button></li>
                <li><button type="button" onClick={() => scrollToSection('contact')} className="hover:text-[#F5F5F5] cursor-pointer">Contact</button></li>
              </ul>
            </div>

            <div className="md:col-span-3">
              <p className="text-sm font-semibold text-[#F5F5F5] mb-4">Connect</p>
              <a
                href="mailto:mian.zayed7@gmail.com"
                className="text-sm text-[#A5AAB4] hover:text-[#A7E8D2] transition-colors"
              >
                mian.zayed7@gmail.com
              </a>
              <div className="mt-5 flex items-center gap-3">
                <a
                  href="mailto:mian.zayed7@gmail.com"
                  aria-label="Email SCHOLARA"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#303640] text-[#A5AAB4] hover:text-[#A7E8D2] hover:border-[#A7E8D2]/50 transition-colors"
                >
                  <Mail className="h-4 w-4" />
                </a>
                <a
                  href="https://github.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="GitHub"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#303640] text-[#A5AAB4] hover:text-[#A7E8D2] hover:border-[#A7E8D2]/50 transition-colors"
                >
                  <Github className="h-4 w-4" />
                </a>
                <a
                  href="https://linkedin.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="LinkedIn"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#303640] text-[#A5AAB4] hover:text-[#A7E8D2] hover:border-[#A7E8D2]/50 transition-colors"
                >
                  <Linkedin className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#A5AAB4]">
            <p>© 2026 SCHOLARA. All Rights Reserved.</p>
            <p>
              Designed &amp; Developed by <span className="font-semibold text-[#F5F5F5]">Zayed Zubair</span>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
