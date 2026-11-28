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
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <ClipboardCheck className="w-10 h-10 text-blue-600 mx-auto mb-3" />
          <h1 className="font-display text-xl font-bold text-slate-900">
            {mode === 'results' ? 'Sign in to view your test results' : 'Sign in to view performance analytics'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Your submitted mock test scores, topic mastery trends, and detailed solution reviews are saved to your account across all devices.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-6 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer"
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
        <div className="h-8 w-48 bg-slate-200 rounded animate-pulse" />
        <div className="h-32 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (attempts.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <BarChart3 className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h1 className="font-display text-xl font-bold text-slate-900">
            No completed mock tests yet
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Take any published mock test to unlock instant scoring, topic-wise mastery breakdowns, and solution reviews.
          </p>
          <button
            type="button"
            onClick={onBrowseTests}
            className="mt-6 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer"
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
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            My Test Results
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Tap any attempt to inspect your full topic breakdown and solution review.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {attempts.map((att) => (
            <div
              key={att.id}
              className="p-4 sm:p-5 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 first:rounded-t-2xl last:rounded-b-2xl"
            >
              <button
                type="button"
                onClick={() => onSelectAttempt(att, 'dashboard')}
                className="flex-1 text-left min-w-0 space-y-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
              >
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium text-blue-700">{att.testSubject}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatTimestamp(att.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {formatDuration(att.timeTakenSeconds)}
                  </span>
                </div>
                <div className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate">
                  {att.testTitle}
                </div>
                <div className="text-xs text-slate-600 tabular-nums">
                  {att.correctCount} correct · {att.wrongCount} wrong · {att.skippedCount} skipped · Accuracy {att.accuracy}%
                </div>
              </button>

              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 tabular-nums">
                <div className="text-left sm:text-right">
                  <div className="font-mono text-lg sm:text-xl font-bold text-slate-900">
                    {att.percentage}%
                  </div>
                  <div className="font-mono text-xs text-slate-500">
                    {att.score}/{att.totalMarks}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectAttempt(att, 'questions')}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    Review Questions
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectAttempt(att, 'dashboard')}
                    aria-label={`Open score dashboard for ${att.testTitle}`}
                    className="min-h-[44px] w-11 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                  >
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-10 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          Performance Analytics
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Cumulative trends and subject mastery across all {attempts.length} completed attempts.
        </p>
      </div>

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs text-slate-500">Average Score</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {aggregate.avgPercentage}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-blue-600" />
            <span>Mean Accuracy</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {aggregate.avgAccuracy}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-emerald-600" />
            <span>Personal Best</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-700">
            {aggregate.bestPercentage}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs text-slate-500">Questions Practiced</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {aggregate.totalQuestions}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Score Progression Bar Visual */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Recent Score Progression
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-6">
            Percentage scores across your latest mock tests
          </p>

          <div className="h-52 flex items-end gap-2.5 sm:gap-3 pt-4 border-b border-slate-200 pb-2 overflow-x-auto">
            {trendAttempts.map((att, idx) => (
              <button
                key={att.id}
                type="button"
                onClick={() => onSelectAttempt(att, 'dashboard')}
                title={`${att.testTitle}: ${att.percentage}%`}
                className="flex-1 min-w-[34px] h-full flex flex-col justify-end items-center gap-2 group cursor-pointer"
              >
                <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                  {att.percentage}%
                </span>
                <div className="w-full max-w-[44px] bg-slate-100 rounded-t-lg h-36 flex items-end overflow-hidden">
                  <div
                    className="w-full bg-blue-600 group-hover:bg-blue-700 rounded-t-lg transition-all"
                    style={{ height: `${Math.max(8, att.percentage)}%` }}
                  />
                </div>
                <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                  #{idx + 1}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Cumulative Topic Mastery */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Cumulative Topic Accuracy
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Combined topic strengths and revision priorities
          </p>

          <div className="space-y-3.5 max-h-64 overflow-y-auto pr-1">
            {aggregate.topics.map((t) => (
              <div key={t.topic} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm tabular-nums">
                  <span className="font-medium text-slate-900 truncate">{t.topic}</span>
                  <span className="font-mono text-xs text-slate-600 shrink-0">
                    {t.correct}/{t.total} ({t.accuracy}%)
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      t.accuracy >= 75 ? 'bg-emerald-600' : t.accuracy < 50 ? 'bg-red-500' : 'bg-blue-600'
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
