import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid,
  LogIn,
  Send,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { MockTest } from '../types/exam';
import { formatDuration } from '../lib/grading';

interface QuizRunnerViewProps {
  test: MockTest;
  user: User | null;
  submitting: boolean;
  submitError: string | null;
  onSignIn: () => Promise<User | null>;
  onSubmit: (payload: {
    selections: Record<string, number>;
    markedIds: Record<string, boolean>;
    questionTimes: Record<string, number>;
    totalTimeTakenSeconds: number;
  }) => Promise<void>;
  onExit: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const QuizRunnerView: React.FC<QuizRunnerViewProps> = ({
  test,
  user,
  submitting,
  submitError,
  onSignIn,
  onSubmit,
  onExit,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selections, setSelections] = useState<Record<string, number>>({});
  const [markedIds, setMarkedIds] = useState<Record<string, boolean>>({});
  const [questionTimes, setQuestionTimes] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(test.durationMinutes * 60);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const autoSubmittedRef = useRef(false);

  const isSignedIn = Boolean(user && user.emailVerified);

  const questions = useMemo(() => {
    const list = [...test.questions];
    if (test.shuffleQuestions) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
    }
    return list;
  }, [test.id, test.questions, test.shuffleQuestions]);

  const optionOrderByQId = useMemo(() => {
    const map: Record<string, number[]> = {};
    for (const q of questions) {
      const order = [0, 1, 2, 3];
      if (test.shuffleOptions) {
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [order[i], order[j]] = [order[j], order[i]];
        }
      }
      map[q.id] = order;
    }
    return map;
  }, [questions, test.shuffleOptions]);

  const currentQuestion = questions[currentIndex];

  useEffect(() => {
    if (!isSignedIn || !currentQuestion) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      const qId = questions[currentIndex]?.id;
      if (qId) {
        setQuestionTimes((prev) => ({
          ...prev,
          [qId]: (prev[qId] || 0) + 1,
        }));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [currentIndex, questions, isSignedIn, currentQuestion]);

  useEffect(() => {
    if (!isSignedIn || confirmOpen || paletteOpen || questions.length <= 1) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'ArrowRight') {
        setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isSignedIn, confirmOpen, paletteOpen, questions.length]);

  useEffect(() => {
    if (secondsLeft === 0 && !autoSubmittedRef.current && isSignedIn && !submitting) {
      autoSubmittedRef.current = true;
      void onSubmit({
        selections,
        markedIds,
        questionTimes,
        totalTimeTakenSeconds: elapsedSeconds,
      });
    }
  }, [secondsLeft, isSignedIn, submitting, selections, markedIds, questionTimes, elapsedSeconds, onSubmit]);

  const counts = useMemo(() => {
    let answered = 0;
    let marked = 0;
    for (const q of questions) {
      if (selections[q.id] !== undefined && selections[q.id] >= 0) answered += 1;
      if (markedIds[q.id]) marked += 1;
    }
    return {
      answered,
      marked,
      unanswered: questions.length - answered,
    };
  }, [questions, selections, markedIds]);

  const handleSelectOption = (optionIndex: number) => {
    if (!currentQuestion) return;
    setSelections((prev) => ({
      ...prev,
      [currentQuestion.id]: optionIndex,
    }));
  };

  const handleClearChoice = () => {
    if (!currentQuestion) return;
    setSelections((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
  };

  const handleToggleMark = () => {
    if (!currentQuestion) return;
    setMarkedIds((prev) => ({
      ...prev,
      [currentQuestion.id]: !prev[currentQuestion.id],
    }));
  };

  const handleConfirmSubmit = async () => {
    if (!user || !user.emailVerified) {
      const signedInUser = await onSignIn();
      if (!signedInUser || !signedInUser.emailVerified) return;
    }
    await onSubmit({
      selections,
      markedIds,
      questionTimes,
      totalTimeTakenSeconds: elapsedSeconds,
    });
  };

  const isLowTime = secondsLeft <= 120;
  const progressPct = questions.length > 0 ? Math.round((counts.answered / questions.length) * 100) : 0;

  if (!isSignedIn) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14">
        <div className="bg-[var(--el-panel)] border border-[var(--el-border-card)] rounded-2xl p-8 text-center">
          <LogIn className="w-10 h-10 text-[var(--el-accent-text)] mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold tracking-tight text-[var(--el-text)]">
            Sign In Required to Start Test
          </h2>
          <p className="mt-2 text-sm text-[var(--el-text-sec)] leading-relaxed">
            Please sign in with a verified account to attempt <span className="font-medium text-[var(--el-text)]">{test.title}</span> and save your instant analytics.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--el-border)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-sm font-medium text-[var(--el-text)] cursor-pointer"
            >
              Back to Tests
            </button>
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-sm font-semibold transition-all cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In / Sign Up</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="max-w-xl mx-auto p-6 text-center">
        <p className="text-[var(--el-text-sec)]">This test has no questions.</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white text-sm font-medium transition-all cursor-pointer"
        >
          Back to Tests
        </button>
      </div>
    );
  }

  const selectedOpt = selections[currentQuestion.id];
  const isMarked = Boolean(markedIds[currentQuestion.id]);

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] md:min-h-[100dvh] pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-10 bg-[var(--el-canvas)]">
      {/* Compact Sticky Quiz Status Bar */}
      <div className="sticky top-14 md:top-0 z-20 bg-[var(--el-sidebar)]/95 backdrop-blur-md border-b border-[var(--el-border)]">
        <div className="max-w-[1320px] mx-auto px-3 sm:px-6 min-h-[52px] py-1.5 flex items-center justify-between gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] inline-flex items-center gap-1 sm:gap-1.5 text-sm font-medium text-[var(--el-text-sec)] hover:text-[var(--el-text)] shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Exit</span>
          </button>

          <div className="min-w-0 text-center flex-1">
            <p className="text-xs sm:text-sm font-semibold text-[var(--el-text)] truncate max-w-[130px] min-[400px]:max-w-[200px] sm:max-w-md mx-auto">
              {test.title}
            </p>
            <p className="text-[11px] text-[var(--el-text-muted)] font-mono tabular-nums">
              Question {currentIndex + 1} of {questions.length}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-mono text-xs sm:text-sm font-semibold tabular-nums transition-colors ${
                isLowTime
                  ? 'bg-rose-600 text-white'
                  : 'bg-[var(--el-subtle)] border border-[var(--el-border)] text-[var(--el-text)]'
              }`}
              aria-label="Time remaining"
            >
              <Clock className="w-3.5 h-3.5 text-[var(--el-accent-text)]" />
              <span>{formatDuration(secondsLeft)}</span>
            </div>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open question palette"
              className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-[var(--el-border)] bg-[var(--el-subtle)] text-[var(--el-text-sec)] hover:text-[var(--el-text)] cursor-pointer"
            >
              <Grid className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="hidden md:inline-flex min-h-[40px] items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit Test</span>
            </button>
          </div>
        </div>

        {/* Hairline Progress Bar */}
        <div className="h-1 bg-[var(--el-subtle)] w-full">
          <div
            className="h-full bg-gradient-to-r from-[#7D70F8] to-[#9B91FF] transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-5 md:pt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Question Card */}
        <div className="lg:col-span-8 bg-[var(--el-panel)] border border-[var(--el-border-card)] rounded-2xl p-5 sm:p-8">
          <div className="flex items-center justify-between gap-4 flex-wrap pb-4 border-b border-[var(--el-border)]">
            <div className="flex items-center gap-2 text-xs text-[var(--el-text-sec)] tabular-nums flex-wrap">
              <span className="font-mono font-bold text-[var(--el-text)]">Q{currentQuestion.number}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[var(--el-accent-text)]">{currentQuestion.topic}</span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span>+{currentQuestion.marks || test.marksPerQuestion} Marks</span>
            </div>

            {isMarked && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                <Bookmark className="w-3.5 h-3.5 fill-amber-500 text-amber-600 dark:fill-amber-400 dark:text-amber-300" />
                Marked for Review
              </span>
            )}
          </div>

          <div className="mt-5 text-base sm:text-lg font-medium text-[var(--el-text)] leading-relaxed whitespace-pre-wrap">
            {currentQuestion.text}
          </div>

          {/* Tactile MCQ Options */}
          <div className="mt-6 space-y-3" role="radiogroup" aria-label={`Question ${currentQuestion.number} options`}>
            {(optionOrderByQId[currentQuestion.id] || [0, 1, 2, 3]).map((origIdx, displayIdx) => {
              const optText = currentQuestion.options[origIdx] ?? '';
              const isSelected = selectedOpt === origIdx;
              return (
                <button
                  key={origIdx}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => handleSelectOption(origIdx)}
                  className={`w-full min-h-[54px] text-left p-3.5 sm:p-4 rounded-xl border transition-all flex items-start gap-3.5 cursor-pointer active:scale-[0.995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B6EF6] ${
                    isSelected
                      ? 'border-[var(--el-active-border)] bg-[var(--el-active-bg)] text-[var(--el-text)] font-medium'
                      : 'border-[var(--el-border-card)] bg-[var(--el-card)] hover:border-[var(--el-active-border)]/60 hover:bg-[var(--el-card-hover)] text-[var(--el-text-sec)]'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                      isSelected
                        ? 'bg-[#7B6EF6] text-white'
                        : 'bg-[var(--el-subtle)] text-[var(--el-text-sec)]'
                    }`}
                  >
                    {OPTION_LETTERS[displayIdx]}
                  </span>
                  <span className="text-sm sm:text-base leading-snug pt-0.5">{optText}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex items-center justify-between pt-4 border-t border-[var(--el-border)]">
            <button
              type="button"
              onClick={handleClearChoice}
              disabled={selectedOpt === undefined}
              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-[var(--el-text-muted)] hover:text-[var(--el-text)] disabled:opacity-40 cursor-pointer"
            >
              Clear Response
            </button>

            <div className="hidden md:flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMark}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                  isMarked
                    ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200'
                    : 'border-[var(--el-border)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-[var(--el-text)]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isMarked ? 'fill-amber-500 text-amber-600 dark:fill-amber-400 dark:text-amber-300' : ''}`} />
                <span>{isMarked ? 'Marked' : 'Mark for Review'}</span>
              </button>

              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="min-h-[44px] inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-[var(--el-border)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] disabled:opacity-40 text-sm font-medium text-[var(--el-text)] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="min-h-[44px] inline-flex items-center gap-1 px-5 py-2 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-sm font-semibold transition-all cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-sm font-semibold transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Finish & Submit</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Question Palette Sidebar */}
        <aside className="hidden lg:block lg:col-span-4 bg-[var(--el-panel)] border border-[var(--el-border-card)] rounded-2xl p-5 sticky top-20">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold tracking-tight text-[var(--el-text)]">Question Palette</h3>
            <span className="text-xs font-mono text-[var(--el-text-sec)] tabular-nums">
              {counts.answered}/{questions.length} Done
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const isAns = selections[q.id] !== undefined && selections[q.id] >= 0;
              const isMrk = Boolean(markedIds[q.id]);

              let style =
                'bg-[var(--el-subtle)] border-[var(--el-border)] text-[var(--el-text-sec)] hover:bg-[var(--el-subtle-hover)]';
              if (isAns)
                style =
                  'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300';
              if (isMrk)
                style =
                  'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/40 dark:text-amber-200';

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`min-h-[42px] rounded-xl border font-mono text-xs font-semibold tabular-nums flex items-center justify-center transition-all cursor-pointer ${style} ${
                    isCurrent ? 'ring-2 ring-[#7B6EF6] ring-offset-1 ring-offset-[var(--el-ring-offset)]' : ''
                  }`}
                >
                  {q.number}
                </button>
              );
            })}
          </div>

          <div className="mt-5 pt-4 border-t border-[var(--el-border)] grid grid-cols-3 gap-2 text-xs text-[var(--el-text-sec)] tabular-nums">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{counts.answered} Answered</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
              <span>{counts.marked} Marked</span>
            </div>
            <div className="flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-[var(--el-text-muted)] shrink-0" />
              <span>{counts.unanswered} Left</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="mt-5 w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-sm font-semibold transition-all cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>Submit Test</span>
          </button>
        </aside>
      </div>

      {/* Mobile Bottom Thumb-Zone Quiz Action Bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--el-sidebar)]/95 backdrop-blur-md border-t border-[var(--el-border)] px-2.5 sm:px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[var(--el-border)] bg-[var(--el-subtle)] disabled:opacity-40 text-xs font-medium text-[var(--el-text)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMark}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
              isMarked
                ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200'
                : 'border-[var(--el-border)] bg-[var(--el-subtle)] text-[var(--el-text)]'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isMarked ? 'fill-amber-500 text-amber-600 dark:fill-amber-400 dark:text-amber-300' : ''}`} />
            <span>{isMarked ? 'Marked' : 'Mark'}</span>
          </button>

          {currentIndex < questions.length - 1 ? (
            <button
              type="button"
              onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-all cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Submit</span>
            </button>
          )}

          {currentIndex < questions.length - 1 && (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--el-accent-soft-border)] bg-[var(--el-accent-soft-bg)] text-[var(--el-accent-soft-text)] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              Submit
            </button>
          )}
        </div>
      </div>

      {/* Mobile Question Palette Bottom Sheet */}
      {paletteOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end lg:hidden">
          <div className="w-full bg-[var(--el-panel)] border-t border-[var(--el-border-card)] rounded-t-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] max-h-[82dvh] overflow-y-auto">
            <div className="w-10 h-1.5 bg-[var(--el-border)] rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold tracking-tight text-[var(--el-text)]">
                Jump to Question
              </h3>
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[var(--el-text-sec)] hover:bg-[var(--el-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAns = selections[q.id] !== undefined && selections[q.id] >= 0;
                const isMrk = Boolean(markedIds[q.id]);

                let style = 'bg-[var(--el-subtle)] border-[var(--el-border)] text-[var(--el-text-sec)]';
                if (isAns)
                  style =
                    'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300';
                if (isMrk)
                  style =
                    'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/40 dark:text-amber-200';

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setPaletteOpen(false);
                    }}
                    className={`min-h-[44px] rounded-xl border font-mono text-sm font-semibold tabular-nums flex items-center justify-center cursor-pointer ${style} ${
                      isCurrent ? 'ring-2 ring-[#7B6EF6]' : ''
                    }`}
                  >
                    {q.number}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-[var(--el-border)] flex items-center justify-between text-xs text-[var(--el-text-sec)] tabular-nums">
              <span>Answered: {counts.answered}</span>
              <span>Marked: {counts.marked}</span>
              <span>Remaining: {counts.unanswered}</span>
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[var(--el-panel)] rounded-2xl border border-[var(--el-border-card)] p-6 shadow-2xl max-h-[90dvh] overflow-y-auto text-[var(--el-text)]">
            <h3 className="font-display text-lg font-bold tracking-tight text-[var(--el-text)]">
              Submit Mock Test?
            </h3>
            <p className="mt-1.5 text-sm text-[var(--el-text-sec)]">
              Your responses will be graded immediately and your detailed performance analytics will be published.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-3 bg-[var(--el-subtle)] border border-[var(--el-border)] rounded-xl p-3.5 text-center tabular-nums">
              <div>
                <div className="font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">{counts.answered}</div>
                <div className="text-xs text-[var(--el-text-sec)]">Answered</div>
              </div>
              <div>
                <div className="font-mono text-lg font-bold text-amber-600 dark:text-amber-300">{counts.marked}</div>
                <div className="text-xs text-[var(--el-text-sec)]">Marked</div>
              </div>
              <div>
                <div className="font-mono text-lg font-bold text-[var(--el-text)]">{counts.unanswered}</div>
                <div className="text-xs text-[var(--el-text-sec)]">Skipped</div>
              </div>
            </div>

            {(!user || !user.emailVerified) && (
              <div className="mt-4 p-3 rounded-xl bg-[var(--el-accent-soft-bg)] border border-[var(--el-accent-soft-border)] text-xs text-[var(--el-accent-soft-text)] leading-relaxed">
                {user && !user.emailVerified
                  ? 'Please verify your email address to submit and save your instant analytics report. Your selected answers will be preserved.'
                  : 'Sign in with Email or Google to grade your test and save your instant analytics report. Your selected answers will be preserved.'}
              </div>
            )}

            {submitError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/30 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                {submitError}
              </div>
            )}

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--el-border)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-sm font-medium text-[var(--el-text)] cursor-pointer"
              >
                Review Answers
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmSubmit}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] disabled:opacity-60 text-sm font-semibold text-white transition-all cursor-pointer"
              >
                {!user ? <LogIn className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                <span>
                  {submitting
                    ? 'Grading...'
                    : user
                    ? 'Confirm Submit'
                    : 'Sign In & Submit'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
