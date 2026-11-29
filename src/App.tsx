/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth, formatSafeErrorMessage, isFirebaseConfigured, testConnection } from './lib/firebase';
import {
  checkIsAdmin,
  submitAndGradeTest,
  subscribeAllAttemptsAdmin,
  subscribeAllTestsAdmin,
  subscribeMyAttempts,
  subscribePublishedTests,
  syncUserProfile,
} from './lib/examService';
import type { MockTest, TestAttempt } from './types/exam';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type AppTab, type ThemeMode } from './components/Navbar';
import { TestCatalogView } from './components/TestCatalogView';
import { QuizRunnerView } from './components/QuizRunnerView';
import { ResultAnalyticsView, type ResultViewSection } from './components/ResultAnalyticsView';
import { StudentDashboardView } from './components/StudentDashboardView';
import { AdminStudioView } from './components/AdminStudioView';
import { AuthModal } from './components/AuthModal';
import { FirebaseConnectModal } from './components/FirebaseConnectModal';

function ExamLensApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const authResolverRef = useRef<((user: User | null) => void) | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      return window.localStorage.getItem('examlens_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('examlens_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const [activeTab, setActiveTab] = useState<AppTab>('tests');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [selectedChapter, setSelectedChapter] = useState<string>('All');
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [publishedTests, setPublishedTests] = useState<MockTest[]>([]);
  const [testsLoading, setTestsLoading] = useState(true);

  const [adminTests, setAdminTests] = useState<MockTest[]>([]);
  const [allAttempts, setAllAttempts] = useState<TestAttempt[]>([]);
  const [myAttempts, setMyAttempts] = useState<TestAttempt[]>([]);
  const [attemptsLoading, setAttemptsLoading] = useState(false);

  // Active quiz / result overlay state
  const [activeTest, setActiveTest] = useState<MockTest | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<TestAttempt | null>(null);
  const [activeAttemptTest, setActiveAttemptTest] = useState<MockTest | undefined>(undefined);
  const [activeAttemptInitialView, setActiveAttemptInitialView] =
    useState<ResultViewSection>('dashboard');
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const attemptedTestIds = useMemo(() => {
    return new Set(myAttempts.map((a) => a.testId));
  }, [myAttempts]);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    void testConnection().then((res) => {
      if (!res.ok && res.error) {
        setConnectionError(res.error);
      } else {
        setConnectionError(null);
      }
    });
  }, []);

  const syncVerifiedSession = useCallback(async (nextUser: User | null) => {
    if (nextUser && nextUser.emailVerified) {
      try {
        const adminFlag = await checkIsAdmin(nextUser);
        setIsAdmin(adminFlag);
      } catch (err) {
        console.error('Failed to check admin role:', err);
        setIsAdmin(false);
      }
      try {
        await syncUserProfile(nextUser);
      } catch (err) {
        console.error('Failed to sync profile:', err);
      }
    } else {
      setIsAdmin(false);
      setMyAttempts([]);
      setAdminTests([]);
      setAllAttempts([]);
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      await syncVerifiedSession(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, [syncVerifiedSession]);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setTestsLoading(false);
      return;
    }
    setTestsLoading(true);
    const unsub = subscribePublishedTests(
      (list) => {
        setPublishedTests(list);
        setTestsLoading(false);
        setConnectionError(null);
      },
      (err) => {
        setTestsLoading(false);
        setConnectionError(formatSafeErrorMessage(err, 'Unable to connect to Firestore.'));
      },
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !authReady || !user || !user.emailVerified) return;
    setAttemptsLoading(true);
    const unsub = subscribeMyAttempts(
      user.uid,
      (list) => {
        setMyAttempts(list);
        setAttemptsLoading(false);
      },
      () => {
        setAttemptsLoading(false);
      },
    );
    return () => unsub();
  }, [authReady, user]);

  useEffect(() => {
    if (!isFirebaseConfigured || !authReady || !user || !user.emailVerified || !isAdmin) return;
    const unsubTests = subscribeAllTestsAdmin((list) => setAdminTests(list));
    const unsubAttempts = subscribeAllAttemptsAdmin((list) => setAllAttempts(list));
    return () => {
      unsubTests();
      unsubAttempts();
    };
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    if (authReady && !isAdmin && activeTab === 'admin') {
      setActiveTab('tests');
    }
  }, [authReady, isAdmin, activeTab]);

  const testsById = useMemo(() => {
    const map = new Map<string, MockTest>();
    for (const t of publishedTests) map.set(t.id, t);
    for (const t of adminTests) map.set(t.id, t);
    return map;
  }, [publishedTests, adminTests]);

  const handleOpenAuthModal = useCallback((): Promise<User | null> => {
    setAuthModalOpen(true);
    return new Promise<User | null>((resolve) => {
      authResolverRef.current = resolve;
    });
  }, []);

  const handleAuthModalClose = () => {
    setAuthModalOpen(false);
    authResolverRef.current?.(null);
    authResolverRef.current = null;
  };

  const handleAuthSuccess = (signedInUser: User) => {
    setUser(signedInUser);
    setAuthModalOpen(false);
    authResolverRef.current?.(signedInUser);
    authResolverRef.current = null;
  };

  const handleVerificationReloaded = (refreshedUser: User) => {
    setUser(refreshedUser);
    void syncVerifiedSession(refreshedUser);
  };

  const handleSignOut = useCallback(async () => {
    if (!auth) return;
    setAuthLoading(true);
    try {
      await signOut(auth);
      setActiveTest(null);
      setActiveAttempt(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSelectTab = (tab: AppTab) => {
    if (tab === 'admin' && !isAdmin) return;
    setActiveTest(null);
    setActiveAttempt(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleSelectTreeNode = useCallback(
    (selection: { subject: string; chapter: string; testId: string | null }) => {
      setActiveTest(null);
      setActiveAttempt(null);
      setActiveTab('tests');
      setSelectedSubject(selection.subject);
      setSelectedChapter(selection.chapter);
      setSelectedTestId(selection.testId);
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    [],
  );

  const handleStartTest = async (test: MockTest) => {
    if (!user || !user.emailVerified) {
      const signedInUser = await handleOpenAuthModal();
      if (!signedInUser || !signedInUser.emailVerified) return;
    }
    setSubmitError(null);
    setActiveAttempt(null);
    setActiveTest(test);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleSubmitQuiz = async (payload: {
    selections: Record<string, number>;
    markedIds: Record<string, boolean>;
    questionTimes: Record<string, number>;
    totalTimeTakenSeconds: number;
  }) => {
    if (!activeTest) return;
    setSubmittingQuiz(true);
    setSubmitError(null);
    try {
      const attempt = await submitAndGradeTest({
        test: activeTest,
        ...payload,
      });
      setActiveAttemptTest(activeTest);
      setActiveTest(null);
      setActiveAttemptInitialView('dashboard');
      setActiveAttempt(attempt);
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (err) {
      setSubmitError(
        formatSafeErrorMessage(err, 'Could not submit test. Please try again.'),
      );
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleOpenAttempt = (
    attempt: TestAttempt,
    explicitTest?: MockTest,
    initialView: ResultViewSection = 'dashboard',
  ) => {
    setActiveTest(null);
    setActiveAttemptTest(explicitTest ?? testsById.get(attempt.testId));
    setActiveAttemptInitialView(initialView);
    setActiveAttempt(attempt);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const isInQuiz = Boolean(activeTest);
  const unverifiedSignedInUser = user && !user.emailVerified ? user : null;

  return (
    <div className="min-h-[100dvh] bg-[var(--el-canvas)] text-[var(--el-text)] flex flex-col md:flex-row">
      <Navbar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        user={user}
        isAdmin={isAdmin}
        onSignIn={() => void handleOpenAuthModal()}
        onSignOut={() => void handleSignOut()}
        authLoading={authLoading}
        hideMobileBottomBar={isInQuiz}
        theme={theme}
        onToggleTheme={setTheme}
        publishedTests={publishedTests}
        attemptedTestIds={attemptedTestIds}
        selectedSubject={selectedSubject}
        selectedChapter={selectedChapter}
        selectedTestId={selectedTestId}
        onSelectTreeNode={handleSelectTreeNode}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {!isFirebaseConfigured && (
          <div className="bg-amber-50 border-b border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/25">
            <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              <span>
                <span className="font-semibold text-amber-950 dark:text-amber-100">Firebase setup required:</span> Set{' '}
                <code className="font-mono text-xs bg-amber-200/70 dark:bg-amber-500/20 px-1.5 py-0.5 rounded text-amber-950 dark:text-amber-100">
                  VITE_FIREBASE_API_KEY
                </code>{' '}
                in your environment, or connect directly right now.
              </span>
              <button
                type="button"
                onClick={() => setConnectModalOpen(true)}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-xs font-semibold transition-all cursor-pointer"
              >
                Connect Firebase
              </button>
            </div>
          </div>
        )}

        {isFirebaseConfigured && connectionError && (
          <div className="bg-rose-50 border-b border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/25">
            <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-rose-900 dark:text-rose-200">
              <span className="truncate max-w-3xl">
                <span className="font-semibold text-rose-950 dark:text-rose-100">Firebase connection error:</span> {connectionError}
              </span>
              <button
                type="button"
                onClick={() => setConnectModalOpen(true)}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Update Firebase Key
              </button>
            </div>
          </div>
        )}

        {unverifiedSignedInUser && (
          <div className="bg-amber-50 border-b border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/25">
            <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              <span>
                Verify <span className="font-semibold text-amber-950 dark:text-amber-100">{unverifiedSignedInUser.email}</span> to save test scores and access analytics.
              </span>
              <button
                type="button"
                onClick={() => void handleOpenAuthModal()}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white text-xs font-semibold transition-all cursor-pointer"
              >
                Verify Email
              </button>
            </div>
          </div>
        )}

        <main className={`flex-1 ${isInQuiz ? '' : 'pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-12'}`}>
          {activeTest ? (
            <QuizRunnerView
              test={activeTest}
              user={user}
              submitting={submittingQuiz}
              submitError={submitError}
              onSignIn={handleOpenAuthModal}
              onSubmit={handleSubmitQuiz}
              onExit={() => setActiveTest(null)}
            />
          ) : activeAttempt ? (
            <ResultAnalyticsView
              attempt={activeAttempt}
              test={activeAttemptTest ?? testsById.get(activeAttempt.testId)}
              initialView={activeAttemptInitialView}
              onBack={() => setActiveAttempt(null)}
              onRetake={(t) => handleStartTest(t)}
            />
          ) : activeTab === 'admin' && isAdmin && user && user.emailVerified ? (
            <AdminStudioView
              user={user}
              isAdmin={isAdmin}
              adminTests={adminTests}
              allAttempts={allAttempts}
              onSignIn={() => void handleOpenAuthModal()}
              onInspectAttempt={(att, t) => handleOpenAttempt(att, t, 'dashboard')}
            />
          ) : activeTab === 'results' || activeTab === 'analytics' ? (
            <StudentDashboardView
              mode={activeTab}
              user={user && user.emailVerified ? user : null}
              attempts={myAttempts}
              testsById={testsById}
              loading={attemptsLoading}
              onSignIn={() => void handleOpenAuthModal()}
              onSelectAttempt={(att, initialView) => handleOpenAttempt(att, undefined, initialView)}
              onBrowseTests={() => handleSelectTab('tests')}
            />
          ) : (
            <TestCatalogView
              tests={publishedTests}
              loading={testsLoading}
              myAttempts={myAttempts}
              isSignedIn={Boolean(user && user.emailVerified)}
              isAdmin={isAdmin}
              selectedSubject={selectedSubject}
              selectedChapter={selectedChapter}
              selectedTestId={selectedTestId}
              onSelectTreeNode={handleSelectTreeNode}
              onStartTest={(t) => void handleStartTest(t)}
              onViewAttempt={(att, initialView) => handleOpenAttempt(att, undefined, initialView)}
              onGoToAdmin={() => handleSelectTab('admin')}
            />
          )}
        </main>
      </div>

      <AuthModal
        isOpen={authModalOpen}
        unverifiedUser={unverifiedSignedInUser}
        onClose={handleAuthModalClose}
        onSuccess={handleAuthSuccess}
        onVerificationReloaded={handleVerificationReloaded}
        onOpenFirebaseConnect={() => {
          handleAuthModalClose();
          setConnectModalOpen(true);
        }}
      />

      <FirebaseConnectModal
        isOpen={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ExamLensApp />
    </ErrorBoundary>
  );
}
