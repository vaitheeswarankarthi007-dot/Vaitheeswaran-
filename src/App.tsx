import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase';
import {
  apiFetch,
  logoutServerSession,
  setAuthToken,
  useThemeMode,
  type Session,
} from './lib/api';
import { authFetch } from './lib/firebase';
import {
  getUserProfile,
  signInWithGooglePopup,
  signOutFirebase,
  type AppUserProfile,
  type PortalRole,
  type StudentRecord,
} from './lib/firestoreStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WelcomeScreen } from './components/WelcomeScreen';
import { AuthScreen } from './components/AuthScreen';
import { StudentPortal } from './components/StudentPortal';
import { FacultyPortal } from './components/FacultyPortal';
import { AdminPortal } from './components/AdminPortal';
import { LocalStudentPortal } from './components/LocalStudentPortal';
import { LocalFacultyPortal } from './components/LocalFacultyPortal';
import { LocalAdminPortal } from './components/LocalAdminPortal';
import { OnlineOnlyGate } from './components/AndroidInstallControl';

function SmartByteRouter() {
  useThemeMode();

  const [authReady, setAuthReady] = useState(false);
  const [localSessionReady, setLocalSessionReady] = useState(false);
  const [localSession, setLocalSession] = useState<Session | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<AppUserProfile | null>(null);
  const [selectedRole, setSelectedRole] = useState<PortalRole | null>(null);
  const [prefillUserId, setPrefillUserId] = useState('');
  const [verifiedStudent, setVerifiedStudent] = useState<StudentRecord | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ authenticated: boolean; session: Session | null }>('/api/auth/session')
      .then((res) => {
        if (active && res?.authenticated && res?.session) {
          setLocalSession(res.session);
        }
      })
      .catch(() => {
        if (active) {
          setAuthToken(null);
          setLocalSession(null);
        }
      })
      .finally(() => {
        if (active) setLocalSessionReady(true);
      });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      setVerifiedStudent(null);
      setProfileError(null);
      if (!user) {
        setUserProfile(null);
        setAuthReady(true);
        return;
      }
      setProfileLoading(true);
      try {
        void authFetch('/api/cloudsql/me').catch(() => undefined);
        const profile = await getUserProfile(user.uid);
        if (!active) return;
        setUserProfile(profile);
        if (profile?.role === 'staff' && profile.setupComplete) {
          setSelectedRole('faculty');
        } else if (profile?.role === 'admin') {
          setSelectedRole('admin');
        } else if (profile?.role === 'student') {
          setSelectedRole('student');
        }
      } catch (err) {
        if (!active) return;
        console.error('Failed to load user profile:', err);
        setUserProfile(null);
        setProfileError(err instanceof Error ? err.message : 'Unable to connect to workspace profile.');
      } finally {
        if (active) {
          setProfileLoading(false);
          setAuthReady(true);
        }
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function handleLogout() {
    await logoutServerSession();
    setLocalSession(null);
    try {
      await signOutFirebase();
    } catch {
      // Ignore if not signed into Firebase
    }
    setVerifiedStudent(null);
    setUserProfile(null);
    setSelectedRole(null);
    setPrefillUserId('');
    setProfileError(null);
  }

  if (!authReady || !localSessionReady || profileLoading) {
    return (
      <div className="min-h-screen bg-sb-ambient flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-4 text-sm font-medium text-slate-600 dark:text-slate-300 shadow-sm">
          Connecting College Management System workspace...
        </div>
      </div>
    );
  }

  if (localSession) {
    if (localSession.role === 'student') {
      return <LocalStudentPortal session={localSession} onLogout={handleLogout} />;
    }
    if (localSession.role === 'faculty') {
      return <LocalFacultyPortal session={localSession} onLogout={handleLogout} />;
    }
    return <LocalAdminPortal session={localSession} onLogout={handleLogout} />;
  }

  if (profileError && !selectedRole) {
    return (
      <div className="min-h-screen bg-sb-ambient flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3 shadow-sm">
          <h1 className="text-base font-bold text-[#172B4D] dark:text-slate-100">Unable to load account profile</h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{profileError}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#102A43] hover:bg-[#1E3A8A] rounded-xl cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (firebaseUser && userProfile?.role === 'staff' && userProfile.setupComplete && selectedRole !== 'student' && selectedRole !== 'admin') {
    return (
      <FacultyPortal
        firebaseUser={firebaseUser}
        profile={userProfile}
        onProfileUpdated={(next) => setUserProfile(next)}
        onLogout={handleLogout}
      />
    );
  }

  if (firebaseUser && userProfile?.role === 'admin' && selectedRole !== 'student' && selectedRole !== 'faculty') {
    return <AdminPortal profile={userProfile} onLogout={handleLogout} />;
  }

  if (firebaseUser && userProfile?.role === 'student' && verifiedStudent) {
    return (
      <StudentPortal
        profile={userProfile}
        student={verifiedStudent}
        onLogout={handleLogout}
      />
    );
  }

  if (selectedRole) {
    return (
      <AuthScreen
        role={selectedRole}
        initialUserId={prefillUserId}
        firebaseUser={firebaseUser}
        userProfile={userProfile}
        onBack={() => setSelectedRole(null)}
        onFacultyReady={(nextProfile) => {
          setUserProfile(nextProfile);
          setSelectedRole('faculty');
        }}
        onStudentVerified={(nextProfile, student) => {
          setUserProfile(nextProfile);
          setVerifiedStudent(student);
          setSelectedRole('student');
        }}
        onAdminReady={(nextProfile) => {
          setUserProfile(nextProfile);
          setSelectedRole('admin');
        }}
      />
    );
  }

  return (
    <WelcomeScreen
      onPasswordLogin={(token, session) => {
        setAuthToken(token);
        setLocalSession(session);
      }}
      onOpenRoleSetup={(role, prefill) => {
        setPrefillUserId(prefill ?? '');
        setSelectedRole(role);
      }}
      onContinueWithGoogle={async (role, prefill) => {
        setPrefillUserId(prefill ?? '');
        setSelectedRole(role);
        await signInWithGooglePopup();
      }}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SmartByteRouter />
      <OnlineOnlyGate />
    </ErrorBoundary>
  );
}
