import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Clock, FileText, LogIn, Search, UploadCloud } from 'lucide-react';
import type { MockTest, TestAttempt } from '../types/exam';
import heroStudyImg from '../assets/images/examlens_hero_study_1795837064334.jpg';

interface TestCatalogViewProps {
  tests: MockTest[];
  loading: boolean;
  myAttempts: TestAttempt[];
  isSignedIn: boolean;
  isAdmin: boolean;
  onStartTest: (test: MockTest) => void;
  onViewAttempt: (attempt: TestAttempt, initialView?: 'dashboard' | 'questions') => void;
  onGoToAdmin: () => void;
}

const HERO_IMAGE_URL = heroStudyImg;

export const TestCatalogView: React.FC<TestCatalogViewProps> = ({
  tests,
  loading,
  myAttempts,
  isSignedIn,
  isAdmin,
  onStartTest,
  onViewAttempt,
  onGoToAdmin,
}) => {
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(tests.map((t) => t.subject).filter(Boolean)));
    return ['All', ...unique];
  }, [tests]);

  const latestAttemptByTestId = useMemo(() => {
    const map = new Map<string, TestAttempt>();
    for (const att of myAttempts) {
      if (!map.has(att.testId)) {
        map.set(att.testId, att);
      }
    }
    return map;
  }, [myAttempts]);

  const filteredTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tests.filter((t) => {
      const matchesSubject = selectedSubject === 'All' || t.subject === selectedSubject;
      const matchesQuery =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q);
      return matchesSubject && matchesQuery;
    });
  }, [tests, selectedSubject, searchQuery]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-10 space-y-8">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-blue-700 mb-2">
              Mobile-First Mock Assessment Platform
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
              Digitized question papers, built for effortless mobile practice.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              Launch any published MCQ mock test from your phone or desktop and receive instant scoring with topic-level performance analytics the moment you submit.
            </p>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {tests.length}
                </div>
                <div className="text-xs text-slate-500">Published Tests</div>
              </div>
              <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
              <div>
                <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {myAttempts.length}
                </div>
                <div className="text-xs text-slate-500">Your Attempts</div>
              </div>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={onGoToAdmin}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Upload Question Paper</span>
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden flex items-center justify-center min-h-[200px]">
          {!heroImgFailed ? (
            <img
              src={HERO_IMAGE_URL}
              alt="Question paper transforming into mobile MCQ cards and instant performance analytics"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full p-8 bg-slate-100 flex flex-col items-center justify-center text-center">
              <BookOpen className="w-10 h-10 text-blue-600 mb-3" />
              <p className="font-display font-semibold text-slate-900">ExamLens Digital Studio</p>
              <p className="text-xs text-slate-500 mt-1">OCR Paper Scanning & Instant Grading</p>
            </div>
          )}
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {subjects.map((subj) => {
                const active = selectedSubject === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSelectedSubject(subj)}
                    className={`min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {subj}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search mock tests..."
              aria-label="Search mock tests"
              className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
            />
          </div>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-2xl p-6 animate-pulse space-y-4">
                <div className="h-3 w-28 bg-slate-200 rounded" />
                <div className="h-5 w-3/4 bg-slate-200 rounded" />
                <div className="h-4 w-full bg-slate-100 rounded" />
                <div className="h-11 w-full bg-slate-200 rounded-xl mt-4" />
              </div>
            ))}
          </div>
        ) : filteredTests.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-xl mx-auto">
            <FileText className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {tests.length === 0 ? 'No mock tests published yet' : 'No matching tests found'}
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              {tests.length === 0
                ? isAdmin
                  ? 'Upload a question paper image in Admin Studio to digitize MCQs with OCR and publish them for students.'
                  : 'No mock tests have been published yet. Please check back soon.'
                : 'Try clearing your search query or switching subject filters.'}
            </p>
            {tests.length === 0 && isAdmin && (
              <button
                type="button"
                onClick={onGoToAdmin}
                className="mt-5 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Go to Admin Studio</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTests.map((test) => {
              const prevAttempt = latestAttemptByTestId.get(test.id);
              return (
                <article
                  key={test.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between transition-colors hover:border-slate-300"
                >
                  <div>
                    {/* Unboxed inline metadata */}
                    <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums flex-wrap">
                      <span className="font-medium text-blue-700">{test.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span>{test.questionCount} Questions</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {test.durationMinutes} min
                      </span>
                    </div>

                    <h2 className="mt-2.5 font-display text-lg font-semibold text-slate-900 leading-snug">
                      {test.title}
                    </h2>

                    {test.description && (
                      <p className="mt-2 text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {test.description}
                      </p>
                    )}

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                      <span>Total: {test.totalMarks} Marks</span>
                      <span>
                        {test.negativeMarks > 0
                          ? `-${test.negativeMarks} negative marking`
                          : 'No negative marking'}
                      </span>
                    </div>

                    {prevAttempt && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700 bg-emerald-50/70 rounded-lg px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 font-medium min-w-0">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span className="truncate">
                            Last: <span className="font-mono tabular-nums">{prevAttempt.percentage}%</span>
                          </span>
                        </span>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onViewAttempt(prevAttempt, 'dashboard')}
                            className="font-medium underline underline-offset-2 hover:text-emerald-900 cursor-pointer whitespace-nowrap"
                          >
                            Dashboard
                          </button>
                          <span className="text-emerald-300" aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => onViewAttempt(prevAttempt, 'questions')}
                            className="font-semibold underline underline-offset-2 hover:text-emerald-900 cursor-pointer whitespace-nowrap"
                          >
                            Review Questions
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={() => onStartTest(test)}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-sm font-medium transition-all cursor-pointer"
                    >
                      {!isSignedIn ? (
                        <>
                          <LogIn className="w-4 h-4" />
                          <span>Sign In to Take Test</span>
                        </>
                      ) : (
                        <>
                          <span>{prevAttempt ? 'Retake Mock Test' : 'Start Mock Test'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
