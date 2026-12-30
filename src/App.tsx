import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { AddStudentPage } from './pages/AddStudentPage';
import { AttendancePage } from './pages/AttendancePage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { apiRequest, setAuthToken } from './lib/api';
import type { AppRoute, User } from './lib/types';

const ADMIN_ROUTES = new Set<AppRoute>([
  '/dashboard',
  '/students',
  '/students/new',
  '/attendance',
  '/reports',
  '/settings',
]);

function normalizeRoute(pathname: string): AppRoute {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  const valid: AppRoute[] = [
    '/',
    '/login',
    '/register',
    '/dashboard',
    '/students',
    '/students/new',
    '/attendance',
    '/reports',
    '/settings',
    '/student',
  ];
  return valid.includes(cleaned as AppRoute) ? (cleaned as AppRoute) : '/';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => normalizeRoute(window.location.pathname));
  const [user, setUser] = useState<User | null>(null);
  const [hydrating, setHydrating] = useState(true);

  const navigate = useCallback((next: AppRoute, replace = false) => {
    setRoute(next);
    if (window.location.pathname !== next) {
      if (replace) {
        window.history.replaceState({}, '', next);
      } else {
        window.history.pushState({}, '', next);
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(normalizeRoute(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Rehydrate HttpOnly session cookie if user stayed signed in
  useEffect(() => {
    apiRequest<{ user: User }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setHydrating(false));
  }, []);

  // Strict client-side route guards (paired with server-side 401/403 enforcement)
  useEffect(() => {
    if (hydrating) return;
    if (ADMIN_ROUTES.has(route)) {
      if (!user) {
        navigate('/login', true);
      } else if (user.role !== 'admin') {
        navigate('/student', true);
      }
    } else if (route === '/student') {
      if (!user) {
        navigate('/login', true);
      }
    }
  }, [hydrating, route, user, navigate]);

  const handleLogout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    navigate('/');
  }, [navigate]);

  if (hydrating && (ADMIN_ROUTES.has(route) || route === '/student')) {
    return (
      <div className="min-h-screen bg-[#101216] flex items-center justify-center text-sm text-[#A5AAB4]">
        Loading SCHOLARA workspace...
      </div>
    );
  }

  const renderContent = () => {
    if (route === '/login') {
      return <LoginPage onNavigate={navigate} onAuthSuccess={(u) => setUser(u)} />;
    }
    if (route === '/register') {
      return <RegisterPage onNavigate={navigate} onAuthSuccess={(u) => setUser(u)} />;
    }
    if (route === '/student') {
      if (!user) return <LoginPage onNavigate={navigate} onAuthSuccess={(u) => setUser(u)} />;
      return (
        <StudentDashboardPage
          user={user}
          onUserUpdated={(u) => setUser(u)}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      );
    }

    if (ADMIN_ROUTES.has(route)) {
      if (!user) return <LoginPage onNavigate={navigate} onAuthSuccess={(u) => setUser(u)} />;
      if (user.role !== 'admin') {
        return (
          <StudentDashboardPage
            user={user}
            onUserUpdated={(u) => setUser(u)}
            onNavigate={navigate}
            onLogout={handleLogout}
          />
        );
      }
      if (route === '/dashboard') {
        return <DashboardPage user={user} onNavigate={navigate} onLogout={handleLogout} />;
      }
      if (route === '/students') {
        return <StudentsPage user={user} onNavigate={navigate} onLogout={handleLogout} />;
      }
      if (route === '/students/new') {
        return <AddStudentPage user={user} onNavigate={navigate} onLogout={handleLogout} />;
      }
      if (route === '/attendance') {
        return <AttendancePage user={user} onNavigate={navigate} onLogout={handleLogout} />;
      }
      if (route === '/reports') {
        return <ReportsPage user={user} onNavigate={navigate} onLogout={handleLogout} />;
      }
      if (route === '/settings') {
        return (
          <SettingsPage
            user={user}
            onUserUpdated={(u) => setUser(u)}
            onNavigate={navigate}
            onLogout={handleLogout}
          />
        );
      }
    }

    return <LandingPage onNavigate={navigate} currentUser={user} />;
  };

  return <MotionConfig reducedMotion="user">{renderContent()}</MotionConfig>;
}
