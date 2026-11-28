import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderOpen,
  Layers,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Sun,
  UploadCloud,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { MockTest } from '../types/exam';
import { buildSubjectTree } from '../lib/catalogTree';

export type AppTab = 'tests' | 'results' | 'analytics' | 'admin';
export type ThemeMode = 'dark' | 'light';

interface NavbarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  authLoading: boolean;
  hideMobileBottomBar?: boolean;
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  publishedTests: MockTest[];
  attemptedTestIds: Set<string>;
  selectedSubject: string;
  selectedChapter: string;
  selectedTestId: string | null;
  onSelectTreeNode: (selection: {
    subject: string;
    chapter: string;
    testId: string | null;
  }) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  user,
  isAdmin,
  onSignIn,
  onSignOut,
  authLoading,
  hideMobileBottomBar = false,
  theme,
  onToggleTheme,
  publishedTests,
  attemptedTestIds,
  selectedSubject,
  selectedChapter,
  selectedTestId,
  onSelectTreeNode,
}) => {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});

  const subjectTree = useMemo(() => buildSubjectTree(publishedTests), [publishedTests]);

  // Keep currently selected Subject & Chapter expanded in the vertical tree
  useEffect(() => {
    if (selectedSubject !== 'All') {
      setExpandedSubjects((prev) => (prev[selectedSubject] ? prev : { ...prev, [selectedSubject]: true }));
      if (selectedChapter !== 'All') {
        const key = `${selectedSubject}::${selectedChapter}`;
        setExpandedChapters((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
      }
    }
  }, [selectedSubject, selectedChapter]);

  // Expand the first subject initially so the Subject > Chapter > Test hierarchy is immediately visible
  useEffect(() => {
    if (subjectTree.length > 0 && Object.keys(expandedSubjects).length === 0) {
      const firstSubj = subjectTree[0];
      setExpandedSubjects({ [firstSubj.subject]: true });
      if (firstSubj.chapters.length > 0) {
        setExpandedChapters({ [`${firstSubj.subject}::${firstSubj.chapters[0].chapter}`]: true });
      }
    }
  }, [subjectTree, expandedSubjects]);

  const navItems: { id: AppTab; label: string; mobileLabel: string; icon: React.ReactNode }[] = [
    { id: 'tests', label: 'Mock Tests', mobileLabel: 'Tests', icon: <FileText className="w-4 h-4 shrink-0" /> },
    { id: 'results', label: 'My Results', mobileLabel: 'Results', icon: <ClipboardCheck className="w-4 h-4 shrink-0" /> },
    { id: 'analytics', label: 'Analytics', mobileLabel: 'Analytics', icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
    ...(isAdmin
      ? [
          {
            id: 'admin' as const,
            label: 'Admin Studio',
            mobileLabel: 'Admin',
            icon: <UploadCloud className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
  ];

  const toggleSubjectExpand = (subject: string) => {
    setExpandedSubjects((prev) => ({ ...prev, [subject]: !prev[subject] }));
  };

  const toggleChapterExpand = (subject: string, chapter: string) => {
    const key = `${subject}::${chapter}`;
    setExpandedChapters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderThemeToggle = (compact = false) => (
    <div
      className="inline-flex items-center p-0.5 rounded-lg bg-[var(--el-subtle)] border border-[var(--el-border)] shrink-0"
      role="group"
      aria-label="Black and White theme toggle"
    >
      <button
        type="button"
        onClick={() => onToggleTheme('dark')}
        aria-pressed={theme === 'dark'}
        title="Black (Dark) Mode"
        className={`inline-flex items-center gap-1 rounded-md text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
          compact ? 'px-2 py-1 min-h-[30px]' : 'px-2.5 py-1 min-h-[32px]'
        } ${
          theme === 'dark'
            ? 'bg-[#1D1B38] text-white shadow-sm border border-[#7568F3]/60'
            : 'text-[var(--el-text-muted)] hover:text-[var(--el-text)]'
        }`}
      >
        <Moon className="w-3.5 h-3.5 shrink-0" />
        <span>Black</span>
      </button>
      <button
        type="button"
        onClick={() => onToggleTheme('light')}
        aria-pressed={theme === 'light'}
        title="White (Light) Mode"
        className={`inline-flex items-center gap-1 rounded-md text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
          compact ? 'px-2 py-1 min-h-[30px]' : 'px-2.5 py-1 min-h-[32px]'
        } ${
          theme === 'light'
            ? 'bg-white text-slate-950 shadow-sm border border-slate-300'
            : 'text-[var(--el-text-muted)] hover:text-[var(--el-text)]'
        }`}
      >
        <Sun className="w-3.5 h-3.5 shrink-0" />
        <span>White</span>
      </button>
    </div>
  );

  const renderVerticalSidebarContent = (onCloseDrawer?: () => void) => (
    <div className="flex flex-col h-full bg-[var(--el-sidebar)] text-[var(--el-text)]">
      {/* Brand + Black/White Toggle */}
      <div className="px-4 py-3.5 border-b border-[var(--el-border)] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onSelectTab('tests');
            onSelectTreeNode({ subject: 'All', chapter: 'All', testId: null });
            onCloseDrawer?.();
          }}
          className="font-display text-lg font-bold tracking-tight text-[var(--el-text)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B6EF6] rounded"
        >
          ExamLens
        </button>

        <div className="flex items-center gap-1.5">
          {renderThemeToggle(true)}
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Close navigation menu"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Primary Vertical Navigation Links */}
      <nav
        className="px-3 py-3 space-y-1 border-b border-[var(--el-border)]"
        aria-label="Primary Vertical Navigation"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseDrawer?.();
              }}
              className={`w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B6EF6] ${
                isActive
                  ? 'bg-[var(--el-active-bg)] text-[var(--el-active-text)] border border-[var(--el-active-border)]/50 font-semibold'
                  : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle)] border border-transparent'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Subjectwise > Chapter > Chapter Test Hierarchy */}
      <div className="flex-1 overflow-y-auto px-3 py-3 dark-scroll space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold text-[var(--el-text-muted)] tracking-tight">
            Subject &gt; Chapter &gt; Test
          </span>
          {(selectedSubject !== 'All' || selectedChapter !== 'All' || selectedTestId) && (
            <button
              type="button"
              onClick={() => {
                onSelectTreeNode({ subject: 'All', chapter: 'All', testId: null });
                onCloseDrawer?.();
              }}
              className="text-[11px] font-semibold text-[var(--el-accent-text)] hover:underline cursor-pointer"
            >
              Show All
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onSelectTreeNode({ subject: 'All', chapter: 'All', testId: null });
            onCloseDrawer?.();
          }}
          className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'tests' && selectedSubject === 'All'
              ? 'bg-[var(--el-active-bg)] text-[var(--el-active-text)] font-semibold'
              : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle)]'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">All Subjects</span>
          </span>
          <span className="font-mono text-[11px] text-[var(--el-text-muted)] tabular-nums">
            {publishedTests.length}
          </span>
        </button>

        {subjectTree.length === 0 ? (
          <p className="px-2.5 py-3 text-xs text-[var(--el-text-muted)]">
            No published tests yet.
          </p>
        ) : (
          <div className="space-y-1">
            {subjectTree.map((subjNode) => {
              const isSubjSelected =
                activeTab === 'tests' &&
                selectedSubject === subjNode.subject &&
                selectedChapter === 'All' &&
                !selectedTestId;
              const isSubjExpanded = Boolean(expandedSubjects[subjNode.subject]);

              return (
                <div key={subjNode.subject} className="space-y-0.5">
                  {/* Level 1: Subject */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleSubjectExpand(subjNode.subject)}
                      aria-label={`Toggle ${subjNode.subject} chapters`}
                      className="min-h-[34px] min-w-[26px] inline-flex items-center justify-center rounded-md text-[var(--el-text-muted)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle)] cursor-pointer shrink-0"
                    >
                      {isSubjExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedSubjects((prev) => ({ ...prev, [subjNode.subject]: true }));
                        onSelectTreeNode({
                          subject: subjNode.subject,
                          chapter: 'All',
                          testId: null,
                        });
                        onCloseDrawer?.();
                      }}
                      className={`flex-1 min-w-0 min-h-[34px] px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                        isSubjSelected
                          ? 'bg-[var(--el-active-bg)] text-[var(--el-active-text)] font-semibold'
                          : 'text-[var(--el-text)] hover:bg-[var(--el-subtle)] font-medium'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <BookOpen className="w-3.5 h-3.5 text-[var(--el-accent-text)] shrink-0" />
                        <span className="truncate">{subjNode.subject}</span>
                      </span>
                      <span className="font-mono text-[11px] text-[var(--el-text-muted)] tabular-nums shrink-0">
                        {subjNode.totalTests}
                      </span>
                    </button>
                  </div>

                  {/* Level 2: Chapters inside Subject */}
                  {isSubjExpanded && (
                    <div className="ml-3.5 pl-2.5 border-l border-[var(--el-border)] space-y-0.5">
                      {subjNode.chapters.map((chapNode) => {
                        const chapKey = `${subjNode.subject}::${chapNode.chapter}`;
                        const isChapExpanded = Boolean(expandedChapters[chapKey]);
                        const isChapSelected =
                          activeTab === 'tests' &&
                          selectedSubject === subjNode.subject &&
                          selectedChapter === chapNode.chapter &&
                          !selectedTestId;

                        return (
                          <div key={chapKey} className="space-y-0.5">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleChapterExpand(subjNode.subject, chapNode.chapter)}
                                aria-label={`Toggle ${chapNode.chapter} tests`}
                                className="min-h-[32px] min-w-[24px] inline-flex items-center justify-center rounded-md text-[var(--el-text-muted)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle)] cursor-pointer shrink-0"
                              >
                                {isChapExpanded ? (
                                  <ChevronDown className="w-3 h-3" />
                                ) : (
                                  <ChevronRight className="w-3 h-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedChapters((prev) => ({ ...prev, [chapKey]: true }));
                                  onSelectTreeNode({
                                    subject: subjNode.subject,
                                    chapter: chapNode.chapter,
                                    testId: null,
                                  });
                                  onCloseDrawer?.();
                                }}
                                className={`flex-1 min-w-0 min-h-[32px] px-2 py-1 rounded-lg flex items-center justify-between gap-1.5 text-left text-xs transition-colors cursor-pointer ${
                                  isChapSelected
                                    ? 'bg-[var(--el-active-bg)] text-[var(--el-active-text)] font-semibold'
                                    : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle)]'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5 min-w-0">
                                  <FolderOpen className="w-3 h-3 text-[var(--el-accent-text)] shrink-0" />
                                  <span className="truncate">{chapNode.chapter}</span>
                                </span>
                                <span className="font-mono text-[10px] text-[var(--el-text-muted)] tabular-nums shrink-0">
                                  {chapNode.tests.length}
                                </span>
                              </button>
                            </div>

                            {/* Level 3: Chapter Tests inside Chapter */}
                            {isChapExpanded && (
                              <div className="ml-3 pl-2.5 border-l border-[var(--el-border)] space-y-0.5">
                                {chapNode.tests.map((test) => {
                                  const isTestSelected =
                                    activeTab === 'tests' && selectedTestId === test.id;
                                  const attempted = attemptedTestIds.has(test.id);
                                  return (
                                    <button
                                      key={test.id}
                                      type="button"
                                      onClick={() => {
                                        onSelectTreeNode({
                                          subject: subjNode.subject,
                                          chapter: chapNode.chapter,
                                          testId: test.id,
                                        });
                                        onCloseDrawer?.();
                                      }}
                                      className={`w-full min-h-[30px] px-2 py-1 rounded-lg flex items-center justify-between gap-1.5 text-left text-[11px] transition-colors cursor-pointer ${
                                        isTestSelected
                                          ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white font-semibold'
                                          : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle)]'
                                      }`}
                                    >
                                      <span className="truncate">{test.title}</span>
                                      {attempted && (
                                        <CheckCircle2
                                          className={`w-3 h-3 shrink-0 ${
                                            isTestSelected
                                              ? 'text-white'
                                              : 'text-emerald-600 dark:text-emerald-400'
                                          }`}
                                        />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Account Footer */}
      <div className="px-3 py-3 border-t border-[var(--el-border)]">
        {user ? (
          <button
            type="button"
            onClick={() => {
              onSignOut();
              onCloseDrawer?.();
            }}
            title={`Signed in as ${user.email || user.displayName}. Click to sign out.`}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[var(--el-border)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] flex items-center justify-between gap-2 text-xs sm:text-sm font-medium text-[var(--el-text)] transition-colors cursor-pointer"
          >
            <span className="truncate">
              {user.displayName?.split(' ')[0] || user.email?.split('@')[0] || 'Account'}
            </span>
            <LogOut className="w-4 h-4 text-[var(--el-text-muted)] shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            disabled={authLoading}
            onClick={() => {
              onSignIn();
              onCloseDrawer?.();
            }}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] disabled:opacity-60 text-xs sm:text-sm font-semibold text-white whitespace-nowrap transition-all cursor-pointer"
          >
            <LogIn className="w-4 h-4 shrink-0" />
            <span>Sign In</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Left Vertical Navigation Bar */}
      <aside
        aria-label="Sidebar Navigation"
        className="hidden md:flex w-[276px] xl:w-[296px] shrink-0 sticky top-0 h-[100dvh] border-r border-[var(--el-border)] bg-[var(--el-sidebar)] flex-col z-20"
      >
        {renderVerticalSidebarContent()}
      </aside>

      {/* Mobile Top Header (opens full vertical drawer + quick Black/White toggle) */}
      <header className="md:hidden sticky top-0 z-30 bg-[var(--el-sidebar)]/95 backdrop-blur-md border-b border-[var(--el-border)]">
        <div className="px-3 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open subjects and navigation menu"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[var(--el-border)] bg-[var(--el-subtle)] text-[var(--el-text)] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectTab('tests');
                onSelectTreeNode({ subject: 'All', chapter: 'All', testId: null });
              }}
              className="font-display text-base font-bold tracking-tight text-[var(--el-text)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              ExamLens
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {renderThemeToggle(true)}
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--el-border)] bg-[var(--el-subtle)] text-xs font-medium text-[var(--el-text)] cursor-pointer"
              >
                <span className="max-w-[70px] truncate">
                  {user.displayName?.split(' ')[0] || user.email?.split('@')[0] || 'Account'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-[var(--el-text-muted)] shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-xs font-semibold text-white cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Slide-Over Vertical Drawer */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-[84vw] max-w-[310px] h-full shadow-2xl border-r border-[var(--el-border)] z-10">
            {renderVerticalSidebarContent(() => setMobileDrawerOpen(false))}
          </div>
        </div>
      )}

      {/* Mobile Bottom Thumb-Zone Navigation */}
      {!hideMobileBottomBar && (
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--el-sidebar)]/95 backdrop-blur-md border-t border-[var(--el-border)] pb-[env(safe-area-inset-bottom,0px)]"
          aria-label="Mobile Navigation"
        >
          <div className={`grid min-h-[56px] ${isAdmin ? 'grid-cols-4' : 'grid-cols-3'}`}>
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[var(--el-accent-text)]'
                      : 'text-[var(--el-text-muted)] hover:text-[var(--el-text)]'
                  }`}
                >
                  {isActive && (
                    <span className="absolute top-0 w-8 h-0.5 bg-[#7B6EF6] rounded-full" aria-hidden="true" />
                  )}
                  {item.icon}
                  <span className="text-[11px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
                    {item.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
};
