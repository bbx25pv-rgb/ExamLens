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
  Sparkles,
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
        tone: 'blue' as const,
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

  // Keep focusedQuestionId valid when filters change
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

  // Keyboard arrow navigation in Focus Mode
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
      ? 'stroke-emerald-600'
      : verdict.tone === 'blue'
      ? 'stroke-blue-600'
      : 'stroke-amber-500';
  const verdictTextClass =
    verdict.tone === 'emerald'
      ? 'text-emerald-700'
      : verdict.tone === 'blue'
      ? 'text-blue-700'
      : 'text-amber-700';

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
          <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap tabular-nums">
            <span className="font-mono text-sm font-bold text-slate-900">
              Q{resp.questionNumber}
            </span>
            {q && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-700">{q.topic}</span>
                <span aria-hidden="true">·</span>
                <span>{q.difficulty}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className={isSlowQuestion ? 'text-amber-700 font-medium' : 'text-slate-600'}>
              {resp.timeSpentSeconds}s spent
              {isSlowQuestion && paceDelta > 0 ? ` (+${paceDelta}s vs avg)` : ''}
            </span>
            {resp.markedForReview && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                  <Bookmark className="w-3.5 h-3.5 fill-amber-500" />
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
                    ? 'text-emerald-700'
                    : resp.isSkipped
                    ? 'text-slate-500'
                    : scoreBreakdown.negPerWrong > 0
                    ? 'text-red-700'
                    : 'text-slate-600'
                }`}
              >
                {marksDelta} marks
              </span>
            )}
            {resp.isCorrect ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Correct
              </span>
            ) : resp.isSkipped ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                <MinusCircle className="w-4 h-4 shrink-0" />
                Skipped
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                <XCircle className="w-4 h-4 shrink-0" />
                Incorrect
              </span>
            )}
          </div>
        </div>

        {/* Question Stem */}
        {q ? (
          <p className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed whitespace-pre-wrap">
            {q.text}
          </p>
        ) : (
          <p className="text-sm text-slate-500">
            Original question text unavailable for this archived attempt.
          </p>
        )}

        {/* Answer Options Comparison */}
        {q ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {q.options.map((opt, idx) => {
              const isCorrectOpt = idx === resp.correctIndex;
              const isSelectedOpt = idx === resp.selectedIndex;

              let containerClass = 'border-slate-200 bg-white text-slate-700';
              let letterClass = 'bg-slate-100 text-slate-700';
              let statusText = '';
              let statusTone = '';

              if (isCorrectOpt && isSelectedOpt) {
                containerClass = 'border-emerald-400 bg-emerald-50/75 text-emerald-950 font-medium';
                letterClass = 'bg-emerald-600 text-white';
                statusText = 'Your Pick · Correct';
                statusTone = 'text-emerald-800';
              } else if (isCorrectOpt) {
                containerClass = 'border-emerald-300 bg-emerald-50/60 text-emerald-950 font-medium';
                letterClass = 'bg-emerald-600 text-white';
                statusText = 'Correct Answer';
                statusTone = 'text-emerald-800';
              } else if (isSelectedOpt) {
                containerClass = 'border-red-300 bg-red-50/75 text-red-950';
                letterClass = 'bg-red-600 text-white';
                statusText = 'Your Pick · Wrong';
                statusTone = 'text-red-800';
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
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 tabular-nums">
            Your Answer:{' '}
            <span className="font-mono font-semibold text-slate-900">
              {resp.selectedIndex >= 0 ? OPTION_LETTERS[resp.selectedIndex] : 'Skipped'}
            </span>{' '}
            <span aria-hidden="true">·</span> Official Key:{' '}
            <span className="font-mono font-semibold text-emerald-700">
              {OPTION_LETTERS[resp.correctIndex]}
            </span>
          </div>
        )}

        {/* Explanation Block */}
        {resp.explanation ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
            <BookOpen className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-slate-700 leading-relaxed space-y-1">
              <div className="font-semibold text-slate-900">Solution & Concept Note</div>
              <p className="whitespace-pre-wrap">{resp.explanation}</p>
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-500 italic">
            No written explanation provided for this question.
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-10 space-y-6">
      {/* Top Navigation & Primary Contextual Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 px-3 -ml-3 rounded-xl text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeView === 'dashboard' ? (
            <button
              type="button"
              onClick={attempt.wrongCount > 0 ? handleReviewMistakes : handleOpenAllQuestionsReview}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              {attempt.wrongCount > 0 ? <Sparkles className="w-4 h-4" /> : <BookOpen className="w-4 h-4" />}
              <span>
                {attempt.wrongCount > 0
                  ? `Review Mistakes (${attempt.wrongCount})`
                  : `Review All Questions (${attempt.totalQuestions})`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveView('dashboard')}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-sm font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              <BarChart3 className="w-4 h-4" />
              <span>View Score Dashboard</span>
            </button>
          )}

          {test && onRetake && (
            <button
              type="button"
              onClick={() => onRetake(test)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retake Mock Test</span>
            </button>
          )}
        </div>
      </div>

      {/* Separated Workspace Switcher Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
            <span className="font-semibold text-blue-700">{attempt.testSubject}</span>
            <span aria-hidden="true">·</span>
            <span>{formatTimestamp(attempt.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${verdictTextClass}`}>{verdict.label}</span>
          </div>
          <h1 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900 truncate">
            {attempt.testTitle}
          </h1>
        </div>

        <div
          className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto shrink-0"
          role="tablist"
          aria-label="Result sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'dashboard'}
            onClick={() => setActiveView('dashboard')}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeView === 'dashboard'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span>Score Dashboard</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'questions'}
            onClick={() => setActiveView('questions')}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
              activeView === 'questions'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Review Questions ({attempt.responses.length})</span>
          </button>
        </div>
      </div>

      {activeView === 'dashboard' ? (
        <>
          {/* Hero Performance Scorecard */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Candidate Summary & Outcome Proportion Bar */}
          <div className="lg:col-span-8 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-slate-500">
                Candidate: <span className="text-slate-800 font-semibold">{attempt.studentName}</span>
              </div>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                {verdict.summary}
              </p>
            </div>

            {/* Visual Proportion Bar (Correct / Incorrect / Skipped) */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs text-slate-600 flex-wrap gap-2 tabular-nums">
                <span className="font-medium text-slate-800">
                  Attempt Distribution ({attempt.totalQuestions} questions)
                </span>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" aria-hidden="true" />
                    {attempt.correctCount} Correct
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                    <span className="w-2.5 h-2.5 rounded-sm bg-red-500" aria-hidden="true" />
                    {attempt.wrongCount} Incorrect
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" aria-hidden="true" />
                    {attempt.skippedCount} Skipped
                  </span>
                </div>
              </div>

              <div
                className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex"
                role="img"
                aria-label={`${attempt.correctCount} correct, ${attempt.wrongCount} incorrect, ${attempt.skippedCount} skipped`}
              >
                {correctPctBar > 0 && (
                  <div
                    className="h-full bg-emerald-600 transition-all duration-300"
                    style={{ width: `${correctPctBar}%` }}
                  />
                )}
                {wrongPctBar > 0 && (
                  <div
                    className="h-full bg-red-500 transition-all duration-300"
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
                <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap tabular-nums pt-0.5">
                  <span>Scoring Breakdown:</span>
                  <span className="font-mono font-medium text-emerald-700">
                    +{scoreBreakdown.positiveMarks} gained
                  </span>
                  {scoreBreakdown.negPerWrong > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium text-red-700">
                        -{scoreBreakdown.negativeDeducted} negative penalty ({scoreBreakdown.negPerWrong}/wrong)
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-slate-900">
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
                  className="stroke-slate-100"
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
                <span className="font-mono text-2xl font-bold text-slate-900">
                  {attempt.percentage}%
                </span>
                <span className="text-[11px] font-medium text-slate-500">Overall</span>
              </div>
            </div>

            <div className="space-y-2 tabular-nums">
              <div>
                <div className="text-xs text-slate-500">Final Score</div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-slate-900">
                  {attempt.score}
                  <span className="text-sm font-normal text-slate-500"> / {attempt.totalMarks}</span>
                </div>
              </div>
              <div className="text-xs text-slate-600 space-y-0.5">
                <div>
                  Accuracy:{' '}
                  <span className="font-mono font-semibold text-slate-900">{attempt.accuracy}%</span>
                </div>
                <div>
                  Pace:{' '}
                  <span className="font-mono font-semibold text-slate-900">{avgSecondsPerQ}s/Q</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column Metric Strip with Hairline Dividers */}
        <div className="pt-5 border-t border-slate-100 grid grid-cols-2 lg:grid-cols-4 gap-5 tabular-nums">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Correct</span>
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900">
              {attempt.correctCount}
              <span className="text-sm font-normal text-slate-500"> / {attempt.totalQuestions}</span>
            </div>
            <div className="text-xs text-slate-500">
              {Math.round(correctPctBar)}% of total paper
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-red-700">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>Incorrect & Skipped</span>
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900">
              {attempt.wrongCount}
              <span className="text-sm font-normal text-slate-500"> · {attempt.skippedCount} skipped</span>
            </div>
            <div className="text-xs text-slate-500">
              {attempt.wrongCount > 0 ? 'Tap Review Mistakes to inspect' : 'Zero wrong answers'}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-blue-700">
              <Target className="w-4 h-4 shrink-0" />
              <span>Attempt Accuracy</span>
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900">
              {attempt.accuracy}%
            </div>
            <div className="text-xs text-slate-500">
              On {attempt.correctCount + attempt.wrongCount} attempted items
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <Clock className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Time & Pace</span>
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900">
              {formatDuration(attempt.timeTakenSeconds)}
            </div>
            <div className="text-xs text-slate-500">
              {avgSecondsPerQ}s/Q vs {targetSecondsPerQ}s target
            </div>
          </div>
        </div>
      </section>

      {/* Topic-Wise Mastery & Difficulty / Insights */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive Topic Mastery */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Topic-Wise Mastery
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any topic below to filter the Question Review directly to that subject area
              </p>
            </div>
            {topicFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => setTopicFilter('all')}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 cursor-pointer"
              >
                <span>Filtered: {topicFilter}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            ) : strongestTopic ? (
              <span className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                Top: {strongestTopic.topic}
              </span>
            ) : null}
          </div>

          <div className="divide-y divide-slate-100">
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
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-sm tabular-nums">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-900 truncate">{topic.topic}</span>
                      <span
                        className={`text-xs font-medium ${
                          isStrong
                            ? 'text-emerald-700'
                            : isWeak
                            ? 'text-red-700'
                            : 'text-blue-700'
                        }`}
                      >
                        {isStrong ? 'Strong' : isWeak ? 'Needs Review' : 'Developing'}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-slate-700 shrink-0">
                      {topic.correct}/{topic.total} ({topic.accuracy}%)
                    </div>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isStrong ? 'bg-emerald-600' : isWeak ? 'bg-red-500' : 'bg-blue-600'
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
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Difficulty & Speed Insights
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              How accuracy shifts across question difficulty and pacing
            </p>

            <div className="divide-y divide-slate-100">
              {attempt.difficultyStats.map((d) => {
                const dTotal = Math.max(1, d.total);
                return (
                  <div key={d.difficulty} className="py-3.5 space-y-2 tabular-nums">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <span className="text-sm font-semibold text-slate-900">{d.difficulty}</span>
                        <span className="text-xs text-slate-500 ml-2">
                          {d.correct}✓ · {d.wrong}✕ · {d.skipped} skipped
                        </span>
                      </div>
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {d.accuracy}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                      {d.correct > 0 && (
                        <div
                          className="h-full bg-emerald-600"
                          style={{ width: `${(d.correct / dTotal) * 100}%` }}
                        />
                      )}
                      {d.wrong > 0 && (
                        <div
                          className="h-full bg-red-500"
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
          <div className="pt-4 border-t border-slate-100 space-y-3 text-xs sm:text-sm text-slate-700 tabular-nums">
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p>
                Pace:{' '}
                <span className="font-mono font-semibold text-slate-900">{avgSecondsPerQ}s/Q</span>{' '}
                ({avgSecondsPerQ <= targetSecondsPerQ ? 'within' : 'above'} the{' '}
                <span className="font-mono font-semibold text-slate-900">{targetSecondsPerQ}s</span>{' '}
                target per question).
              </p>
            </div>

            {weakestTopic && weakestTopic.accuracy < 75 && (
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <TrendingDown className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <p>
                    Priority revision:{' '}
                    <span className="font-semibold text-slate-900">{weakestTopic.topic}</span> (
                    {weakestTopic.accuracy}% accuracy).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleTopicRowClick(weakestTopic.topic)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap cursor-pointer shrink-0"
                >
                  Filter →
                </button>
              </div>
            )}

            {slowestResponse && slowestResponse.timeSpentSeconds > 0 && (
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <Target className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p>
                    Slowest question:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      Q{slowestResponse.questionNumber}
                    </span>{' '}
                    ({slowestResponse.timeSpentSeconds}s spent).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleJumpToQuestion(slowestResponse.questionId, true)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap cursor-pointer shrink-0"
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
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-6"
        >
          {/* Compact Score Strip for Context */}
          <div className="pb-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 tabular-nums">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Score:{' '}
                <span className="font-mono font-bold text-slate-900">
                  {attempt.score}/{attempt.totalMarks} ({attempt.percentage}%)
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 font-semibold">{attempt.correctCount} Correct</span>
              <span aria-hidden="true">·</span>
              <span className="text-red-700 font-semibold">{attempt.wrongCount} Incorrect</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 font-semibold">{attempt.skippedCount} Skipped</span>
              <span aria-hidden="true">·</span>
              <span>Accuracy {attempt.accuracy}%</span>
            </div>
            <span className="text-slate-500">
              Candidate: <span className="font-medium text-slate-800">{attempt.studentName}</span>
            </span>
          </div>
        {/* Header + View Mode Toggle */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Interactive Solution Review
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Jump directly to any question, focus one problem at a time, or browse the full answer sheet
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start">
            <button
              type="button"
              onClick={() => setReviewMode('focus')}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                reviewMode === 'focus'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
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
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Full List</span>
            </button>
          </div>
        </div>

        {/* Quick-Jump Question Map */}
        <div className="space-y-2.5 pt-1 pb-4 border-b border-slate-100">
          <div className="flex items-center justify-between text-xs text-slate-500 flex-wrap gap-2">
            <span className="font-medium text-slate-700">Question Map (click any number to jump)</span>
            <span>
              Showing{' '}
              <span className="font-mono font-semibold text-slate-900">
                {filteredResponses.length}
              </span>{' '}
              of{' '}
              <span className="font-mono font-semibold text-slate-900">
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
                'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100';
              if (r.isCorrect) {
                tileClass =
                  'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100';
              } else if (!r.isSkipped) {
                tileClass = 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100';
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
                    isActive ? 'ring-2 ring-blue-600 ring-offset-1' : ''
                  } ${!isInFiltered ? 'opacity-40' : ''}`}
                >
                  {r.questionNumber}
                  {r.markedForReview && (
                    <span
                      className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border border-white"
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
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto max-w-full">
            {filterButtons.map((btn) => {
              const active = filter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setFilter(btn.id)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors cursor-pointer ${
                    active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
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
                <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                <select
                  aria-label="Filter by topic"
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  className="w-full sm:w-auto max-w-full min-h-[44px] pl-8 pr-8 py-1.5 rounded-xl border border-slate-200 bg-white text-base sm:text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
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
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search question or solution..."
                aria-label="Search question or solution"
                className="min-h-[44px] w-full sm:w-56 pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-base sm:text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        </div>

        {/* Review Content Area */}
        {filteredResponses.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-sm text-slate-600">
              No questions match your current status, topic, or search filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setTopicFilter('all');
                setSearchQuery('');
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              Reset All Filters
            </button>
          </div>
        ) : reviewMode === 'focus' && activeFocusedResponse ? (
          <div className="space-y-6">
            {/* Stepper Header */}
            <div className="flex items-center justify-between gap-3 py-2.5 px-4 rounded-xl bg-slate-50 border border-slate-200 tabular-nums">
              <span className="text-xs font-medium text-slate-600">
                Reviewing{' '}
                <span className="font-mono font-bold text-slate-900">
                  {focusedIndex + 1}
                </span>{' '}
                of{' '}
                <span className="font-mono font-bold text-slate-900">
                  {filteredResponses.length}
                </span>{' '}
                matching questions
              </span>
              <span className="hidden sm:inline text-[11px] text-slate-500">
                Tip: Use Left / Right arrow keys to step
              </span>
            </div>

            {renderQuestionDetail(activeFocusedResponse, false)}

            {/* Stepper Footer Controls */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={focusedIndex <= 0}
                onClick={() => {
                  if (focusedIndex > 0) {
                    setFocusedQuestionId(filteredResponses[focusedIndex - 1].questionId);
                  }
                }}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium text-slate-800 cursor-pointer"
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
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold text-white cursor-pointer"
              >
                <span>Next Question</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredResponses.map((resp) => renderQuestionDetail(resp, true))}
          </div>
        )}
        </section>
      )}
    </div>
  );
};
