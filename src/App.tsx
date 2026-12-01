import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { AuthModal } from './components/AuthModal';
import { DashboardShell } from './components/DashboardShell';
import { UserRole } from './types';

function AppRouter() {
  const { firebaseUser, profile, loading } = useAuth();
  const [viewMode, setViewMode] = useState<'landing' | 'dashboard'>('landing');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authRole, setAuthRole] = useState<UserRole>('admin');
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot' | 'reset'>('login');
  const [resetOobCode, setResetOobCode] = useState<string | null>(null);

  // Persist user's active view across refreshes when authenticated
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');
    if (mode === 'resetPassword' && oobCode) {
      setResetOobCode(oobCode);
      setAuthMode('reset');
      setAuthModalOpen(true);
    }
  }, []);

  useEffect(() => {
    if (!loading && firebaseUser && profile) {
      setViewMode('dashboard');
    } else if (!loading && !firebaseUser) {
      setViewMode('landing');
    }
  }, [loading, firebaseUser, profile]);

  const handleOpenAuth = (role: UserRole = 'admin', mode: 'login' | 'signup' = 'login') => {
    setAuthRole(role);
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0e19] text-slate-900 dark:text-slate-100">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white font-display font-bold flex items-center justify-center mx-auto animate-pulse">
            R
          </div>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Loading RMSA Government School Hunsikatte...
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {viewMode === 'dashboard' && firebaseUser && profile ? (
        <DashboardShell onBackToSite={() => setViewMode('landing')} />
      ) : (
        <LandingPage
          isSignedIn={Boolean(firebaseUser && profile)}
          userDisplayName={profile?.displayName}
          onEnterPortal={() => setViewMode('dashboard')}
          onOpenAuth={handleOpenAuth}
        />
      )}

      <AuthModal
        open={authModalOpen}
        initialRole={authRole}
        initialMode={authMode}
        resetOobCode={resetOobCode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => setViewMode('dashboard')}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <AppRouter />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
