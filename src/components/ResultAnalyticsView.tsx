import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Clock,
  MinusCircle,
  RotateCcw,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type { MockTest, TestAttempt } from '../types/exam';
import { formatDuration, formatTimestamp } from '../lib/grading';

interface ResultAnalyticsViewProps {
  attempt: TestAttempt;
  test?: MockTest;
  onBack: () => void;
  onRetake?: (test: MockTest) => void;
}

type ReviewFilter = 'all' | 'wrong' | 'correct' | 'skipped' | 'marked';
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const ResultAnalyticsView: React.FC<ResultAnalyticsViewProps> = ({
  attempt,
  test,
  onBack,
  onRetake,
}) => {
  const [filter, setFilter] = useState<ReviewFilter>('all');

  const avgSecondsPerQ =
    attempt.totalQuestions > 0 ? Math.round(attempt.timeTakenSeconds / attempt.totalQuestions) : 0;
  const targetSecondsPerQ =
    attempt.totalQuestions > 0
      ? Math.round((attempt.durationMinutes * 60) / attempt.totalQuestions)
      : 60;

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

  const questionMap = useMemo(() => {
    const map = new Map<string, MockTest['questions'][number]>();
    if (test) {
      for (const q of test.questions) {
        map.set(q.id, q);
      }
    }
    return map;
  }, [test]);

  const filteredResponses = useMemo(() => {
    return attempt.responses.filter((r) => {
      if (filter === 'wrong') return !r.isCorrect && !r.isSkipped;
      if (filter === 'correct') return r.isCorrect;
      if (filter === 'skipped') return r.isSkipped;
      if (filter === 'marked') return r.markedForReview;
      return true;
    });
  }, [attempt.responses, filter]);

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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-10 space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        {test && onRetake && (
          <button
            type="button"
            onClick={() => onRetake(test)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retake Mock Test</span>
          </button>
        )}
      </div>

      {/* Result Summary Hero */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-blue-700">{attempt.testSubject}</span>
              <span aria-hidden="true">·</span>
              <span>Published Instant Result</span>
              <span aria-hidden="true">·</span>
              <span>{formatTimestamp(attempt.createdAt)}</span>
            </div>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              {attempt.testTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Candidate: {attempt.studentName}
            </p>
          </div>

          <div className="flex items-center gap-6 bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 tabular-nums">
            <div>
              <div className="text-xs text-slate-500">Final Score</div>
              <div className="font-mono text-2xl sm:text-3xl font-bold text-slate-900">
                {attempt.score}
                <span className="text-base font-normal text-slate-500"> / {attempt.totalMarks}</span>
              </div>
            </div>
            <div className="h-10 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <div className="text-xs text-slate-500">Percentage</div>
              <div className="font-mono text-2xl sm:text-3xl font-bold text-blue-700">
                {attempt.percentage}%
              </div>
            </div>
          </div>
        </div>

        {/* 4 Key KPI Metrics */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Correct Answers</span>
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-emerald-900">
              {attempt.correctCount}
              <span className="text-sm font-normal text-emerald-700"> / {attempt.totalQuestions}</span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-red-50/70 border border-red-200/80">
            <div className="flex items-center gap-2 text-xs font-medium text-red-800">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>Incorrect Answers</span>
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-red-900">
              {attempt.wrongCount}
              <span className="text-sm font-normal text-red-700"> · {attempt.skippedCount} skipped</span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <Target className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Attempt Accuracy</span>
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
              {attempt.accuracy}%
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <Clock className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Time & Pace</span>
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
              {formatDuration(attempt.timeTakenSeconds)}
              <span className="text-xs font-normal text-slate-500"> ({avgSecondsPerQ}s/Q)</span>
            </div>
          </div>
        </div>
      </section>

      {/* Topic-Wise & Difficulty Performance Analytics */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Topic-Wise Mastery
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Accuracy across subject sub-topics extracted from the paper
              </p>
            </div>
            {strongestTopic && (
              <span className="text-xs font-medium text-emerald-700 hidden sm:inline-flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                Strongest: {strongestTopic.topic}
              </span>
            )}
          </div>

          <div className="space-y-4">
            {attempt.topicStats.map((topic) => {
              const isStrong = topic.accuracy >= 75;
              const isWeak = topic.accuracy < 50;
              return (
                <div key={topic.topic} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm tabular-nums">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-slate-900 truncate">{topic.topic}</span>
                      <span className="text-xs text-slate-500">
                        {isStrong ? 'Strong' : isWeak ? 'Needs Review' : 'Developing'}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-slate-700 shrink-0">
                      {topic.correct}/{topic.total} ({topic.accuracy}%)
                    </div>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isStrong ? 'bg-emerald-600' : isWeak ? 'bg-red-500' : 'bg-blue-600'
                      }`}
                      style={{ width: `${Math.max(4, topic.accuracy)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* Difficulty Breakdown */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Difficulty Breakdown
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Accuracy segmented by question complexity
            </p>

            <div className="divide-y divide-slate-100">
              {attempt.difficultyStats.map((d) => (
                <div key={d.difficulty} className="py-3 flex items-center justify-between tabular-nums">
                  <div>
                    <div className="text-sm font-medium text-slate-900">{d.difficulty}</div>
                    <div className="text-xs text-slate-500">
                      {d.correct} correct · {d.wrong} wrong · {d.skipped} skipped
                    </div>
                  </div>
                  <div className="font-mono text-base font-semibold text-slate-900">
                    {d.accuracy}%
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pacing & Recommendation Summary */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Pacing & Focus Summary
            </h2>
            <div className="text-sm text-slate-600 leading-relaxed space-y-2 tabular-nums">
              <p>
                Your average pace was <span className="font-mono font-semibold text-slate-900">{avgSecondsPerQ}s</span> per question against a target allowance of <span className="font-mono font-semibold text-slate-900">{targetSecondsPerQ}s</span> per question.
              </p>
              {weakestTopic && weakestTopic.accuracy < 75 && (
                <p>
                  Priority revision area: <span className="font-semibold text-slate-900">{weakestTopic.topic}</span> ({weakestTopic.accuracy}% accuracy across {weakestTopic.total} questions).
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Question-by-Question Solution Review */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Question-by-Question Review
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare your selected responses against the official answer key
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            {filterButtons.map((btn) => {
              const active = filter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setFilter(btn.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
                    active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {btn.label} ({btn.count})
                </button>
              );
            })}
          </div>
        </div>

        {filteredResponses.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No questions match the selected filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredResponses.map((resp) => {
              const q = questionMap.get(resp.questionId);
              return (
                <div key={resp.questionId} className="py-6 first:pt-2 last:pb-2 space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span className="font-mono font-semibold text-slate-900">
                        Q{resp.questionNumber}
                      </span>
                      {q && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{q.topic}</span>
                          <span aria-hidden="true">·</span>
                          <span>{q.difficulty}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{resp.timeSpentSeconds}s spent</span>
                      {resp.markedForReview && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                            <Bookmark className="w-3 h-3 fill-amber-500" />
                            Marked
                          </span>
                        </>
                      )}
                    </div>

                    <div>
                      {resp.isCorrect ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          Correct
                        </span>
                      ) : resp.isSkipped ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                          <MinusCircle className="w-4 h-4" />
                          Skipped
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                          <XCircle className="w-4 h-4" />
                          Incorrect
                        </span>
                      )}
                    </div>
                  </div>

                  {q && (
                    <p className="text-sm sm:text-base font-medium text-slate-900 leading-relaxed whitespace-pre-wrap">
                      {q.text}
                    </p>
                  )}

                  {q ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, idx) => {
                        const isCorrectOpt = idx === resp.correctIndex;
                        const isSelectedOpt = idx === resp.selectedIndex;

                        let cardClass = 'border-slate-200 bg-white text-slate-700';
                        let tagText = '';
                        if (isCorrectOpt) {
                          cardClass = 'border-emerald-300 bg-emerald-50/70 text-emerald-950 font-medium';
                          tagText = isSelectedOpt ? 'Your Answer · Correct' : 'Correct Answer';
                        } else if (isSelectedOpt) {
                          cardClass = 'border-red-300 bg-red-50/70 text-red-950';
                          tagText = 'Your Answer';
                        }

                        return (
                          <div
                            key={idx}
                            className={`p-3 rounded-xl border text-sm flex items-start justify-between gap-2 ${cardClass}`}
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="font-mono text-xs font-semibold pt-0.5 shrink-0">
                                {OPTION_LETTERS[idx]}.
                              </span>
                              <span>{opt}</span>
                            </div>
                            {tagText && (
                              <span className="text-[11px] font-medium whitespace-nowrap shrink-0 pt-0.5">
                                {tagText}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-sm text-slate-600 tabular-nums">
                      Selected: {resp.selectedIndex >= 0 ? OPTION_LETTERS[resp.selectedIndex] : 'Skipped'} · Correct Answer:{' '}
                      <span className="font-semibold text-emerald-700">{OPTION_LETTERS[resp.correctIndex]}</span>
                    </div>
                  )}

                  {resp.explanation && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 leading-relaxed">
                      <span className="font-semibold text-slate-900">Explanation: </span>
                      {resp.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
