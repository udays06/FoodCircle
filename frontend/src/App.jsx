import React, { useState, useEffect, useCallback } from 'react';
import { io } from 'socket.io-client';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { I18nProvider } from './context/I18nContext';
import ErrorBoundary from './components/ErrorBoundary';
import * as notificationService from './services/notificationService';
import { parseLocation, buildPath } from './utils/router';
import MainLayout from './layouts/MainLayout';
import { PageContainer, Card, Button } from './components/ui';
import LandingPage from './pages/LandingPage';
import SignupPage from './pages/SignupPage';
import LoginPage from './pages/LoginPage';
import DonorDashboardPage from './pages/DonorDashboardPage';
import NgoDashboardPage from './pages/NgoDashboardPage';
import VolunteerDashboardPage from './pages/VolunteerDashboardPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import DonationListingPage from './pages/DonationListingPage';
import DonationDetailsPage from './pages/DonationDetailsPage';
import ProfileSettingsPage from './pages/ProfileSettingsPage';
import LeaderboardPage from './pages/LeaderboardPage';
import NotificationsPage from './pages/NotificationsPage';
import './styles/App.css';

function AccessRestricted({ requiredRole, onNavigate, isAuthenticated }) {
  return (
    <PageContainer
      eyebrow="Access Control"
      title="Access Restricted"
      subtitle={
        isAuthenticated
          ? `This section is only available to ${requiredRole} accounts.`
          : `Please sign in with a ${requiredRole} account to access this section.`
      }
    >
      <Card title="Permission Required">
        <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
          FoodCircle restricts administrative and role-specific panels based on your authenticated account role.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          {!isAuthenticated && (
            <Button onClick={() => onNavigate('login')}>Sign In</Button>
          )}
          <Button variant="secondary" onClick={() => onNavigate('landing')}>
            ← Return Home
          </Button>
        </div>
      </Card>
    </PageContainer>
  );
}

function SessionLoading() {
  return (
    <PageContainer eyebrow="FoodCircle" title="Checking session...">
      <Card>
        <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)' }}>
          Verifying your authenticated session.
        </p>
      </Card>
    </PageContainer>
  );
}

function AppContent() {
  const { user, isLoading } = useAuth();
  const initialRoute =
    typeof window !== 'undefined' ? parseLocation(window.location.pathname) : { page: 'landing', param: null };
  const [currentPage, setCurrentPage] = useState(initialRoute.page);
  const [selectedDonationId, setSelectedDonationId] = useState(initialRoute.param);
  const [unreadCount, setUnreadCount] = useState(0);

  // Sync with browser back / forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const next = parseLocation(window.location.pathname);
      setCurrentPage(next.page);
      setSelectedDonationId(next.param);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Load unread notifications & subscribe to real-time updates when authenticated
  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return () => {};
    }

    let cancelled = false;
    notificationService
      .getUnreadCount()
      .then((res) => {
        if (!cancelled) setUnreadCount(res?.unreadCount ?? 0);
      })
      .catch(() => {});

    const socketOrigin =
      import.meta.env.VITE_SOCKET_URL ||
      (typeof window !== 'undefined' ? window.location.origin : '');
    const socket = io(socketOrigin, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });

    socket.on('notification:new', () => {
      if (!cancelled) {
        setUnreadCount((prev) => prev + 1);
      }
    });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, [user]);

  const handleNavigate = useCallback((page, donationId = null) => {
    const nextPath = buildPath(page, donationId);
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({ page, donationId }, '', nextPath);
    }
    if (page === 'details') {
      setSelectedDonationId(donationId);
    }
    setCurrentPage(page);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const role = user?.role;
  const isAuthenticated = Boolean(user);

  const renderPage = () => {
    switch (currentPage) {
      case 'signup':
        return <SignupPage onNavigate={handleNavigate} />;
      case 'login':
        return <LoginPage onNavigate={handleNavigate} />;
      case 'donor-dashboard':
        if (isLoading) return <SessionLoading />;
        if (role !== 'DONOR' && role !== 'ADMIN') {
          return (
            <AccessRestricted
              requiredRole="DONOR"
              isAuthenticated={isAuthenticated}
              onNavigate={handleNavigate}
            />
          );
        }
        return <DonorDashboardPage onNavigate={handleNavigate} />;
      case 'ngo-dashboard':
        if (isLoading) return <SessionLoading />;
        if (role !== 'NGO' && role !== 'ADMIN') {
          return (
            <AccessRestricted
              requiredRole="NGO"
              isAuthenticated={isAuthenticated}
              onNavigate={handleNavigate}
            />
          );
        }
        return <NgoDashboardPage onNavigate={handleNavigate} />;
      case 'volunteer-dashboard':
        if (isLoading) return <SessionLoading />;
        if (role !== 'VOLUNTEER' && role !== 'ADMIN') {
          return (
            <AccessRestricted
              requiredRole="VOLUNTEER"
              isAuthenticated={isAuthenticated}
              onNavigate={handleNavigate}
            />
          );
        }
        return <VolunteerDashboardPage onNavigate={handleNavigate} />;
      case 'admin-dashboard':
        if (isLoading) return <SessionLoading />;
        if (role !== 'ADMIN') {
          return (
            <AccessRestricted
              requiredRole="ADMIN"
              isAuthenticated={isAuthenticated}
              onNavigate={handleNavigate}
            />
          );
        }
        return <AdminDashboardPage onNavigate={handleNavigate} />;
      case 'notifications':
        if (isLoading) return <SessionLoading />;
        if (!isAuthenticated) {
          return (
            <AccessRestricted
              requiredRole="authenticated"
              isAuthenticated={false}
              onNavigate={handleNavigate}
            />
          );
        }
        return <NotificationsPage onUnreadChange={setUnreadCount} />;
      case 'leaderboard':
        return <LeaderboardPage onNavigate={handleNavigate} />;
      case 'listings':
        return <DonationListingPage onNavigate={handleNavigate} />;
      case 'details':
        return (
          <DonationDetailsPage
            donationId={selectedDonationId}
            onNavigate={handleNavigate}
          />
        );
      case 'settings':
        if (isLoading) return <SessionLoading />;
        return <ProfileSettingsPage onNavigate={handleNavigate} />;
      case 'landing':
      default:
        return <LandingPage onNavigate={handleNavigate} />;
    }
  };

  return (
    <MainLayout
      currentPage={currentPage}
      onNavigate={handleNavigate}
      unreadCount={unreadCount}
    >
      {renderPage()}
    </MainLayout>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <AppContent />
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}

export default App;
