import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Layers,
  List,
  MinusCircle,
  RotateCcw,
  Search,
  Target,
  TrendingDown,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import type { MockTest, QuestionResponseRecord, TestAttempt } from '../types/exam';
import { formatDuration, formatTimestamp } from '../lib/grading';

export type ResultViewSection = 'dashboard' | 'questions';

interface ResultAnalyticsViewProps {
  attempt: TestAttempt;
  test?: MockTest;
  initialView?: ResultViewSection;
  onBack: () => void;
  onRetake?: (test: MockTest) => void;
}

type ReviewFilter = 'all' | 'wrong' | 'correct' | 'skipped' | 'marked';
type ReviewMode = 'focus' | 'list';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const ResultAnalyticsView: React.FC<ResultAnalyticsViewProps> = ({
  attempt,
  test,
  initialView = 'dashboard',
  onBack,
  onRetake,
}) => {
  const [activeView, setActiveView] = useState<ResultViewSection>(initialView);
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [reviewMode, setReviewMode] = useState<ReviewMode>('focus');
  const [focusedQuestionId, setFocusedQuestionId] = useState<string>(
    attempt.responses[0]?.questionId ?? '',
  );

  useEffect(() => {
    setActiveView(initialView);
  }, [attempt.id, initialView]);

  const reviewSectionRef = useRef<HTMLElement | null>(null);
  const listItemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const avgSecondsPerQ =
    attempt.totalQuestions > 0 ? Math.round(attempt.timeTakenSeconds / attempt.totalQuestions) : 0;
  const targetSecondsPerQ =
    attempt.totalQuestions > 0
      ? Math.round((attempt.durationMinutes * 60) / attempt.totalQuestions)
      : 60;

  const questionMap = useMemo(() => {
    const map = new Map<string, MockTest['questions'][number]>();
    if (test) {
      for (const q of test.questions) {
        map.set(q.id, q);
      }
    }
    return map;
  }, [test]);

  const { strongestTopic, weakestTopic } = useMemo(() => {
    if (!attempt.topicStats || attempt.topicStats.length === 0) {
      return { strongestTopic: null, weakestTopic: null };
    }
    const sorted = [...attempt.topicStats].sort((a, b) => b.accuracy - a.accuracy);
    return {
      strongestTopic: sorted[0],
      weakestTopic: sorted.length > 1 ? sorted[sorted.length - 1] : null,
    };
  }, [attempt.topicStats]);

  const slowestResponse = useMemo(() => {
    if (!attempt.responses || attempt.responses.length === 0) return null;
    return attempt.responses.reduce<QuestionResponseRecord | null>((slowest, curr) => {
      if (!slowest || curr.timeSpentSeconds > slowest.timeSpentSeconds) return curr;
      return slowest;
    }, null);
  }, [attempt.responses]);

  // Compute net score breakdown (positive earned vs negative deducted)
  const scoreBreakdown = useMemo(() => {
    const defaultPos = test?.marksPerQuestion ?? 0;
    const negPerWrong = test?.negativeMarks ?? 0;
    let positiveMarks = 0;
    let negativeDeducted = 0;

    if (test) {
      for (const r of attempt.responses) {
        const q = questionMap.get(r.questionId);
        const qMarks = q && Number.isFinite(q.marks) && q.marks > 0 ? q.marks : defaultPos;
        if (r.isCorrect) positiveMarks += qMarks;
        else if (!r.isSkipped) negativeDeducted += negPerWrong;
      }
    }

    return {
      hasBreakdown: Boolean(test),
      positiveMarks: Math.round(positiveMarks * 100) / 100,
      negativeDeducted: Math.round(negativeDeducted * 100) / 100,
      negPerWrong,
      defaultPos,
    };
  }, [attempt.responses, questionMap, test]);

  const verdict = useMemo(() => {
    const target = test?.passingScorePercent;
    if (typeof target === 'number' && target > 0) {
      if (attempt.percentage >= target) {
        return {
          label: `Target Met (${target}% goal)`,
          tone: 'emerald' as const,
          summary: 'You cleared the passing benchmark for this mock paper.',
        };
      }
      return {
        label: `Below Target (${target}% goal)`,
        tone: 'amber' as const,
        summary: `You need ${Math.max(1, Math.ceil(target - attempt.percentage))}% more to reach the passing target.`,
      };
    }

    if (attempt.percentage >= 80) {
      return {
        label: 'Strong Performance',
        tone: 'emerald' as const,
        summary: 'High accuracy and solid command across the paper.',
      };
    }
    if (attempt.percentage >= 50) {
      return {
        label: 'Steady Progress',
        tone: 'violet' as const,
        summary: 'Review your incorrect and skipped questions to push past 80%.',
      };
    }
    return {
      label: 'Needs Focused Revision',
      tone: 'amber' as const,
      summary: 'Focus on high-weightage weak topics below before retaking.',
    };
  }, [attempt.percentage, test?.passingScorePercent]);

  const filteredResponses = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return attempt.responses.filter((r) => {
      if (filter === 'wrong' && (r.isCorrect || r.isSkipped)) return false;
      if (filter === 'correct' && !r.isCorrect) return false;
      if (filter === 'skipped' && !r.isSkipped) return false;
      if (filter === 'marked' && !r.markedForReview) return false;

      const q = questionMap.get(r.questionId);
      const qTopic = (q?.topic || attempt.testSubject || 'General').trim();
      if (topicFilter !== 'all' && qTopic !== topicFilter) return false;

      if (query) {
        const haystack = [
          `q${r.questionNumber}`,
          q?.text ?? '',
          qTopic,
          r.explanation ?? '',
          ...(q?.options ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }, [attempt.responses, attempt.testSubject, filter, questionMap, searchQuery, topicFilter]);

  useEffect(() => {
    if (filteredResponses.length === 0) return;
    const stillVisible = filteredResponses.some((r) => r.questionId === focusedQuestionId);
    if (!stillVisible) {
      setFocusedQuestionId(filteredResponses[0].questionId);
    }
  }, [filteredResponses, focusedQuestionId]);

  const focusedIndex = useMemo(() => {
    if (filteredResponses.length === 0) return -1;
    const idx = filteredResponses.findIndex((r) => r.questionId === focusedQuestionId);
    return idx >= 0 ? idx : 0;
  }, [filteredResponses, focusedQuestionId]);

  const activeFocusedResponse =
    focusedIndex >= 0 ? filteredResponses[focusedIndex] : undefined;

  useEffect(() => {
    if (reviewMode !== 'focus' || filteredResponses.length <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'ArrowRight' && focusedIndex < filteredResponses.length - 1) {
        e.preventDefault();
        setFocusedQuestionId(filteredResponses[focusedIndex + 1].questionId);
      } else if (e.key === 'ArrowLeft' && focusedIndex > 0) {
        e.preventDefault();
        setFocusedQuestionId(filteredResponses[focusedIndex - 1].questionId);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filteredResponses, focusedIndex, reviewMode]);

  const scrollToReview = () => {
    requestAnimationFrame(() => {
      reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleJumpToQuestion = (questionId: string, resetFiltersIfHidden = false) => {
    if (resetFiltersIfHidden) {
      const inCurrent = filteredResponses.some((r) => r.questionId === questionId);
      if (!inCurrent) {
        setFilter('all');
        setTopicFilter('all');
        setSearchQuery('');
      }
    }
    setActiveView('questions');
    setFocusedQuestionId(questionId);
    if (reviewMode === 'list') {
      requestAnimationFrame(() => {
        listItemRefs.current[questionId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    } else {
      scrollToReview();
    }
  };

  const handleReviewMistakes = () => {
    setFilter('wrong');
    setTopicFilter('all');
    setSearchQuery('');
    setReviewMode('focus');
    setActiveView('questions');
    const firstWrong = attempt.responses.find((r) => !r.isCorrect && !r.isSkipped);
    if (firstWrong) {
      setFocusedQuestionId(firstWrong.questionId);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAllQuestionsReview = () => {
    setFilter('all');
    setTopicFilter('all');
    setSearchQuery('');
    setActiveView('questions');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTopicRowClick = (topic: string) => {
    setTopicFilter(topic);
    setFilter('all');
    setSearchQuery('');
    setActiveView('questions');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filterButtons: { id: ReviewFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: attempt.responses.length },
    { id: 'wrong', label: 'Incorrect', count: attempt.wrongCount },
    { id: 'correct', label: 'Correct', count: attempt.correctCount },
    { id: 'skipped', label: 'Skipped', count: attempt.skippedCount },
    {
      id: 'marked',
      label: 'Marked',
      count: attempt.responses.filter((r) => r.markedForReview).length,
    },
  ];

  // SVG Ring metrics
  const ringRadius = 54;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedPercent = Math.max(0, Math.min(100, attempt.percentage));
  const ringOffset = ringCircumference * (1 - clampedPercent / 100);
  const ringStrokeClass =
    verdict.tone === 'emerald'
      ? 'stroke-emerald-500'
      : verdict.tone === 'violet'
      ? 'stroke-[#7B6EF6]'
      : 'stroke-amber-400';
  const verdictTextClass =
    verdict.tone === 'emerald'
      ? 'text-emerald-700 dark:text-emerald-400'
      : verdict.tone === 'violet'
      ? 'text-[var(--el-accent-text)]'
      : 'text-amber-700 dark:text-amber-300';

  const totalQ = Math.max(1, attempt.totalQuestions);
  const correctPctBar = (attempt.correctCount / totalQ) * 100;
  const wrongPctBar = (attempt.wrongCount / totalQ) * 100;
  const skippedPctBar = (attempt.skippedCount / totalQ) * 100;

  const renderQuestionDetail = (resp: QuestionResponseRecord, compactTopDivider = false) => {
    const q = questionMap.get(resp.questionId);
    const qMarks = q && Number.isFinite(q.marks) && q.marks > 0 ? q.marks : scoreBreakdown.defaultPos;
    const marksDelta = !test
      ? null
      : resp.isCorrect
      ? `+${qMarks}`
      : resp.isSkipped
      ? '0'
      : scoreBreakdown.negPerWrong > 0
      ? `-${scoreBreakdown.negPerWrong}`
      : '0';

    const paceDelta = resp.timeSpentSeconds - targetSecondsPerQ;
    const isSlowQuestion = resp.timeSpentSeconds > targetSecondsPerQ * 1.4 && resp.timeSpentSeconds > 15;

    return (
      <div
        key={resp.questionId}
        ref={(el) => {
          listItemRefs.current[resp.questionId] = el;
        }}
        className={compactTopDivider ? 'py-6 first:pt-2 last:pb-2 space-y-4' : 'space-y-5'}
      >
        {/* Question Meta & Status Header */}
        <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-[var(--el-text-sec)] flex-wrap tabular-nums">
            <span className="font-mono text-sm font-bold text-[var(--el-text)]">
              Q{resp.questionNumber}
            </span>
            {q && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[var(--el-accent-text)]">{q.topic}</span>
                <span aria-hidden="true">·</span>
                <span>{q.difficulty}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className={isSlowQuestion ? 'text-amber-700 dark:text-amber-300 font-medium' : 'text-[var(--el-text-sec)]'}>
              {resp.timeSpentSeconds}s spent
              {isSlowQuestion && paceDelta > 0 ? ` (+${paceDelta}s vs avg)` : ''}
            </span>
            {resp.markedForReview && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
                  <Bookmark className="w-3.5 h-3.5 fill-amber-500 dark:fill-amber-400" />
                  Marked for Review
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 tabular-nums">
            {marksDelta !== null && (
              <span
                className={`font-mono text-xs font-semibold ${
                  resp.isCorrect
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : resp.isSkipped
                    ? 'text-[var(--el-text-muted)]'
                    : scoreBreakdown.negPerWrong > 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-[var(--el-text-sec)]'
                }`}
              >
                {marksDelta} marks
              </span>
            )}
            {resp.isCorrect ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Correct
              </span>
            ) : resp.isSkipped ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <MinusCircle className="w-4 h-4 shrink-0" />
                Skipped
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                <XCircle className="w-4 h-4 shrink-0" />
                Incorrect
              </span>
            )}
          </div>
        </div>

        {/* Question Stem */}
        {q ? (
          <p className="text-base sm:text-lg font-medium text-[var(--el-text)] leading-relaxed whitespace-pre-wrap">
            {q.text}
          </p>
        ) : (
          <p className="text-sm text-[var(--el-text-muted)]">
            Original question text unavailable for this archived attempt.
          </p>
        )}

        {/* Answer Options Comparison */}
        {q ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {q.options.map((opt, idx) => {
              const isCorrectOpt = idx === resp.correctIndex;
              const isSelectedOpt = idx === resp.selectedIndex;

              let containerClass = 'border-[var(--el-border-card)] bg-[var(--el-card)] text-[var(--el-text)]';
              let letterClass = 'bg-[var(--el-subtle)] text-[var(--el-text-sec)]';
              let statusText = '';
              let statusTone = '';

              if (isCorrectOpt && isSelectedOpt) {
                containerClass = 'border-emerald-500/50 bg-emerald-500/12 text-emerald-950 dark:text-emerald-100 font-medium';
                letterClass = 'bg-emerald-600 dark:bg-emerald-500 text-white';
                statusText = 'Your Pick · Correct';
                statusTone = 'text-emerald-700 dark:text-emerald-300';
              } else if (isCorrectOpt) {
                containerClass = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100 font-medium';
                letterClass = 'bg-emerald-600 dark:bg-emerald-500 text-white';
                statusText = 'Correct Answer';
                statusTone = 'text-emerald-700 dark:text-emerald-300';
              } else if (isSelectedOpt) {
                containerClass = 'border-rose-500/50 bg-rose-500/12 text-rose-950 dark:text-rose-100';
                letterClass = 'bg-rose-600 dark:bg-rose-500 text-white';
                statusText = 'Your Pick · Wrong';
                statusTone = 'text-rose-700 dark:text-rose-300';
              }

              return (
                <div
                  key={idx}
                  className={`p-3.5 rounded-xl border text-sm flex items-start justify-between gap-3 ${containerClass}`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${letterClass}`}
                    >
                      {OPTION_LETTERS[idx]}
                    </span>
                    <span className="leading-relaxed break-words">{opt}</span>
                  </div>

                  {statusText && (
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap shrink-0 pt-1 ${statusTone}`}
                    >
                      {isCorrectOpt ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {statusText}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-[var(--el-subtle)] border border-[var(--el-border-card)] text-sm text-[var(--el-text-sec)] tabular-nums">
            Your Answer:{' '}
            <span className="font-mono font-semibold text-[var(--el-text)]">
              {resp.selectedIndex >= 0 ? OPTION_LETTERS[resp.selectedIndex] : 'Skipped'}
            </span>{' '}
            <span aria-hidden="true">·</span> Official Key:{' '}
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              {OPTION_LETTERS[resp.correctIndex]}
            </span>
          </div>
        )}

        {/* Explanation Block */}
        {resp.explanation ? (
          <div className="p-4 rounded-xl bg-[var(--el-subtle)] border border-[var(--el-border-card)] flex items-start gap-3">
            <BookOpen className="w-4 h-4 text-[var(--el-accent-text)] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[var(--el-text-sec)] leading-relaxed space-y-1">
              <div className="font-semibold text-[var(--el-text)]">Solution &amp; Concept Note</div>
              <p className="whitespace-pre-wrap">{resp.explanation}</p>
            </div>
          </div>
        ) : (
          <div className="text-xs text-[var(--el-text-muted)] italic">
            No written explanation provided for this question.
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 md:py-10 space-y-6">
      {/* Top Navigation & Primary Contextual Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 px-3 -ml-3 rounded-xl text-sm font-medium text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeView === 'dashboard' ? (
            <button
              type="button"
              onClick={attempt.wrongCount > 0 ? handleReviewMistakes : handleOpenAllQuestionsReview}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-sm font-semibold text-white whitespace-nowrap transition-all cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>
                {attempt.wrongCount > 0
                  ? `Review Mistakes (${attempt.wrongCount})`
                  : `Review Solutions (${attempt.totalQuestions})`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveView('dashboard')}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-sm font-semibold text-white whitespace-nowrap transition-all cursor-pointer"
            >
              <BarChart3 className="w-4 h-4" />
              <span>View Analysis</span>
            </button>
          )}

          {test && onRetake && (
            <button
              type="button"
              onClick={() => onRetake(test)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#5B4EE6]/50 dark:border-[#4E479E] bg-transparent hover:bg-[var(--el-active-bg)] text-sm font-medium text-[var(--el-active-text)] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reattempt</span>
            </button>
          )}
        </div>
      </div>

      {/* Separated Workspace Switcher Header */}
      <div className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[var(--el-text-sec)] flex-wrap">
            <span className="font-semibold text-[var(--el-accent-text)]">{attempt.testSubject}</span>
            <span aria-hidden="true">·</span>
            <span>{formatTimestamp(attempt.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${verdictTextClass}`}>{verdict.label}</span>
          </div>
          <h1 className="mt-1 font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--el-text)] truncate">
            {attempt.testTitle}
          </h1>
        </div>

        <div
          className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-[var(--el-subtle)] border border-[var(--el-border)] rounded-xl w-full sm:w-auto shrink-0"
          role="tablist"
          aria-label="Result sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'dashboard'}
            onClick={() => setActiveView('dashboard')}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
              activeView === 'dashboard'
                ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white'
                : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span>Analysis</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'questions'}
            onClick={() => setActiveView('questions')}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap tabular-nums transition-all cursor-pointer ${
              activeView === 'questions'
                ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white'
                : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Solutions ({attempt.responses.length})</span>
          </button>
        </div>
      </div>

      {activeView === 'dashboard' ? (
        <>
          {/* Hero Performance Scorecard */}
          <section className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* Left: Candidate Summary & Outcome Proportion Bar */}
              <div className="lg:col-span-8 space-y-4">
                <div className="space-y-1">
                  <div className="text-xs font-medium text-[var(--el-text-sec)]">
                    Candidate: <span className="text-[var(--el-text)] font-semibold">{attempt.studentName}</span>
                  </div>
                  <p className="text-sm sm:text-base text-[var(--el-text-sec)] leading-relaxed">
                    {verdict.summary}
                  </p>
                </div>

                {/* Visual Proportion Bar (Correct / Incorrect / Skipped) */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs text-[var(--el-text-sec)] flex-wrap gap-2 tabular-nums">
                    <span className="font-medium text-[var(--el-text)]">
                      Attempt Distribution ({attempt.totalQuestions} questions)
                    </span>
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                        <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
                        {attempt.correctCount} Correct
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-400 font-medium">
                        <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" aria-hidden="true" />
                        {attempt.wrongCount} Incorrect
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-medium">
                        <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" aria-hidden="true" />
                        {attempt.skippedCount} Skipped
                      </span>
                    </div>
                  </div>

                  <div
                    className="h-3 w-full bg-[var(--el-subtle)] rounded-full overflow-hidden flex"
                    role="img"
                    aria-label={`${attempt.correctCount} correct, ${attempt.wrongCount} incorrect, ${attempt.skippedCount} skipped`}
                  >
                    {correctPctBar > 0 && (
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${correctPctBar}%` }}
                      />
                    )}
                    {wrongPctBar > 0 && (
                      <div
                        className="h-full bg-rose-500 transition-all duration-300"
                        style={{ width: `${wrongPctBar}%` }}
                      />
                    )}
                    {skippedPctBar > 0 && (
                      <div
                        className="h-full bg-amber-400 transition-all duration-300"
                        style={{ width: `${skippedPctBar}%` }}
                      />
                    )}
                  </div>

                  {scoreBreakdown.hasBreakdown && (
                    <div className="text-xs text-[var(--el-text-sec)] flex items-center gap-2 flex-wrap tabular-nums pt-0.5">
                      <span>Scoring Breakdown:</span>
                      <span className="font-mono font-medium text-emerald-700 dark:text-emerald-400">
                        +{scoreBreakdown.positiveMarks} gained
                      </span>
                      {scoreBreakdown.negPerWrong > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-medium text-rose-700 dark:text-rose-400">
                            -{scoreBreakdown.negativeDeducted} negative penalty ({scoreBreakdown.negPerWrong}/wrong)
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-[var(--el-text)]">
                        Net {attempt.score} / {attempt.totalMarks}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Circular Percentage Gauge + Final Score */}
              <div className="lg:col-span-4 flex flex-col min-[360px]:flex-row items-center justify-center lg:justify-end gap-4 sm:gap-5 pt-2 lg:pt-0">
                <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                  <svg
                    className="w-32 h-32 -rotate-90"
                    viewBox="0 0 128 128"
                    aria-hidden="true"
                  >
                    <circle
                      cx="64"
                      cy="64"
                      r={ringRadius}
                      fill="none"
                      strokeWidth="10"
                      className="stroke-slate-200 dark:stroke-[#1E1E30]"
                    />
                    <circle
                      cx="64"
                      cy="64"
                      r={ringRadius}
                      fill="none"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className={`${ringStrokeClass} transition-all duration-500`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
                    <span className="font-mono text-2xl font-bold text-[var(--el-text)]">
                      {attempt.percentage}%
                    </span>
                    <span className="text-[11px] font-medium text-[var(--el-text-muted)]">Overall</span>
                  </div>
                </div>

                <div className="space-y-2 tabular-nums">
                  <div>
                    <div className="text-xs text-[var(--el-text-sec)]">Final Score</div>
                    <div className="font-mono text-2xl sm:text-3xl font-bold text-[var(--el-text)]">
                      {attempt.score}
                      <span className="text-sm font-normal text-[var(--el-text-muted)]"> / {attempt.totalMarks}</span>
                    </div>
                  </div>
                  <div className="text-xs text-[var(--el-text-sec)] space-y-0.5">
                    <div>
                      Accuracy:{' '}
                      <span className="font-mono font-semibold text-[var(--el-text)]">{attempt.accuracy}%</span>
                    </div>
                    <div>
                      Pace:{' '}
                      <span className="font-mono font-semibold text-[var(--el-text)]">{avgSecondsPerQ}s/Q</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Column Metric Strip with Hairline Dividers */}
            <div className="pt-5 border-t border-[var(--el-border)] grid grid-cols-2 lg:grid-cols-4 gap-5 tabular-nums">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Correct</span>
                </div>
                <div className="font-mono text-2xl font-bold text-[var(--el-text)]">
                  {attempt.correctCount}
                  <span className="text-sm font-normal text-[var(--el-text-muted)]"> / {attempt.totalQuestions}</span>
                </div>
                <div className="text-xs text-[var(--el-text-muted)]">
                  {Math.round(correctPctBar)}% of total paper
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>Incorrect &amp; Skipped</span>
                </div>
                <div className="font-mono text-2xl font-bold text-[var(--el-text)]">
                  {attempt.wrongCount}
                  <span className="text-sm font-normal text-[var(--el-text-muted)]"> · {attempt.skippedCount} skipped</span>
                </div>
                <div className="text-xs text-[var(--el-text-muted)]">
                  {attempt.wrongCount > 0 ? 'Tap Review Mistakes to inspect' : 'Zero wrong answers'}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--el-accent-text)]">
                  <Target className="w-4 h-4 shrink-0" />
                  <span>Attempt Accuracy</span>
                </div>
                <div className="font-mono text-2xl font-bold text-[var(--el-text)]">
                  {attempt.accuracy}%
                </div>
                <div className="text-xs text-[var(--el-text-muted)]">
                  On {attempt.correctCount + attempt.wrongCount} attempted items
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--el-text-sec)]">
                  <Clock className="w-4 h-4 text-[var(--el-accent-text)] shrink-0" />
                  <span>Time &amp; Pace</span>
                </div>
                <div className="font-mono text-2xl font-bold text-[var(--el-text)]">
                  {formatDuration(attempt.timeTakenSeconds)}
                </div>
                <div className="text-xs text-[var(--el-text-muted)]">
                  {avgSecondsPerQ}s/Q vs {targetSecondsPerQ}s target
                </div>
              </div>
            </div>
          </section>

          {/* Topic-Wise Mastery & Difficulty / Insights */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Interactive Topic Mastery */}
            <div className="lg:col-span-7 bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-6 space-y-4">
              <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--el-text)]">
                    Topic-Wise Mastery
                  </h2>
                  <p className="text-xs text-[var(--el-text-sec)] mt-0.5">
                    Click any topic below to filter Solutions directly to that subject area
                  </p>
                </div>
                {topicFilter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => setTopicFilter('all')}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--el-accent-soft-bg)] border border-[var(--el-accent-soft-border)] text-[var(--el-accent-soft-text)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <span>Filtered: {topicFilter}</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : strongestTopic ? (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                    <TrendingUp className="w-3.5 h-3.5" />
                    Top: {strongestTopic.topic}
                  </span>
                ) : null}
              </div>

              <div className="divide-y divide-[var(--el-border)]">
                {attempt.topicStats.map((topic) => {
                  const isStrong = topic.accuracy >= 75;
                  const isWeak = topic.accuracy < 50;
                  const isSelected = topicFilter === topic.topic;

                  return (
                    <button
                      key={topic.topic}
                      type="button"
                      onClick={() => handleTopicRowClick(topic.topic)}
                      className={`w-full text-left py-3.5 px-3 -mx-3 rounded-xl transition-colors cursor-pointer space-y-2 ${
                        isSelected ? 'bg-[var(--el-active-bg)]' : 'hover:bg-[var(--el-subtle)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 text-sm tabular-nums">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-[var(--el-text)] truncate">{topic.topic}</span>
                          <span
                            className={`text-xs font-medium ${
                              isStrong
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : isWeak
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-[var(--el-accent-text)]'
                            }`}
                          >
                            {isStrong ? 'Strong' : isWeak ? 'Needs Review' : 'Developing'}
                          </span>
                        </div>
                        <div className="font-mono text-xs text-[var(--el-text-sec)] shrink-0">
                          {topic.correct}/{topic.total} ({topic.accuracy}%)
                        </div>
                      </div>
                      <div className="h-2 bg-[var(--el-subtle)] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isStrong ? 'bg-emerald-500' : isWeak ? 'bg-rose-500' : 'bg-[#7B6EF6]'
                          }`}
                          style={{ width: `${Math.max(4, topic.accuracy)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Difficulty Breakdown & Actionable Insights */}
            <div className="lg:col-span-5 bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-6 flex flex-col justify-between space-y-6">
              <div>
                <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--el-text)]">
                  Difficulty &amp; Speed Insights
                </h2>
                <p className="text-xs text-[var(--el-text-sec)] mt-0.5 mb-4">
                  How accuracy shifts across question difficulty and pacing
                </p>

                <div className="divide-y divide-[var(--el-border)]">
                  {attempt.difficultyStats.map((d) => {
                    const dTotal = Math.max(1, d.total);
                    return (
                      <div key={d.difficulty} className="py-3.5 space-y-2 tabular-nums">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <span className="text-sm font-semibold text-[var(--el-text)]">{d.difficulty}</span>
                            <span className="text-xs text-[var(--el-text-sec)] ml-2">
                              {d.correct}✓ · {d.wrong}✕ · {d.skipped} skipped
                            </span>
                          </div>
                          <span className="font-mono text-sm font-bold text-[var(--el-text)]">
                            {d.accuracy}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[var(--el-subtle)] rounded-full overflow-hidden flex">
                          {d.correct > 0 && (
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${(d.correct / dTotal) * 100}%` }}
                            />
                          )}
                          {d.wrong > 0 && (
                            <div
                              className="h-full bg-rose-500"
                              style={{ width: `${(d.wrong / dTotal) * 100}%` }}
                            />
                          )}
                          {d.skipped > 0 && (
                            <div
                              className="h-full bg-amber-400"
                              style={{ width: `${(d.skipped / dTotal) * 100}%` }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Actionable Focus Callouts */}
              <div className="pt-4 border-t border-[var(--el-border)] space-y-3 text-xs sm:text-sm text-[var(--el-text-sec)] tabular-nums">
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[var(--el-accent-text)] shrink-0 mt-0.5" />
                  <p>
                    Pace:{' '}
                    <span className="font-mono font-semibold text-[var(--el-text)]">{avgSecondsPerQ}s/Q</span>{' '}
                    ({avgSecondsPerQ <= targetSecondsPerQ ? 'within' : 'above'} the{' '}
                    <span className="font-mono font-semibold text-[var(--el-text)]">{targetSecondsPerQ}s</span>{' '}
                    target per question).
                  </p>
                </div>

                {weakestTopic && weakestTopic.accuracy < 75 && (
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5">
                      <TrendingDown className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <p>
                        Priority revision:{' '}
                        <span className="font-semibold text-[var(--el-text)]">{weakestTopic.topic}</span> (
                        {weakestTopic.accuracy}% accuracy).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTopicRowClick(weakestTopic.topic)}
                      className="text-xs font-semibold text-[var(--el-accent-text)] hover:text-[var(--el-text)] whitespace-nowrap cursor-pointer shrink-0"
                    >
                      Filter →
                    </button>
                  </div>
                )}

                {slowestResponse && slowestResponse.timeSpentSeconds > 0 && (
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5">
                      <Target className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
                      <p>
                        Slowest question:{' '}
                        <span className="font-mono font-semibold text-[var(--el-text)]">
                          Q{slowestResponse.questionNumber}
                        </span>{' '}
                        ({slowestResponse.timeSpentSeconds}s spent).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJumpToQuestion(slowestResponse.questionId, true)}
                      className="text-xs font-semibold text-[var(--el-accent-text)] hover:text-[var(--el-text)] whitespace-nowrap cursor-pointer shrink-0"
                    >
                      Inspect →
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      ) : (
        /* Dedicated Question-by-Question Solution Review View */
        <section
          ref={reviewSectionRef}
          className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-5 sm:p-8 space-y-6"
        >
          {/* Compact Score Strip for Context */}
          <div className="pb-4 border-b border-[var(--el-border)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--el-text-sec)] tabular-nums">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Score:{' '}
                <span className="font-mono font-bold text-[var(--el-text)]">
                  {attempt.score}/{attempt.totalMarks} ({attempt.percentage}%)
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{attempt.correctCount} Correct</span>
              <span aria-hidden="true">·</span>
              <span className="text-rose-700 dark:text-rose-400 font-semibold">{attempt.wrongCount} Incorrect</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 dark:text-amber-300 font-semibold">{attempt.skippedCount} Skipped</span>
              <span aria-hidden="true">·</span>
              <span>Accuracy {attempt.accuracy}%</span>
            </div>
            <span className="text-[var(--el-text-sec)]">
              Candidate: <span className="font-medium text-[var(--el-text)]">{attempt.studentName}</span>
            </span>
          </div>

          {/* Header + View Mode Toggle */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--el-text)]">
                Interactive Solution Review
              </h2>
              <p className="text-xs text-[var(--el-text-sec)] mt-0.5">
                Jump directly to any question, focus one problem at a time, or browse the full answer sheet
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-[var(--el-subtle)] border border-[var(--el-border)] rounded-xl self-start">
              <button
                type="button"
                onClick={() => setReviewMode('focus')}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  reviewMode === 'focus'
                    ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white'
                    : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Focus Stepper</span>
              </button>
              <button
                type="button"
                onClick={() => setReviewMode('list')}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  reviewMode === 'list'
                    ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white'
                    : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Full List</span>
              </button>
            </div>
          </div>

          {/* Quick-Jump Question Map */}
          <div className="space-y-2.5 pt-1 pb-4 border-b border-[var(--el-border)]">
            <div className="flex items-center justify-between text-xs text-[var(--el-text-sec)] flex-wrap gap-2">
              <span className="font-medium text-[var(--el-text)]">Question Map (click any number to jump)</span>
              <span>
                Showing{' '}
                <span className="font-mono font-semibold text-[var(--el-text)]">
                  {filteredResponses.length}
                </span>{' '}
                of{' '}
                <span className="font-mono font-semibold text-[var(--el-text)]">
                  {attempt.responses.length}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap gap-2 tabular-nums">
              {attempt.responses.map((r) => {
                const isInFiltered = filteredResponses.some((f) => f.questionId === r.questionId);
                const isActive =
                  reviewMode === 'focus' && activeFocusedResponse?.questionId === r.questionId;

                let tileClass =
                  'border-amber-500/40 bg-amber-500/12 text-amber-900 dark:text-amber-200 hover:bg-amber-500/20';
                if (r.isCorrect) {
                  tileClass =
                    'border-emerald-500/40 bg-emerald-500/12 text-emerald-900 dark:text-emerald-300 hover:bg-emerald-500/20';
                } else if (!r.isSkipped) {
                  tileClass = 'border-rose-500/40 bg-rose-500/12 text-rose-900 dark:text-rose-300 hover:bg-rose-500/20';
                }

                return (
                  <button
                    key={r.questionId}
                    type="button"
                    onClick={() => handleJumpToQuestion(r.questionId, true)}
                    title={`Q${r.questionNumber} · ${
                      r.isCorrect ? 'Correct' : r.isSkipped ? 'Skipped' : 'Incorrect'
                    } (${r.timeSpentSeconds}s)`}
                    className={`relative min-w-[44px] min-h-[44px] px-2.5 rounded-xl border font-mono text-xs font-semibold transition-all cursor-pointer flex items-center justify-center ${tileClass} ${
                      isActive ? 'ring-2 ring-[#7B6EF6] ring-offset-1 ring-offset-[var(--el-ring-offset)]' : ''
                    } ${!isInFiltered ? 'opacity-40' : ''}`}
                  >
                    {r.questionNumber}
                    {r.markedForReview && (
                      <span
                        className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border border-[var(--el-ring-offset)]"
                        aria-label="Marked for review"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filter Bar: Status Tabs + Topic Dropdown + Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-[var(--el-subtle)] border border-[var(--el-border)] rounded-xl overflow-x-auto max-w-full dark-scroll">
              {filterButtons.map((btn) => {
                const active = filter === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setFilter(btn.id)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 tabular-nums transition-all cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white font-semibold'
                        : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
                    }`}
                  >
                    {btn.label} ({btn.count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              {attempt.topicStats.length > 1 && (
                <div className="relative flex items-center min-w-0">
                  <Filter className="w-3.5 h-3.5 text-[var(--el-text-muted)] absolute left-3 pointer-events-none" />
                  <select
                    aria-label="Filter by topic"
                    value={topicFilter}
                    onChange={(e) => setTopicFilter(e.target.value)}
                    className="w-full sm:w-auto max-w-full min-h-[44px] pl-8 pr-8 py-1.5 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-xs font-medium text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] cursor-pointer"
                  >
                    <option value="all">All Topics ({attempt.topicStats.length})</option>
                    {attempt.topicStats.map((t) => (
                      <option key={t.topic} value={t.topic}>
                        {t.topic} ({t.accuracy}%)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-[var(--el-text-muted)] absolute left-3 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search question or solution..."
                  aria-label="Search question or solution"
                  className="min-h-[44px] w-full sm:w-56 pl-8 pr-3 py-1.5 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-xs text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                />
              </div>
            </div>
          </div>

          {/* Review Content Area */}
          {filteredResponses.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-[var(--el-text-sec)]">
                No questions match your current status, topic, or search filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setTopicFilter('all');
                  setSearchQuery('');
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-xs font-semibold text-[var(--el-text)] cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : reviewMode === 'focus' && activeFocusedResponse ? (
            <div className="space-y-6">
              {/* Stepper Header */}
              <div className="flex items-center justify-between gap-3 py-2.5 px-4 rounded-xl bg-[var(--el-subtle)] border border-[var(--el-border-card)] tabular-nums">
                <span className="text-xs font-medium text-[var(--el-text-sec)]">
                  Reviewing{' '}
                  <span className="font-mono font-bold text-[var(--el-text)]">
                    {focusedIndex + 1}
                  </span>{' '}
                  of{' '}
                  <span className="font-mono font-bold text-[var(--el-text)]">
                    {filteredResponses.length}
                  </span>{' '}
                  matching questions
                </span>
                <span className="hidden sm:inline text-[11px] text-[var(--el-text-muted)]">
                  Tip: Use Left / Right arrow keys to step
                </span>
              </div>

              {renderQuestionDetail(activeFocusedResponse, false)}

              {/* Stepper Footer Controls */}
              <div className="pt-4 border-t border-[var(--el-border)] flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={focusedIndex <= 0}
                  onClick={() => {
                    if (focusedIndex > 0) {
                      setFocusedQuestionId(filteredResponses[focusedIndex - 1].questionId);
                    }
                  }}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium text-[var(--el-text)] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  disabled={focusedIndex >= filteredResponses.length - 1}
                  onClick={() => {
                    if (focusedIndex < filteredResponses.length - 1) {
                      setFocusedQuestionId(filteredResponses[focusedIndex + 1].questionId);
                    }
                  }}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold text-white transition-all cursor-pointer"
                >
                  <span>Next Question</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[var(--el-border)]">
              {filteredResponses.map((resp) => renderQuestionDetail(resp, true))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
