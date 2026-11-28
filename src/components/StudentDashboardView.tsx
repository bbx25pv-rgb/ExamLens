import React, { useMemo } from 'react';
import { Award, BarChart3, ChevronRight, ClipboardCheck, Clock, LogIn, Target } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { MockTest, TestAttempt } from '../types/exam';
import { formatDuration, formatTimestamp } from '../lib/grading';

interface StudentDashboardViewProps {
  mode: 'results' | 'analytics';
  user: User | null;
  attempts: TestAttempt[];
  testsById: Map<string, MockTest>;
  loading: boolean;
  onSignIn: () => void;
  onSelectAttempt: (attempt: TestAttempt, initialView?: 'dashboard' | 'questions') => void;
  onBrowseTests: () => void;
}

export const StudentDashboardView: React.FC<StudentDashboardViewProps> = ({
  mode,
  user,
  attempts,
  loading,
  onSignIn,
  onSelectAttempt,
  onBrowseTests,
}) => {
  const aggregate = useMemo(() => {
    if (attempts.length === 0) {
      return {
        avgPercentage: 0,
        avgAccuracy: 0,
        bestPercentage: 0,
        totalQuestions: 0,
        topics: [] as { topic: string; accuracy: number; correct: number; total: number }[],
      };
    }

    const totalPct = attempts.reduce((acc, a) => acc + a.percentage, 0);
    const totalAcc = attempts.reduce((acc, a) => acc + a.accuracy, 0);
    const bestPercentage = Math.max(...attempts.map((a) => a.percentage));
    const totalQuestions = attempts.reduce((acc, a) => acc + a.totalQuestions, 0);

    const topicMap = new Map<string, { correct: number; attempted: number; total: number }>();
    for (const att of attempts) {
      for (const ts of att.topicStats || []) {
        const cur = topicMap.get(ts.topic) ?? { correct: 0, attempted: 0, total: 0 };
        cur.correct += ts.correct;
        cur.attempted += ts.correct + ts.wrong;
        cur.total += ts.total;
        topicMap.set(ts.topic, cur);
      }
    }

    const topics = Array.from(topicMap.entries())
      .map(([topic, data]) => ({
        topic,
        correct: data.correct,
        total: data.total,
        accuracy: data.attempted > 0 ? Math.round((data.correct / data.attempted) * 100) : 0,
      }))
      .sort((a, b) => b.accuracy - a.accuracy);

    return {
      avgPercentage: Math.round((totalPct / attempts.length) * 10) / 10,
      avgAccuracy: Math.round((totalAcc / attempts.length) * 10) / 10,
      bestPercentage,
      totalQuestions,
      topics,
    };
  }, [attempts]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-[var(--el-panel)] border border-[var(--el-border-card)] rounded-2xl p-8 text-center">
          <ClipboardCheck className="w-10 h-10 text-[var(--el-accent-text)] mx-auto mb-3" />
          <h1 className="font-display text-xl font-bold tracking-tight text-[var(--el-text)]">
            {mode === 'results' ? 'Sign in to view your test results' : 'Sign in to view performance analytics'}
          </h1>
          <p className="mt-2 text-sm text-[var(--el-text-sec)] leading-relaxed">
            Your submitted mock test scores, topic mastery trends, and detailed solution reviews are saved to your account across all devices.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-6 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-sm font-semibold transition-all cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In or Sign Up</span>
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-4">
        <div className="h-8 w-48 bg-[var(--el-subtle)] rounded animate-pulse" />
        <div className="h-32 bg-[var(--el-panel)] border border-[var(--el-border-card)] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (attempts.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-[var(--el-panel)] border border-[var(--el-border-card)] rounded-2xl p-8 text-center">
          <BarChart3 className="w-10 h-10 text-[var(--el-text-muted)] mx-auto mb-3" />
          <h1 className="font-display text-xl font-bold tracking-tight text-[var(--el-text)]">
            No completed mock tests yet
          </h1>
          <p className="mt-2 text-sm text-[var(--el-text-sec)] leading-relaxed">
            Take any published mock test to unlock instant scoring, topic-wise mastery breakdowns, and solution reviews.
          </p>
          <button
            type="button"
            onClick={onBrowseTests}
            className="mt-6 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-sm font-semibold transition-all cursor-pointer"
          >
            <span>Browse Mock Tests</span>
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'results') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 md:py-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[var(--el-accent-text)] tracking-tight mb-1">
              Submission Archive
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--el-text)]">
              My Test Results
            </h1>
            <p className="text-sm text-[var(--el-text-sec)] mt-1">
              Select an attempt to inspect the score dashboard or review individual solutions.
            </p>
          </div>
          <div className="text-xs font-mono text-[var(--el-text-muted)] tabular-nums">
            {attempts.length} completed {attempts.length === 1 ? 'paper' : 'papers'}
          </div>
        </div>

        <div className="space-y-3">
          {attempts.map((att) => (
            <div
              key={att.id}
              className="bg-[var(--el-card)] border border-[var(--el-border-card)] hover:border-[var(--el-active-border)]/70 rounded-xl p-4 sm:p-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <button
                type="button"
                onClick={() => onSelectAttempt(att, 'dashboard')}
                className="flex-1 text-left min-w-0 space-y-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B6EF6] rounded-lg"
              >
                <div className="flex items-center gap-2 text-xs text-[var(--el-text-sec)] flex-wrap">
                  <span className="font-semibold text-[var(--el-accent-text)]">{att.testSubject}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatTimestamp(att.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3 text-[var(--el-accent-text)]" />
                    {formatDuration(att.timeTakenSeconds)}
                  </span>
                </div>
                <div className="font-display text-base sm:text-lg font-bold tracking-tight text-[var(--el-text)] truncate">
                  {att.testTitle}
                </div>
                <div className="text-xs text-[var(--el-text-sec)] tabular-nums">
                  {att.correctCount} correct · {att.wrongCount} wrong · {att.skippedCount} skipped · Accuracy {att.accuracy}%
                </div>
              </button>

              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 tabular-nums">
                <div className="text-left sm:text-right">
                  <div className="font-mono text-lg sm:text-xl font-bold text-[var(--el-text)]">
                    {att.percentage}%
                  </div>
                  <div className="font-mono text-xs text-[var(--el-text-muted)]">
                    {att.score}/{att.totalMarks}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectAttempt(att, 'questions')}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[var(--el-accent-soft-border)] bg-[var(--el-accent-soft-bg)] hover:brightness-95 text-xs font-semibold text-[var(--el-accent-soft-text)] whitespace-nowrap transition-colors cursor-pointer"
                  >
                    Solution
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectAttempt(att, 'dashboard')}
                    aria-label={`Open analysis for ${att.testTitle}`}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-xs font-semibold transition-all cursor-pointer"
                  >
                    <span>Analysis</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Longitudinal Analytics View
  const trendAttempts = [...attempts].slice(0, 10).reverse();

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-6 md:py-10 space-y-6">
      <div>
        <p className="text-xs font-semibold text-[var(--el-accent-text)] tracking-tight mb-1">
          Longitudinal Progress
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--el-text)]">
          Performance Analytics
        </h1>
        <p className="text-sm text-[var(--el-text-sec)] mt-1">
          Cumulative trends and subject mastery across all {attempts.length} completed attempts.
        </p>
      </div>

      {/* Unified 4-Column Summary Strip */}
      <div className="bg-[var(--el-border-card)] border border-[var(--el-border-card)] rounded-2xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px tabular-nums">
        <div className="bg-[var(--el-panel)] p-5 sm:p-6">
          <div className="text-xs font-medium text-[var(--el-text-sec)]">Average Score</div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[var(--el-text)]">
            {aggregate.avgPercentage}%
          </div>
          <div className="mt-1 text-xs text-[var(--el-text-muted)]">Across {attempts.length} papers</div>
        </div>
        <div className="bg-[var(--el-panel)] p-5 sm:p-6">
          <div className="text-xs font-medium text-[var(--el-text-sec)] flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-[var(--el-accent-text)] shrink-0" />
            <span>Mean Accuracy</span>
          </div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[var(--el-accent-text)]">
            {aggregate.avgAccuracy}%
          </div>
          <div className="mt-1 text-xs text-[var(--el-text-muted)]">Attempted items</div>
        </div>
        <div className="bg-[var(--el-panel)] p-5 sm:p-6">
          <div className="text-xs font-medium text-[var(--el-text-sec)] flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Personal Best</span>
          </div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400">
            {aggregate.bestPercentage}%
          </div>
          <div className="mt-1 text-xs text-[var(--el-text-muted)]">Peak score achieved</div>
        </div>
        <div className="bg-[var(--el-panel)] p-5 sm:p-6">
          <div className="text-xs font-medium text-[var(--el-text-sec)]">Questions Practiced</div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[var(--el-text)]">
            {aggregate.totalQuestions}
          </div>
          <div className="mt-1 text-xs text-[var(--el-text-muted)]">Total MCQs solved</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Score Progression Bar Visual */}
        <div className="lg:col-span-6 bg-[var(--el-panel)] border border-[var(--el-border-card)] rounded-2xl p-6">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--el-text)]">
            Recent Score Progression
          </h2>
          <p className="text-xs text-[var(--el-text-sec)] mt-0.5 mb-6">
            Percentage scores across your latest mock tests
          </p>

          <div className="h-52 flex items-end gap-2.5 sm:gap-3 pt-4 border-b border-[var(--el-border)] pb-2 overflow-x-auto dark-scroll">
            {trendAttempts.map((att, idx) => (
              <button
                key={att.id}
                type="button"
                onClick={() => onSelectAttempt(att, 'dashboard')}
                title={`${att.testTitle}: ${att.percentage}%`}
                className="flex-1 min-w-[34px] h-full flex flex-col justify-end items-center gap-2 group cursor-pointer"
              >
                <span className="font-mono text-[11px] font-semibold text-[var(--el-text-sec)] tabular-nums">
                  {att.percentage}%
                </span>
                <div className="w-full max-w-[44px] bg-[var(--el-subtle)] rounded-t-lg h-36 flex items-end overflow-hidden">
                  <div
                    className="w-full bg-gradient-to-t from-[#685AE8] to-[#8C80FF] group-hover:from-[#7D70F8] group-hover:to-[#A299FF] rounded-t-lg transition-all"
                    style={{ height: `${Math.max(8, att.percentage)}%` }}
                  />
                </div>
                <span className="text-[11px] text-[var(--el-text-muted)] font-mono tabular-nums">
                  #{idx + 1}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Cumulative Topic Mastery */}
        <div className="lg:col-span-6 bg-[var(--el-panel)] border border-[var(--el-border-card)] rounded-2xl p-6">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--el-text)]">
            Cumulative Topic Accuracy
          </h2>
          <p className="text-xs text-[var(--el-text-sec)] mt-0.5 mb-5">
            Combined topic strengths and revision priorities
          </p>

          <div className="space-y-3.5 max-h-64 overflow-y-auto pr-1 dark-scroll">
            {aggregate.topics.map((t) => (
              <div key={t.topic} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm tabular-nums">
                  <span className="font-medium text-[var(--el-text)] truncate">{t.topic}</span>
                  <span className="font-mono text-xs text-[var(--el-text-sec)] shrink-0">
                    {t.correct}/{t.total} ({t.accuracy}%)
                  </span>
                </div>
                <div className="h-2 bg-[var(--el-subtle)] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      t.accuracy >= 75 ? 'bg-emerald-500' : t.accuracy < 50 ? 'bg-rose-500' : 'bg-[#7B6EF6]'
                    }`}
                    style={{ width: `${Math.max(4, t.accuracy)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
