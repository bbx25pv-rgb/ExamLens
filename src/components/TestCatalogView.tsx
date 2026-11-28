import React, { useMemo, useState } from 'react';
import {
  Atom,
  Award,
  BarChart3,
  BookOpen,
  Brain,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  FlaskConical,
  Globe2,
  GraduationCap,
  Layers,
  ListChecks,
  RotateCcw,
  Search,
  UploadCloud,
} from 'lucide-react';
import type { MockTest, TestAttempt } from '../types/exam';
import { buildSubjectTree, getTestChapter, getTestSubject } from '../lib/catalogTree';

interface TestCatalogViewProps {
  tests: MockTest[];
  loading: boolean;
  myAttempts: TestAttempt[];
  isSignedIn: boolean;
  isAdmin: boolean;
  selectedSubject: string;
  selectedChapter: string;
  selectedTestId: string | null;
  onSelectTreeNode: (selection: {
    subject: string;
    chapter: string;
    testId: string | null;
  }) => void;
  onStartTest: (test: MockTest) => void;
  onViewAttempt: (attempt: TestAttempt, initialView?: 'dashboard' | 'questions') => void;
  onGoToAdmin: () => void;
}

type AttemptStatusFilter = 'all' | 'attempted' | 'unattempted';

function getSubjectVisual(subject: string, index: number) {
  const s = subject.toLowerCase();
  if (s === 'all') {
    return {
      icon: <Layers className="w-4 h-4" />,
      badgeClass:
        'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-[#222042] dark:text-[#9B91FF] dark:border-[#353264]',
    };
  }
  if (s.includes('math') || s.includes('calc') || s.includes('quant') || s.includes('algebra')) {
    return {
      icon: <Calculator className="w-4 h-4" />,
      badgeClass:
        'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    };
  }
  if (s.includes('phys') || s.includes('mech')) {
    return {
      icon: <Atom className="w-4 h-4" />,
      badgeClass:
        'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    };
  }
  if (s.includes('chem') || s.includes('bio') || s.includes('science')) {
    return {
      icon: <FlaskConical className="w-4 h-4" />,
      badgeClass:
        'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
    };
  }
  if (s.includes('reason') || s.includes('logic') || s.includes('aptitude')) {
    return {
      icon: <Brain className="w-4 h-4" />,
      badgeClass:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    };
  }
  if (s.includes('eng') || s.includes('vocab') || s.includes('lit')) {
    return {
      icon: <BookOpen className="w-4 h-4" />,
      badgeClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    };
  }
  if (s.includes('gk') || s.includes('geo') || s.includes('hist') || s.includes('static')) {
    return {
      icon: <Globe2 className="w-4 h-4" />,
      badgeClass:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    };
  }
  if (s.includes('rail') || s.includes('ssc') || s.includes('exam')) {
    return {
      icon: <GraduationCap className="w-4 h-4" />,
      badgeClass:
        'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    };
  }

  const fallbackStyles = [
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  ];
  return {
    icon: <Compass className="w-4 h-4" />,
    badgeClass: fallbackStyles[index % fallbackStyles.length],
  };
}

export const TestCatalogView: React.FC<TestCatalogViewProps> = ({
  tests,
  loading,
  myAttempts,
  isAdmin,
  selectedSubject,
  selectedChapter,
  selectedTestId,
  onSelectTreeNode,
  onStartTest,
  onViewAttempt,
  onGoToAdmin,
}) => {
  const [statusFilter, setStatusFilter] = useState<AttemptStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const subjectTree = useMemo(() => buildSubjectTree(tests), [tests]);

  const latestAttemptByTestId = useMemo(() => {
    const map = new Map<string, TestAttempt>();
    for (const att of myAttempts) {
      if (!map.has(att.testId)) {
        map.set(att.testId, att);
      }
    }
    return map;
  }, [myAttempts]);

  const testsInSelectedSubject = useMemo(() => {
    if (selectedSubject === 'All') return tests;
    return tests.filter((t) => getTestSubject(t) === selectedSubject);
  }, [tests, selectedSubject]);

  // Chapters inside the active Subject (or across all tests when Subject = 'All')
  const chapterTabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of testsInSelectedSubject) {
      const chap = getTestChapter(t);
      counts.set(chap, (counts.get(chap) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0], undefined, { sensitivity: 'base' }))
      .map(([name, count]) => ({ name, count }));
  }, [testsInSelectedSubject]);

  const selectedTestObj = useMemo(() => {
    if (!selectedTestId) return null;
    return tests.find((t) => t.id === selectedTestId) ?? null;
  }, [tests, selectedTestId]);

  const filteredTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return testsInSelectedSubject.filter((t) => {
      if (selectedTestId && t.id !== selectedTestId) {
        return false;
      }

      const chap = getTestChapter(t);
      const matchesChapter = selectedChapter === 'All' || chap === selectedChapter;

      const hasAttempt = latestAttemptByTestId.has(t.id);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'attempted' && hasAttempt) ||
        (statusFilter === 'unattempted' && !hasAttempt);

      const matchesQuery =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        chap.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q);

      return matchesChapter && matchesStatus && matchesQuery;
    });
  }, [
    testsInSelectedSubject,
    selectedChapter,
    selectedTestId,
    statusFilter,
    searchQuery,
    latestAttemptByTestId,
  ]);

  return (
    <div className="max-w-[1320px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      <div className="bg-[var(--el-panel)] border border-[var(--el-border-card)] rounded-2xl p-4 sm:p-6 flex flex-col gap-5 min-h-[calc(100dvh-5.5rem)] md:min-h-[calc(100dvh-3rem)]">
        {/* Hierarchical Breadcrumb Bar: SUBJECT > CHAPTER > CHAPTER TEST */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--el-border)]">
          <nav aria-label="Catalog hierarchy breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
            <button
              type="button"
              onClick={() => onSelectTreeNode({ subject: 'All', chapter: 'All', testId: null })}
              className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                selectedSubject === 'All' && !selectedTestObj
                  ? 'font-semibold text-[var(--el-active-text)] bg-[var(--el-active-bg)]'
                  : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
              }`}
            >
              All Subjects
            </button>

            {selectedSubject !== 'All' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--el-text-muted)] shrink-0" />
                <button
                  type="button"
                  onClick={() =>
                    onSelectTreeNode({ subject: selectedSubject, chapter: 'All', testId: null })
                  }
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    selectedChapter === 'All' && !selectedTestObj
                      ? 'font-semibold text-[var(--el-active-text)] bg-[var(--el-active-bg)]'
                      : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)] font-medium'
                  }`}
                >
                  {selectedSubject}
                </button>
              </>
            )}

            {selectedChapter !== 'All' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--el-text-muted)] shrink-0" />
                <button
                  type="button"
                  onClick={() =>
                    onSelectTreeNode({
                      subject: selectedSubject,
                      chapter: selectedChapter,
                      testId: null,
                    })
                  }
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    !selectedTestObj
                      ? 'font-semibold text-[var(--el-active-text)] bg-[var(--el-active-bg)]'
                      : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)] font-medium'
                  }`}
                >
                  {selectedChapter}
                </button>
              </>
            )}

            {selectedTestObj && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--el-text-muted)] shrink-0" />
                <span className="px-2 py-1 rounded-md font-semibold text-[var(--el-active-text)] bg-[var(--el-active-bg)]">
                  {selectedTestObj.title}
                </span>
              </>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {selectedTestObj && (
              <button
                type="button"
                onClick={() =>
                  onSelectTreeNode({
                    subject: selectedSubject,
                    chapter: selectedChapter,
                    testId: null,
                  })
                }
                className="min-h-[36px] px-3 py-1 rounded-lg border border-[var(--el-border)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-xs font-medium text-[var(--el-text)] cursor-pointer"
              >
                All in {selectedChapter !== 'All' ? selectedChapter : selectedSubject}
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={onGoToAdmin}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--el-accent-soft-border)] bg-[var(--el-accent-soft-bg)] text-xs font-semibold text-[var(--el-accent-soft-text)] hover:brightness-95 cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Upload Paper</span>
              </button>
            )}
          </div>
        </div>

        {/* Subject Quick-Select Strip (mirrors left vertical tree on compact screens & fast switching) */}
        {subjectTree.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 dark-scroll">
            <button
              type="button"
              onClick={() => onSelectTreeNode({ subject: 'All', chapter: 'All', testId: null })}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border inline-flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                selectedSubject === 'All'
                  ? 'bg-[var(--el-active-bg)] border-[var(--el-active-border)] text-[var(--el-active-text)]'
                  : 'bg-[var(--el-card)] border-[var(--el-border-card)] text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
              }`}
            >
              <span className={`w-6 h-6 rounded-lg border flex items-center justify-center ${getSubjectVisual('all', 0).badgeClass}`}>
                <Layers className="w-3.5 h-3.5" />
              </span>
              <span>All Subjects ({tests.length})</span>
            </button>

            {subjectTree.map((subj, idx) => {
              const active = selectedSubject === subj.subject;
              const visual = getSubjectVisual(subj.subject, idx);
              return (
                <button
                  key={subj.subject}
                  type="button"
                  onClick={() =>
                    onSelectTreeNode({
                      subject: subj.subject,
                      chapter: 'All',
                      testId: null,
                    })
                  }
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl border inline-flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--el-active-bg)] border-[var(--el-active-border)] text-[var(--el-active-text)]'
                      : 'bg-[var(--el-card)] border-[var(--el-border-card)] text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
                  }`}
                >
                  <span className={`w-6 h-6 rounded-lg border flex items-center justify-center ${visual.badgeClass}`}>
                    {visual.icon}
                  </span>
                  <span>{subj.subject}</span>
                  <span className="font-mono text-[11px] opacity-75 tabular-nums">({subj.totalTests})</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Chapter Filter Strip + Search / Go To Filter */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 xl:pb-0 dark-scroll min-w-0">
            <button
              type="button"
              onClick={() =>
                onSelectTreeNode({
                  subject: selectedSubject,
                  chapter: 'All',
                  testId: null,
                })
              }
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                selectedChapter === 'All' && !selectedTestId
                  ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white'
                  : 'bg-[var(--el-subtle)] border border-[var(--el-border)] text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
              }`}
            >
              All Chapters
            </button>
            {chapterTabs.map((chap) => {
              const active = selectedChapter === chap.name;
              return (
                <button
                  key={chap.name}
                  type="button"
                  onClick={() =>
                    onSelectTreeNode({
                      subject: selectedSubject,
                      chapter: chap.name,
                      testId: null,
                    })
                  }
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 tabular-nums transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white font-semibold'
                      : 'bg-[var(--el-subtle)] border border-[var(--el-border)] text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
                  }`}
                >
                  {chap.name}{' '}
                  <span className={active ? 'text-white/80' : 'text-[var(--el-text-muted)]'}>
                    ({chap.count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 text-[var(--el-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chapter or test..."
                aria-label="Search mock tests"
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 bg-[var(--el-input)] border border-[var(--el-border-input)] rounded-lg text-base sm:text-xs text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
              />
            </div>

            <div className="relative shrink-0">
              <select
                aria-label="Filter by completion status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as AttemptStatusFilter)}
                className="appearance-none min-h-[38px] pl-3.5 pr-8 py-1.5 rounded-lg bg-[var(--el-accent-soft-bg)] border border-[var(--el-accent-soft-border)] text-xs font-semibold text-[var(--el-accent-soft-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] cursor-pointer"
              >
                <option value="all">Go to: All</option>
                <option value="attempted">Attempted</option>
                <option value="unattempted">Not Started</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--el-accent-text)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Test Rows Area */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="bg-[var(--el-card)] border border-[var(--el-border-card)] rounded-xl px-5 py-4 animate-pulse flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 flex-1">
                  <div className="w-11 h-11 rounded-xl bg-[var(--el-subtle)] shrink-0" />
                  <div className="space-y-2 flex-1 max-w-sm">
                    <div className="h-4 w-2/3 bg-[var(--el-subtle)] rounded" />
                    <div className="h-3 w-full bg-[var(--el-subtle)] rounded" />
                  </div>
                </div>
                <div className="h-10 w-28 bg-[var(--el-subtle)] rounded-lg shrink-0" />
              </div>
            ))}
          </div>
        ) : filteredTests.length === 0 ? (
          <div className="bg-[var(--el-card)] border border-[var(--el-border-card)] rounded-xl p-10 text-center my-auto">
            <FileText className="w-10 h-10 text-[var(--el-text-muted)] mx-auto mb-3" />
            <h2 className="font-display text-lg font-semibold text-[var(--el-text)]">
              {tests.length === 0 ? 'No mock tests published yet' : 'No matching tests found'}
            </h2>
            <p className="text-sm text-[var(--el-text-sec)] mt-1.5 max-w-md mx-auto leading-relaxed">
              {tests.length === 0
                ? isAdmin
                  ? 'Upload a question paper image or chapter PDF in Admin Studio to digitize MCQs and publish them for students.'
                  : 'No mock tests have been published yet. Please check back soon.'
                : 'Try switching subject or chapter filters, or clearing your search.'}
            </p>
            {tests.length === 0 && isAdmin && (
              <button
                type="button"
                onClick={onGoToAdmin}
                className="mt-5 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-sm font-semibold transition-all cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Go to Admin Studio</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3 overflow-y-auto dark-scroll flex-1 pr-1">
            {filteredTests.map((test) => {
              const prevAttempt = latestAttemptByTestId.get(test.id);
              const chapterName = getTestChapter(test);
              const subjectName = getTestSubject(test);
              return (
                <article
                  key={test.id}
                  className="bg-[var(--el-card)] border border-[var(--el-border-card)] hover:border-[var(--el-active-border)]/70 hover:bg-[var(--el-card-hover)] rounded-xl px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[var(--el-accent-soft-bg)] border border-[var(--el-accent-soft-border)] flex items-center justify-center shrink-0 text-[var(--el-accent-text)]">
                      <FileText className="w-5 h-5" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--el-accent-text)] truncate mb-0.5">
                        <span>{subjectName}</span>
                        <span aria-hidden="true">&gt;</span>
                        <span>{chapterName}</span>
                      </div>
                      <h2 className="font-display text-base font-semibold text-[var(--el-text)] truncate">
                        {test.title}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--el-text-sec)] tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <ListChecks className="w-3.5 h-3.5 text-[var(--el-accent-text)] shrink-0" />
                          <span>{test.questionCount} Ques</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-[var(--el-accent-text)] shrink-0" />
                          <span>{test.totalMarks} Marks</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[var(--el-accent-text)] shrink-0" />
                          <span>{test.durationMinutes} Min</span>
                        </span>
                        {prevAttempt && (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{prevAttempt.percentage}%</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center flex-wrap sm:flex-nowrap gap-2.5 shrink-0">
                    {prevAttempt ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onStartTest(test)}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--el-active-border)]/70 bg-transparent hover:bg-[var(--el-active-bg)] text-xs sm:text-sm font-medium text-[var(--el-active-text)] whitespace-nowrap transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          <span>Reattempt</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onViewAttempt(prevAttempt, 'questions')}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--el-accent-soft-border)] bg-[var(--el-accent-soft-bg)] hover:brightness-95 text-xs sm:text-sm font-medium text-[var(--el-accent-soft-text)] whitespace-nowrap transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span>Solution</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onViewAttempt(prevAttempt, 'dashboard')}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-xs sm:text-sm font-semibold text-white whitespace-nowrap transition-all cursor-pointer"
                        >
                          <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                          <span>Analysis</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onStartTest(test)}
                        className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center px-5 py-2 rounded-lg bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] active:scale-[0.99] text-xs sm:text-sm font-semibold text-white whitespace-nowrap transition-all cursor-pointer"
                      >
                        <span>Start Now</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
