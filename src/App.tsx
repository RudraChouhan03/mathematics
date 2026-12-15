import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { EVENT_META, type CompetitionName } from './constants/eventData';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar, type PortalView } from './components/TopBar';
import { EventShowcase, GuidelinesView } from './components/EventShowcase';
import { RegistrationForm } from './components/RegistrationForm';
import { OrganiserDashboard } from './components/OrganiserDashboard';
import type {
  EventConfig,
  RegistrationFormDraft,
  RegistrationRecord,
  TeamMemberInfo,
} from './types/registration';

const INITIAL_DRAFT: RegistrationFormDraft = {
  fullName: '',
  enrollmentNumber: '',
  collegeEmail: '',
  mobileNumber: '',
  department: '',
  semester: '',
  competitions: [],
  teamName: '',
  teamMembers: [],
  posterTitle: '',
  additionalQueries: '',
  declarationAccepted: false,
};

const DEFAULT_EVENT_CONFIG: EventConfig = {
  isRegistrationOpen: true,
  deadlineIso: EVENT_META.defaultDeadlineIso,
  deadlineLabel: EVENT_META.defaultDeadlineLabel,
};

function PortalShell() {
  const [activeView, setActiveView] = useState<PortalView>('overview');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);

  const [eventConfig, setEventConfig] = useState<EventConfig>(DEFAULT_EVENT_CONFIG);
  const [draft, setDraft] = useState<RegistrationFormDraft>(INITIAL_DRAFT);
  const [existingRegistration, setExistingRegistration] = useState<RegistrationRecord | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [loadingRegistration, setLoadingRegistration] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const configRef = doc(db, 'settings', 'eventConfig');
    const unsubscribe = onSnapshot(
      configRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setEventConfig({
            isRegistrationOpen:
              typeof d.isRegistrationOpen === 'boolean' ? d.isRegistrationOpen : true,
            deadlineIso:
              typeof d.deadlineIso === 'string' && d.deadlineIso
                ? d.deadlineIso
                : EVENT_META.defaultDeadlineIso,
            deadlineLabel:
              typeof d.deadlineLabel === 'string' && d.deadlineLabel
                ? d.deadlineLabel
                : EVENT_META.defaultDeadlineLabel,
            updatedAt: d.updatedAt || null,
            updatedBy: d.updatedBy || '',
          });
        } else {
          setEventConfig(DEFAULT_EVENT_CONFIG);
        }
      },
      (err) => {
        console.warn('Event config listener notice:', err.message);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setIsAdmin(false);
      setCheckingAdmin(false);
      return;
    }

    if (
      user.email &&
      user.emailVerified &&
      EVENT_META.bootstrapAdminEmails.includes(user.email.toLowerCase())
    ) {
      setIsAdmin(true);
      setCheckingAdmin(false);
      return;
    }

    let cancelled = false;
    setCheckingAdmin(true);
    getDoc(doc(db, 'admins', user.uid))
      .then((snap) => {
        if (!cancelled) {
          setIsAdmin(snap.exists());
          setCheckingAdmin(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsAdmin(false);
          setCheckingAdmin(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setExistingRegistration(null);
      setLoadingRegistration(false);
      return;
    }

    let cancelled = false;
    setLoadingRegistration(true);
    const regPath = `registrations/${user.uid}`;

    getDoc(doc(db, 'registrations', user.uid))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data();
          setJustSubmitted(false);
          setExistingRegistration({
            id: snap.id,
            uid: String(data.uid || snap.id),
            authEmail: String(data.authEmail || ''),
            fullName: String(data.fullName || ''),
            enrollmentNumber: String(data.enrollmentNumber || ''),
            enrollmentNormalized: String(data.enrollmentNormalized || ''),
            collegeEmail: String(data.collegeEmail || ''),
            mobileNumber: String(data.mobileNumber || ''),
            department: String(data.department || ''),
            semester: data.semester,
            competitions: Array.isArray(data.competitions) ? data.competitions : [],
            treasureHuntMode: data.treasureHuntMode === 'Team' ? 'Team' : '',
            teamName: String(data.teamName || ''),
            teamLeaderName: String(data.teamLeaderName || ''),
            teamMembers: Array.isArray(data.teamMembers)
              ? (data.teamMembers as TeamMemberInfo[])
              : [],
            teamMembersNames: String(data.teamMembersNames || ''),
            teamMembersEnrollments: String(data.teamMembersEnrollments || ''),
            posterTitle: String(data.posterTitle || ''),
            treasureHuntDetails: String(data.treasureHuntDetails || ''),
            additionalQueries: String(data.additionalQueries || ''),
            declarationAccepted: Boolean(data.declarationAccepted),
            submittedAt: data.submittedAt || null,
          });
        } else {
          setExistingRegistration(null);
        }
        setLoadingRegistration(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadingRegistration(false);
          handleFirestoreError(err, OperationType.GET, regPath);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in could not be completed. Please allow popups and try again.');
      }
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
    setExistingRegistration(null);
    setJustSubmitted(false);
    setDraft(INITIAL_DRAFT);
  }, []);

  const navigateTo = useCallback((view: PortalView) => {
    setActiveView((prev) => {
      if (prev === 'register' && view !== 'register') {
        setJustSubmitted(false);
      }
      return view;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleQuickSelectCompetition = useCallback((name: CompetitionName) => {
    setDraft((prev) => {
      const exists = prev.competitions.includes(name);
      const nextComps = exists
        ? prev.competitions.filter((c) => c !== name)
        : [...prev.competitions, name];
      return {
        ...prev,
        competitions: nextComps,
      };
    });
  }, []);

  const handleSelectAndRegister = useCallback(
    (name: CompetitionName) => {
      setDraft((prev) => ({
        ...prev,
        competitions: prev.competitions.includes(name)
          ? prev.competitions
          : [...prev.competitions, name],
      }));
      navigateTo('register');
    },
    [navigateTo]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#0B1F52]">
      <TopBar activeView={activeView} onNavigateView={navigateTo} />

      {authError && (
        <div
          role="alert"
          className="bg-red-50 border-b border-red-200 px-6 py-2.5 text-xs text-red-800 text-center no-print"
        >
          {authError}
        </div>
      )}

      <main className="flex-1">
        {activeView === 'overview' && (
          <EventShowcase
            eventConfig={eventConfig}
            selectedCompetitions={draft.competitions}
            onQuickSelectCompetition={handleQuickSelectCompetition}
            onSelectAndRegister={handleSelectAndRegister}
            onOpenRegistration={() => navigateTo('register')}
            onOpenGuidelines={() => navigateTo('guidelines')}
            hasSubmitted={Boolean(existingRegistration)}
          />
        )}

        {activeView === 'guidelines' && (
          <GuidelinesView
            eventConfig={eventConfig}
            onOpenRegistration={() => navigateTo('register')}
            hasSubmitted={Boolean(existingRegistration)}
          />
        )}

        {activeView === 'register' && (
          <RegistrationForm
            user={user}
            authReady={authReady}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            eventConfig={eventConfig}
            draft={draft}
            onChangeDraft={setDraft}
            existingRegistration={existingRegistration}
            justSubmitted={justSubmitted}
            loadingRegistration={loadingRegistration}
            onRegistrationSaved={(record, isNewSubmission) => {
              setJustSubmitted(isNewSubmission);
              setExistingRegistration(record);
            }}
            onBackToOverview={() => navigateTo('overview')}
          />
        )}

        {activeView === 'organisers' && (
          <OrganiserDashboard
            user={user}
            authReady={authReady}
            isAdmin={isAdmin}
            checkingAdmin={checkingAdmin}
            onSignIn={handleSignIn}
            eventConfig={eventConfig}
            onBackToForm={() => navigateTo('register')}
          />
        )}
      </main>

      <footer className="border-t border-[#DCE2EE] bg-white no-print">
        <div className="max-w-6xl mx-auto px-6 py-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs text-slate-600">
          <div className="space-y-0.5">
            <div>
              <span className="font-semibold text-[#0B1F52]">
                {EVENT_META.department} · {EVENT_META.university}
              </span>
              <span className="mx-2 text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="font-serif italic text-[#B91C1C]">“Let the Maths Spirit Lead!”</span>
            </div>
            <p className="text-[11px] text-slate-500">
              Student Coordinators:{' '}
              {EVENT_META.coordinators.map((c) => `${c.name} (${c.phone})`).join(' · ')}
            </p>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('overview')}
              className="hover:text-[#0B1F52] transition-colors cursor-pointer"
            >
              Events
            </button>
            <button
              type="button"
              onClick={() => navigateTo('guidelines')}
              className="hover:text-[#0B1F52] transition-colors cursor-pointer"
            >
              Schedule &amp; Rules
            </button>
            <button
              type="button"
              onClick={() => navigateTo('register')}
              className="hover:text-[#0B1F52] transition-colors cursor-pointer"
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => navigateTo('organisers')}
              className="hover:text-[#0B1F52] transition-colors cursor-pointer"
            >
              Organisers
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PortalShell />
    </ErrorBoundary>
  );
}
