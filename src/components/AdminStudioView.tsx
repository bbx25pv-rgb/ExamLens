import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  FolderOpen,
  ImagePlus,
  Loader2,
  LogIn,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { DifficultyLevel, MockTest, OcrDraftQuestion, TestAttempt } from '../types/exam';
import { processQuestionFile, type CompressedImage } from '../lib/imageUtils';
import {
  assignTestsToChapterAdmin,
  deleteMockTest,
  getTestAnswerKeyAdmin,
  saveMockTestWithKey,
  toggleTestStatus,
  updateTestSettingsAdmin,
} from '../lib/examService';
import {
  getExistingChaptersForSubject,
  getExistingSubjects,
  getTestChapter,
} from '../lib/catalogTree';
import { formatDuration, formatTimestamp } from '../lib/grading';

interface AdminStudioViewProps {
  user: User | null;
  isAdmin: boolean;
  adminTests: MockTest[];
  allAttempts: TestAttempt[];
  onSignIn: () => void;
  onInspectAttempt: (attempt: TestAttempt, test?: MockTest) => void;
}

type AdminSubTab = 'ocr' | 'manage' | 'analytics';
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const PDF_MAX_QUESTIONS = 25;

export const AdminStudioView: React.FC<AdminStudioViewProps> = ({
  user,
  isAdmin,
  adminTests,
  allAttempts,
  onSignIn,
  onInspectAttempt,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('ocr');

  // Upload & OCR states
  const [paperImages, setPaperImages] = useState<CompressedImage[]>([]);
  const [answerKeyImages, setAnswerKeyImages] = useState<CompressedImage[]>([]);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [answerOcrLoading, setAnswerOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [backendUrlInput, setBackendUrlInput] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem('examlens_api_base_url') || '';
  });
  const [showBackendConfig, setShowBackendConfig] = useState(false);

  // Quiz Editor states
  const [editingTestId, setEditingTestId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [chapter, setChapter] = useState('');
  const [description, setDescription] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [marksPerQuestion, setMarksPerQuestion] = useState(4);
  const [negativeMarks, setNegativeMarks] = useState(1);
  const [passingScorePercent, setPassingScorePercent] = useState(40);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [draftQuestions, setDraftQuestions] = useState<OcrDraftQuestion[]>([]);
  const [isPdfSource, setIsPdfSource] = useState(false);
  const [savingStatus, setSavingStatus] = useState<'draft' | 'published' | null>(null);

  // Manage & Analytics states
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedAnalyticsTestId, setSelectedAnalyticsTestId] = useState<string>('all');
  const [selectedTestIdsForChapter, setSelectedTestIdsForChapter] = useState<string[]>([]);
  const [bulkTargetSubject, setBulkTargetSubject] = useState('');
  const [bulkTargetChapter, setBulkTargetChapter] = useState('');
  const [bulkAssigning, setBulkAssigning] = useState(false);
  const [quickSettingsTestId, setQuickSettingsTestId] = useState<string | null>(null);
  const [qsTitle, setQsTitle] = useState('');
  const [qsSubject, setQsSubject] = useState('');
  const [qsChapter, setQsChapter] = useState('');
  const [qsDescription, setQsDescription] = useState('');
  const [qsDuration, setQsDuration] = useState(30);
  const [qsMarks, setQsMarks] = useState(4);
  const [qsNegative, setQsNegative] = useState(1);
  const [qsPassing, setQsPassing] = useState(40);
  const [qsShuffleQ, setQsShuffleQ] = useState(false);
  const [qsShuffleOpt, setQsShuffleOpt] = useState(false);
  const [qsApplyMarksToAll, setQsApplyMarksToAll] = useState(true);
  const [qsSaving, setQsSaving] = useState(false);

  const paperInputRef = useRef<HTMLInputElement>(null);
  const keyInputRef = useRef<HTMLInputElement>(null);
  const editorKeyInputRef = useRef<HTMLInputElement>(null);

  const hasPdfQueued = useMemo(
    () => paperImages.some((f) => f.mimeType === 'application/pdf' || f.isPdf),
    [paperImages],
  );
  const pdfLimitActive = isPdfSource || hasPdfQueued;

  const unassignedAnswerCount = useMemo(
    () => draftQuestions.filter((q) => q.correctIndex < 0 || q.correctIndex > 3).length,
    [draftQuestions],
  );

  const existingSubjects = useMemo(() => getExistingSubjects(adminTests), [adminTests]);
  const existingChaptersForEditorSubject = useMemo(
    () => getExistingChaptersForSubject(adminTests, subject),
    [adminTests, subject],
  );
  const existingChaptersForBulk = useMemo(
    () => getExistingChaptersForSubject(adminTests, bulkTargetSubject || undefined),
    [adminTests, bulkTargetSubject],
  );

  const handlePaperFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setOcrError(null);
    try {
      const processed = await Promise.all(
        Array.from(files)
          .slice(0, 10 - paperImages.length)
          .map((f) => processQuestionFile(f)),
      );
      setPaperImages((prev) => [...prev, ...processed]);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Failed to process uploaded file.');
    }
  };

  const handleKeyFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setOcrError(null);
    try {
      const processed = await Promise.all(
        Array.from(files)
          .slice(0, 6 - answerKeyImages.length)
          .map((f) => processQuestionFile(f)),
      );
      setAnswerKeyImages((prev) => [...prev, ...processed]);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Failed to process answer key file.');
    }
  };

  const handleRunOcr = async () => {
    if (paperImages.length === 0) {
      setOcrError('Please upload at least one question paper image or chapter PDF first.');
      return;
    }
    setOcrLoading(true);
    setOcrError(null);
    setStatusNotice(null);

    const savedBase =
      typeof window !== 'undefined'
        ? window.localStorage.getItem('examlens_api_base_url') || ''
        : '';
    const apiBase = (savedBase || import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');

    try {
      const res = await fetch(`${apiBase}/api/ocr/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: paperImages.map((img) => ({ data: img.data, mimeType: img.mimeType })),
          answerKeyImages: answerKeyImages.map((img) => ({ data: img.data, mimeType: img.mimeType })),
          defaultSubject: subject.trim() || undefined,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setShowBackendConfig(true);
        throw new Error(
          'OCR backend endpoint (/api/ocr/extract) is not reachable from static hosting. Set your deployed OCR server URL below or add questions manually.',
        );
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'OCR extraction failed.');
      }

      const usedPdf = hasPdfQueued || Boolean(data.pdfCapped);
      const rawExtracted: OcrDraftQuestion[] = (data.questions || []).map(
        (
          q: {
            number?: number;
            text?: string;
            options?: string[];
            topic?: string;
            difficulty?: DifficultyLevel;
            correctIndex?: number;
            explanation?: string;
          },
          idx: number,
        ) => {
          const opts = Array.isArray(q.options) ? q.options : [];
          return {
            id: `q_${idx + 1}_${Date.now().toString(36).slice(-4)}`,
            number: idx + 1,
            text: q.text || '',
            options: [
              opts[0] || 'Option A',
              opts[1] || 'Option B',
              opts[2] || 'Option C',
              opts[3] || 'Option D',
            ],
            topic: q.topic || data.suggestedSubject || 'General',
            difficulty: q.difficulty || 'Medium',
            marks: marksPerQuestion,
            correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : -1,
            explanation: q.explanation || '',
          };
        },
      );

      const extracted = usedPdf ? rawExtracted.slice(0, PDF_MAX_QUESTIONS) : rawExtracted;

      const resolvedSubject = subject.trim() || data.suggestedSubject || 'General';
      const firstSpecificTopic = extracted
        .map((q) => (q.topic || '').trim())
        .find((t) => t && t.toLowerCase() !== 'general' && t.toLowerCase() !== resolvedSubject.toLowerCase());

      setTitle((prev) => prev || data.suggestedTitle || 'Digitized Mock Test');
      setSubject((prev) => prev || data.suggestedSubject || 'General');
      if (firstSpecificTopic) {
        setChapter((prev) => prev || firstSpecificTopic);
      }
      setIsPdfSource(usedPdf);
      setDraftQuestions(extracted);
      setStatusNotice(
        usedPdf
          ? `Prepared ${extracted.length} MCQ question(s) from your PDF (strictly capped at ${PDF_MAX_QUESTIONS} questions maximum). Review questions and verify the answer key below before publishing.`
          : `Extracted ${extracted.length} MCQ questions via OCR. Review questions and verify the answer key below before publishing.`,
      );
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'OCR request failed.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleApplyAnswerKeyImage = async (files: FileList | null) => {
    if (!files || files.length === 0 || draftQuestions.length === 0) return;
    setAnswerOcrLoading(true);
    setOcrError(null);

    try {
      const processed = await Promise.all(
        Array.from(files)
          .slice(0, 6)
          .map((f) => processQuestionFile(f)),
      );
      const savedBase =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('examlens_api_base_url') || ''
          : '';
      const apiBase = (savedBase || import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
      const res = await fetch(`${apiBase}/api/ocr/answer-key`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: processed.map((img) => ({ data: img.data, mimeType: img.mimeType })),
          questionNumbers: draftQuestions.map((q) => q.number),
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setShowBackendConfig(true);
        throw new Error(
          'Answer key OCR backend endpoint (/api/ocr/answer-key) is not reachable from static hosting. Set your deployed OCR server URL below or assign answer keys manually.',
        );
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Answer key OCR failed.');
      }

      const answerMap = new Map<number, { correctIndex: number; explanation: string }>();
      for (const item of data.answers || []) {
        if (typeof item.number === 'number' && typeof item.correctIndex === 'number') {
          answerMap.set(item.number, {
            correctIndex: item.correctIndex,
            explanation: item.explanation || '',
          });
        }
      }

      let matched = 0;
      setDraftQuestions((prev) =>
        prev.map((q) => {
          const hit = answerMap.get(q.number);
          if (hit && hit.correctIndex >= 0 && hit.correctIndex <= 3) {
            matched += 1;
            return {
              ...q,
              correctIndex: hit.correctIndex,
              explanation: hit.explanation || q.explanation,
            };
          }
          return q;
        }),
      );
      setStatusNotice(`Matched ${matched} answer keys from uploaded answer sheet.`);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Failed to extract answer key.');
    } finally {
      setAnswerOcrLoading(false);
      if (editorKeyInputRef.current) editorKeyInputRef.current.value = '';
    }
  };

  const handleAddBlankQuestion = () => {
    if (pdfLimitActive && draftQuestions.length >= PDF_MAX_QUESTIONS) {
      setOcrError(`PDF test sheets are limited to ${PDF_MAX_QUESTIONS} questions maximum.`);
      return;
    }
    const nextNum = draftQuestions.length + 1;
    setDraftQuestions((prev) => [
      ...prev,
      {
        id: `q_${nextNum}_${Date.now().toString(36).slice(-4)}`,
        number: nextNum,
        text: '',
        options: ['', '', '', ''],
        topic: subject.trim() || 'General',
        difficulty: 'Medium',
        marks: marksPerQuestion,
        correctIndex: 0,
        explanation: '',
      },
    ]);
    if (!title) setTitle('New Mock Test');
    if (!subject) setSubject('General');
  };

  const handleSaveTest = async (targetStatus: 'draft' | 'published') => {
    setOcrError(null);
    setStatusNotice(null);

    if (title.trim().length < 2) {
      setOcrError('Please enter a test title (at least 2 characters).');
      return;
    }
    if (subject.trim().length < 2) {
      setOcrError('Please enter a subject name (at least 2 characters).');
      return;
    }
    if (draftQuestions.length === 0) {
      setOcrError('Please extract or add at least 1 question before saving.');
      return;
    }
    if (pdfLimitActive && draftQuestions.length > PDF_MAX_QUESTIONS) {
      setOcrError(`PDF test sheets cannot contain more than ${PDF_MAX_QUESTIONS} questions.`);
      return;
    }
    const questionsToSave = pdfLimitActive
      ? draftQuestions.slice(0, PDF_MAX_QUESTIONS)
      : draftQuestions;

    if (targetStatus === 'published' && unassignedAnswerCount > 0) {
      setOcrError(
        `Please select a correct answer (A, B, C, or D) for all ${unassignedAnswerCount} remaining question(s) before publishing.`,
      );
      return;
    }
    const emptyStem = questionsToSave.find((q) => q.text.trim().length === 0);
    if (emptyStem) {
      setOcrError(`Question #${emptyStem.number} has empty text.`);
      return;
    }

    setSavingStatus(targetStatus);
    try {
      await saveMockTestWithKey({
        existingTestId: editingTestId,
        title,
        subject,
        chapter,
        description,
        durationMinutes,
        marksPerQuestion,
        negativeMarks,
        passingScorePercent,
        shuffleQuestions,
        shuffleOptions,
        status: targetStatus,
        draftQuestions: questionsToSave,
      });

      setStatusNotice(
        targetStatus === 'published'
          ? 'Mock test published! Students can now access and attempt it immediately.'
          : 'Mock test saved as draft.',
      );
      setEditingTestId(undefined);
      setIsPdfSource(false);
      setPaperImages([]);
      setAnswerKeyImages([]);
      setDraftQuestions([]);
      setTitle('');
      setSubject('');
      setChapter('');
      setDescription('');
      setSubTab('manage');
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Failed to save mock test.');
    } finally {
      setSavingStatus(null);
    }
  };

  const handleApplyMarksToAllQuestions = (nextMarks?: number) => {
    const targetMarks = Math.max(1, Math.min(100, Number(nextMarks ?? marksPerQuestion) || 1));
    setDraftQuestions((prev) => prev.map((q) => ({ ...q, marks: targetMarks })));
    setStatusNotice(`Applied +${targetMarks} marks to all ${draftQuestions.length} draft question(s).`);
  };

  const handleLoadTestForEdit = async (test: MockTest) => {
    setOcrError(null);
    setStatusNotice(null);
    setIsPdfSource(false);
    const keyEntries = await getTestAnswerKeyAdmin(test.id);
    const keyMap = new Map(keyEntries.map((k) => [k.questionId, k]));

    setEditingTestId(test.id);
    setTitle(test.title);
    setSubject(test.subject);
    setChapter(test.chapter?.trim() || getTestChapter(test));
    setDescription(test.description);
    setDurationMinutes(test.durationMinutes);
    setMarksPerQuestion(test.marksPerQuestion);
    setNegativeMarks(test.negativeMarks);
    setPassingScorePercent(test.passingScorePercent ?? 40);
    setShuffleQuestions(Boolean(test.shuffleQuestions));
    setShuffleOptions(Boolean(test.shuffleOptions));
    setDraftQuestions(
      test.questions.map((q) => {
        const key = keyMap.get(q.id);
        return {
          ...q,
          correctIndex: key ? key.correctIndex : 0,
          explanation: key ? key.explanation : '',
        };
      }),
    );
    setSubTab('ocr');
  };

  const handleOpenQuickSettings = (test: MockTest) => {
    if (quickSettingsTestId === test.id) {
      setQuickSettingsTestId(null);
      return;
    }
    setOcrError(null);
    setStatusNotice(null);
    setQuickSettingsTestId(test.id);
    setQsTitle(test.title);
    setQsSubject(test.subject);
    setQsChapter(test.chapter?.trim() || getTestChapter(test));
    setQsDescription(test.description);
    setQsDuration(test.durationMinutes);
    setQsMarks(test.marksPerQuestion);
    setQsNegative(test.negativeMarks);
    setQsPassing(test.passingScorePercent ?? 40);
    setQsShuffleQ(Boolean(test.shuffleQuestions));
    setQsShuffleOpt(Boolean(test.shuffleOptions));
    setQsApplyMarksToAll(true);
  };

  const handleSaveQuickSettings = async (test: MockTest) => {
    if (qsTitle.trim().length < 2 || qsSubject.trim().length < 2) {
      setOcrError('Test title and subject must each be at least 2 characters.');
      return;
    }
    setQsSaving(true);
    setOcrError(null);
    try {
      await updateTestSettingsAdmin(test, {
        title: qsTitle,
        subject: qsSubject,
        chapter: qsChapter,
        description: qsDescription,
        durationMinutes: qsDuration,
        marksPerQuestion: qsMarks,
        negativeMarks: qsNegative,
        passingScorePercent: qsPassing,
        shuffleQuestions: qsShuffleQ,
        shuffleOptions: qsShuffleOpt,
        applyMarksToAllQuestions: qsApplyMarksToAll,
      });
      setStatusNotice(`Updated settings for "${qsTitle.trim()}".`);
      setQuickSettingsTestId(null);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Failed to update test settings.');
    } finally {
      setQsSaving(false);
    }
  };

  const handleToggleTestForChapter = (testId: string) => {
    setSelectedTestIdsForChapter((prev) =>
      prev.includes(testId) ? prev.filter((id) => id !== testId) : [...prev, testId],
    );
  };

  const handleBulkAssignToChapter = async () => {
    const targetChap = bulkTargetChapter.trim();
    if (selectedTestIdsForChapter.length === 0) {
      setOcrError('Please select at least one test to add to a chapter.');
      return;
    }
    if (!targetChap) {
      setOcrError('Please enter or pick a chapter name first.');
      return;
    }
    const selectedTests = adminTests.filter((t) => selectedTestIdsForChapter.includes(t.id));
    if (selectedTests.length === 0) {
      setSelectedTestIdsForChapter([]);
      return;
    }

    setBulkAssigning(true);
    setOcrError(null);
    setStatusNotice(null);
    try {
      await assignTestsToChapterAdmin(
        selectedTests,
        targetChap,
        bulkTargetSubject.trim() || undefined,
      );
      const subjectLabel = bulkTargetSubject.trim()
        ? `${bulkTargetSubject.trim()} > ${targetChap}`
        : targetChap;
      setStatusNotice(
        `Added ${selectedTests.length} test(s) to chapter "${subjectLabel}". The left navigation tree has been updated.`,
      );
      setSelectedTestIdsForChapter([]);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Failed to assign tests to chapter.');
    } finally {
      setBulkAssigning(false);
    }
  };

  // Filtered analytics for Admin Analytics Tab
  const analyticsData = useMemo(() => {
    const filtered =
      selectedAnalyticsTestId === 'all'
        ? allAttempts
        : allAttempts.filter((a) => a.testId === selectedAnalyticsTestId);

    if (filtered.length === 0) {
      return {
        filtered,
        avgPct: 0,
        topPct: 0,
        avgTime: 0,
        hardestQuestions: [] as { testTitle: string; qNum: number; missRate: number; attempts: number }[],
      };
    }

    const avgPct =
      Math.round((filtered.reduce((acc, a) => acc + a.percentage, 0) / filtered.length) * 10) / 10;
    const topPct = Math.max(...filtered.map((a) => a.percentage));
    const avgTime = Math.round(
      filtered.reduce((acc, a) => acc + a.timeTakenSeconds, 0) / filtered.length,
    );

    // Aggregate miss rates per question when a specific test is selected
    const qMissMap = new Map<string, { testTitle: string; qNum: number; missed: number; total: number }>();
    for (const att of filtered) {
      for (const r of att.responses || []) {
        const key = `${att.testId}__${r.questionNumber}`;
        const cur = qMissMap.get(key) ?? {
          testTitle: att.testTitle,
          qNum: r.questionNumber,
          missed: 0,
          total: 0,
        };
        cur.total += 1;
        if (!r.isCorrect) cur.missed += 1;
        qMissMap.set(key, cur);
      }
    }

    const hardestQuestions = Array.from(qMissMap.values())
      .map((item) => ({
        testTitle: item.testTitle,
        qNum: item.qNum,
        missRate: item.total > 0 ? Math.round((item.missed / item.total) * 100) : 0,
        attempts: item.total,
      }))
      .sort((a, b) => b.missRate - a.missRate)
      .slice(0, 6);

    return { filtered, avgPct, topPct, avgTime, hardestQuestions };
  }, [allAttempts, selectedAnalyticsTestId]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-8 text-center shadow-xl dark:shadow-2xl">
          <UploadCloud className="w-10 h-10 text-[var(--el-accent-text)] mx-auto mb-3" />
          <h1 className="font-display text-xl font-bold tracking-tight text-[var(--el-text)]">
            Admin Studio Sign In
          </h1>
          <p className="mt-2 text-sm text-[var(--el-text-sec)] leading-relaxed">
            Sign in with your authorized administrator account to upload question paper images, run OCR digitization, set answer keys, and inspect student analytics.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-6 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:brightness-110 text-white text-sm font-semibold transition-all cursor-pointer shadow-lg shadow-[#685AE8]/20"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In or Sign Up</span>
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-8 text-center shadow-xl dark:shadow-2xl">
          <ShieldAlert className="w-10 h-10 text-amber-600 dark:text-amber-400 mx-auto mb-3" />
          <h1 className="font-display text-xl font-bold tracking-tight text-[var(--el-text)]">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-[var(--el-text-sec)] leading-relaxed">
            You are signed in as <span className="font-medium text-[var(--el-text)]">{user.email}</span>, which has student permissions. Please sign in with the authorized admin account to upload question papers and manage answer keys.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-10 space-y-6">
      {/* Header & Sub-Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[var(--el-accent-text)] tracking-tight mb-1">
            Instructor Workspace
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--el-text)]">
            Admin OCR Studio
          </h1>
          <p className="text-sm text-[var(--el-text-sec)] mt-1">
            Upload question paper, full chapter PDFs, and answer key images to auto-generate mobile-ready MCQ mock tests.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[var(--el-subtle)] border border-[var(--el-border)] rounded-xl self-start sm:self-auto max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('ocr')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              subTab === 'ocr'
                ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white shadow-md shadow-[#685AE8]/20 font-semibold'
                : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle-hover)]'
            }`}
          >
            {editingTestId ? 'Edit Test' : 'OCR Uploader'}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('manage')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 tabular-nums transition-all cursor-pointer ${
              subTab === 'manage'
                ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white shadow-md shadow-[#685AE8]/20 font-semibold'
                : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle-hover)]'
            }`}
          >
            Manage Tests ({adminTests.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('analytics')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 tabular-nums transition-all cursor-pointer ${
              subTab === 'analytics'
                ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white shadow-md shadow-[#685AE8]/20 font-semibold'
                : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle-hover)]'
            }`}
          >
            Student Analytics ({allAttempts.length})
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {ocrError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/35 space-y-3 text-sm text-rose-800 dark:text-rose-200">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div className="flex-1">{ocrError}</div>
            <button type="button" onClick={() => setOcrError(null)} className="text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-200 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          {showBackendConfig && (
            <div className="pl-8 flex flex-wrap items-center gap-2">
              <input
                type="url"
                value={backendUrlInput}
                onChange={(e) => setBackendUrlInput(e.target.value)}
                placeholder="https://your-examlens-server.onrender.com"
                className="flex-1 min-w-[220px] min-h-[40px] px-3 py-1.5 bg-[var(--el-input)] border border-rose-400/50 dark:border-rose-500/35 rounded-lg text-xs font-mono text-[var(--el-text)] placeholder:text-[var(--el-text-muted)]"
              />
              <button
                type="button"
                onClick={() => {
                  const cleaned = backendUrlInput.trim().replace(/\/$/, '');
                  if (typeof window !== 'undefined') {
                    if (cleaned) {
                      window.localStorage.setItem('examlens_api_base_url', cleaned);
                    } else {
                      window.localStorage.removeItem('examlens_api_base_url');
                    }
                  }
                  setOcrError(null);
                  setStatusNotice(
                    cleaned
                      ? `OCR backend URL saved (${cleaned}). Try running OCR again.`
                      : 'Cleared custom OCR backend URL.',
                  );
                }}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
              >
                Save OCR Server URL
              </button>
            </div>
          )}
        </div>
      )}

      {statusNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-300 dark:border-emerald-500/35 flex items-start gap-3 text-sm text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          <div className="flex-1">{statusNotice}</div>
          <button type="button" onClick={() => setStatusNotice(null)} className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SUB-TAB 1: OCR UPLOAD & QUIZ EDITOR */}
      {subTab === 'ocr' && (
        <div className="space-y-6">
          {/* Always-visible Test Settings Panel */}
          <section className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--el-border)]">
              <div>
                <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--el-text)]">
                  01. Test Settings (Time, Marking, Negative Marking &amp; Rules)
                </h2>
                <p className="text-xs text-[var(--el-text-sec)] mt-0.5">
                  Configure exam timer, positive/negative marking, passing score, and shuffling before or after scanning papers.
                </p>
              </div>
              <div className="text-xs font-mono text-[var(--el-text-sec)] bg-[var(--el-input)] border border-[var(--el-border-input)] px-3 py-1.5 rounded-lg tabular-nums shrink-0">
                {durationMinutes} min · +{marksPerQuestion} / -{negativeMarks} · Pass ≥ {passingScorePercent}%
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1.5">Test Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Pronoun Test 1"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1.5">Subject</label>
                <input
                  type="text"
                  list="el-editor-subjects"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. English"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] focus:border-transparent"
                />
                <datalist id="el-editor-subjects">
                  {existingSubjects.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1.5">Chapter</label>
                <input
                  type="text"
                  list="el-editor-chapters"
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  placeholder="e.g. Pronoun"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] focus:border-transparent"
                />
                <datalist id="el-editor-chapters">
                  {existingChaptersForEditorSubject.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1.5">Description / Exam Instructions</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Topics covered or instructions shown to students"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1.5">Passing Score (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={passingScorePercent}
                  onChange={(e) => setPassingScorePercent(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] font-mono text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] focus:border-transparent"
                />
              </div>
            </div>

            {/* Live Chapter Placement & Quick-Pick Existing Chapters */}
            <div className="p-3.5 rounded-xl bg-[var(--el-card)] border border-[var(--el-border-card)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="inline-flex items-center gap-2 text-[var(--el-text-sec)] flex-wrap">
                  <FolderOpen className="w-4 h-4 text-[var(--el-accent-text)] shrink-0" />
                  <span>Sidebar Placement:</span>
                  <span className="font-semibold text-[var(--el-text)]">
                    {subject.trim() || 'Subject'}
                  </span>
                  <span className="text-[var(--el-text-muted)]">&gt;</span>
                  <span className="font-semibold text-[var(--el-accent-text)]">
                    {chapter.trim() || 'Auto Chapter'}
                  </span>
                  <span className="text-[var(--el-text-muted)]">&gt;</span>
                  <span className="font-medium text-[var(--el-text)]">
                    {title.trim() || 'Test Title'}
                  </span>
                </div>
              </div>
              {existingChaptersForEditorSubject.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--el-text-muted)] mr-1">
                    Existing chapters:
                  </span>
                  {existingChaptersForEditorSubject.map((chap) => {
                    const isSelected = chapter.trim().toLowerCase() === chap.toLowerCase();
                    return (
                      <button
                        key={chap}
                        type="button"
                        onClick={() => setChapter(chap)}
                        className={`px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] border-transparent text-white font-semibold'
                            : 'bg-[var(--el-subtle)] border-[var(--el-border-input)] text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:border-[var(--el-active-border)]'
                        }`}
                      >
                        {chap}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              {/* Time Limit */}
              <div className="p-4 rounded-xl bg-[var(--el-card)] border border-[var(--el-border-card)] space-y-2.5">
                <label className="block text-xs font-semibold text-[var(--el-text)]">
                  Time Limit (Minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Math.max(1, Math.min(300, Number(e.target.value) || 30)))}
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] font-mono text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[15, 30, 45, 60, 90, 120].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDurationMinutes(mins)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                        durationMinutes === mins
                          ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] border-transparent text-white font-semibold'
                          : 'bg-[var(--el-subtle)] border-[var(--el-border-input)] text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:border-[var(--el-active-border)]'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Positive Marks */}
              <div className="p-4 rounded-xl bg-[var(--el-card)] border border-[var(--el-border-card)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[var(--el-text)]">
                    Marks / Correct Answer
                  </label>
                  {draftQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleApplyMarksToAllQuestions()}
                      className="text-[11px] font-medium text-[var(--el-accent-text)] hover:underline cursor-pointer"
                    >
                      Apply to all Qs
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={marksPerQuestion}
                  onChange={(e) => setMarksPerQuestion(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] font-mono text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 4, 5].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMarksPerQuestion(m)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                        marksPerQuestion === m
                          ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] border-transparent text-white font-semibold'
                          : 'bg-[var(--el-subtle)] border-[var(--el-border-input)] text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:border-[var(--el-active-border)]'
                      }`}
                    >
                      +{m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Negative Marking */}
              <div className="p-4 rounded-xl bg-[var(--el-card)] border border-[var(--el-border-card)] space-y-2.5">
                <label className="block text-xs font-semibold text-[var(--el-text)]">
                  Negative Marks / Wrong Answer
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.25"
                  value={negativeMarks}
                  onChange={(e) => setNegativeMarks(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] font-mono text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[0, 0.25, 0.33, 0.5, 1, 2].map((neg) => (
                    <button
                      key={neg}
                      type="button"
                      onClick={() => setNegativeMarks(neg)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                        negativeMarks === neg
                          ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] border-transparent text-white font-semibold'
                          : 'bg-[var(--el-subtle)] border-[var(--el-border-input)] text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:border-[var(--el-active-border)]'
                      }`}
                    >
                      {neg === 0 ? 'None' : `-${neg}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Shuffling Toggles */}
            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-[var(--el-text-sec)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="w-4 h-4 rounded border-[var(--el-border-input)] bg-[var(--el-input)] text-[#7B6EF6] focus:ring-[#7B6EF6]"
                />
                <span>Shuffle question order for each student</span>
              </label>

              <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-[var(--el-text-sec)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="w-4 h-4 rounded border-[var(--el-border-input)] bg-[var(--el-input)] text-[#7B6EF6] focus:ring-[#7B6EF6]"
                />
                <span>Shuffle A/B/C/D options per question</span>
              </label>
            </div>
          </section>

          {/* Upload Panel */}
          <section className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-5 sm:p-7 space-y-6">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--el-text)]">
                  02. Upload Question Paper, Chapter PDF &amp; Answer Key
                </h2>
                <p className="text-xs text-[var(--el-text-sec)] mt-0.5">
                  Upload photos/screenshots of MCQ papers or a full chapter PDF (up to 20 MB). PDF uploads generate or extract at most {PDF_MAX_QUESTIONS} questions.
                </p>
              </div>
              <button
                type="button"
                disabled={pdfLimitActive && draftQuestions.length >= PDF_MAX_QUESTIONS}
                onClick={handleAddBlankQuestion}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] disabled:opacity-50 text-xs font-medium text-[var(--el-text)] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Question Manually</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Question Paper / Chapter PDF Dropzone */}
              <div className="border border-dashed border-[var(--el-border-input)] rounded-2xl p-5 bg-[var(--el-card)] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-sm font-semibold text-[var(--el-text)]">
                      Question Paper Images or Chapter PDF
                    </span>
                    <span className="text-xs font-mono text-[var(--el-text-muted)] tabular-nums">
                      {paperImages.length}/10
                    </span>
                  </div>

                  {paperImages.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 mb-4">
                      {paperImages.map((img, idx) => {
                        const isPdfFile = img.mimeType === 'application/pdf' || img.isPdf;
                        return (
                          <div key={img.id} className="relative group rounded-xl overflow-hidden border border-[var(--el-border-card)] bg-[var(--el-panel)] aspect-[3/4]">
                            {isPdfFile ? (
                              <div className="w-full h-full p-2.5 flex flex-col items-center justify-center text-center bg-[var(--el-active-bg)]">
                                <FileText className="w-7 h-7 text-[var(--el-accent-text)] mb-1.5 shrink-0" />
                                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--el-accent-text)]">
                                  PDF
                                </span>
                                <span className="mt-1 text-[11px] font-medium text-[var(--el-text)] line-clamp-2 break-all leading-tight">
                                  {img.name}
                                </span>
                                {img.sizeLabel && (
                                  <span className="mt-1 font-mono text-[10px] text-[var(--el-text-muted)] tabular-nums">
                                    {img.sizeLabel}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <img
                                src={img.previewUrl}
                                alt={`Question page ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => setPaperImages((prev) => prev.filter((p) => p.id !== img.id))}
                              aria-label={`Remove file ${idx + 1}`}
                              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                            <span className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
                              {isPdfFile ? `PDF ${idx + 1}` : `P${idx + 1}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <input
                    ref={paperInputRef}
                    type="file"
                    accept="image/*,application/pdf,.pdf"
                    multiple
                    onChange={(e) => {
                      void handlePaperFilesSelected(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => paperInputRef.current?.click()}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-sm font-medium text-[var(--el-text)] transition-colors cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4 text-[var(--el-accent-text)]" />
                    <span>Select Image(s) or Chapter PDF</span>
                  </button>
                </div>
              </div>

              {/* Answer Key Dropzone */}
              <div className="border border-dashed border-[var(--el-border-input)] rounded-2xl p-5 bg-[var(--el-card)] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-sm font-semibold text-[var(--el-text)]">
                      Answer Key Image(s) or PDF (Optional)
                    </span>
                    <span className="text-xs font-mono text-[var(--el-text-muted)] tabular-nums">
                      {answerKeyImages.length}/6
                    </span>
                  </div>
                  <p className="text-xs text-[var(--el-text-sec)] mb-3 leading-relaxed">
                    Upload an answer key sheet if available. For full chapter PDFs, ExamLens automatically computes verified answers for every MCQ.
                  </p>

                  {answerKeyImages.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 mb-4">
                      {answerKeyImages.map((img, idx) => {
                        const isPdfFile = img.mimeType === 'application/pdf' || img.isPdf;
                        return (
                          <div key={img.id} className="relative rounded-xl overflow-hidden border border-[var(--el-border-card)] bg-[var(--el-panel)] aspect-[3/4]">
                            {isPdfFile ? (
                              <div className="w-full h-full p-2.5 flex flex-col items-center justify-center text-center bg-emerald-500/12">
                                <FileText className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mb-1.5 shrink-0" />
                                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                  KEY PDF
                                </span>
                                <span className="mt-1 text-[11px] font-medium text-[var(--el-text)] line-clamp-2 break-all leading-tight">
                                  {img.name}
                                </span>
                                {img.sizeLabel && (
                                  <span className="mt-1 font-mono text-[10px] text-[var(--el-text-muted)] tabular-nums">
                                    {img.sizeLabel}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <img
                                src={img.previewUrl}
                                alt={`Answer key ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => setAnswerKeyImages((prev) => prev.filter((p) => p.id !== img.id))}
                              aria-label={`Remove answer key ${idx + 1}`}
                              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <input
                    ref={keyInputRef}
                    type="file"
                    accept="image/*,application/pdf,.pdf"
                    multiple
                    onChange={(e) => {
                      void handleKeyFilesSelected(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => keyInputRef.current?.click()}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-sm font-medium text-[var(--el-text)] transition-colors cursor-pointer"
                  >
                    <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Select Answer Key Image(s) or PDF</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-2">
              <div className="text-xs text-[var(--el-text-sec)]">
                {hasPdfQueued
                  ? `Chapter / Question PDF queued: test sheet will contain at most ${PDF_MAX_QUESTIONS} questions.`
                  : 'Supports printed papers, exam screenshots, handwritten sheets, and chapter PDFs (max 25 questions).'}
              </div>
              <button
                type="button"
                disabled={ocrLoading || paperImages.length === 0}
                onClick={handleRunOcr}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] disabled:opacity-50 text-white text-sm font-semibold transition-all cursor-pointer"
              >
                {ocrLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{hasPdfQueued ? 'Generating Quiz from PDF (Max 25 Qs)...' : 'Converting Paper via OCR...'}</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" />
                    <span>{hasPdfQueued ? 'Generate Quiz from PDF (Max 25 Qs)' : 'Convert Paper to Digital Quiz'}</span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Quiz & Answer Key Editor (visible once questions exist) */}
          {draftQuestions.length > 0 && (
            <section className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-5 sm:p-7 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--el-border)]">
                <div>
                  <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--el-text)]">
                    03. Review Questions &amp; Verify Answer Key
                  </h2>
                  <p className="text-xs text-[var(--el-text-sec)] mt-0.5 tabular-nums">
                    {draftQuestions.length} Questions
                    {pdfLimitActive ? ` (PDF Limit: ${draftQuestions.length}/${PDF_MAX_QUESTIONS} max)` : ''} · Total{' '}
                    {draftQuestions.reduce((acc, q) => acc + (Number(q.marks) || marksPerQuestion), 0)} Marks ·{' '}
                    {unassignedAnswerCount === 0
                      ? 'All answer keys verified'
                      : `${unassignedAnswerCount} question(s) still need a correct option selected`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={editorKeyInputRef}
                    type="file"
                    accept="image/*,application/pdf,.pdf"
                    multiple
                    onChange={(e) => void handleApplyAnswerKeyImage(e.target.files)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={answerOcrLoading}
                    onClick={() => editorKeyInputRef.current?.click()}
                    className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-xs font-medium text-[var(--el-text)] cursor-pointer"
                  >
                    {answerOcrLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <span>{answerOcrLoading ? 'Reading Answer Sheet...' : 'Scan Answer Key Sheet'}</span>
                  </button>
                </div>
              </div>

              {/* Question Cards */}
              <div className="space-y-4">
                {draftQuestions.map((q, qIdx) => {
                  const needsAnswer = q.correctIndex < 0 || q.correctIndex > 3;
                  return (
                    <div
                      key={q.id}
                      className={`border rounded-2xl p-4 sm:p-5 space-y-4 ${
                        needsAnswer
                          ? 'border-amber-500/45 bg-amber-500/10'
                          : 'border-[var(--el-border-card)] bg-[var(--el-card)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="font-mono text-sm font-bold text-[var(--el-text)] tabular-nums">
                            Question #{qIdx + 1}
                          </span>
                          <input
                            type="text"
                            value={q.topic}
                            onChange={(e) =>
                              setDraftQuestions((prev) =>
                                prev.map((item, idx) => (idx === qIdx ? { ...item, topic: e.target.value } : item)),
                              )
                            }
                            placeholder="Topic"
                            className="px-2.5 py-1 rounded-lg border border-[var(--el-border-input)] text-base sm:text-xs text-[var(--el-text)] bg-[var(--el-input)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                          />
                          <select
                            value={q.difficulty}
                            onChange={(e) =>
                              setDraftQuestions((prev) =>
                                prev.map((item, idx) =>
                                  idx === qIdx ? { ...item, difficulty: e.target.value as DifficultyLevel } : item,
                                ),
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-[var(--el-border-input)] text-base sm:text-xs text-[var(--el-text)] bg-[var(--el-input)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                          >
                            <option value="Easy">Easy</option>
                            <option value="Medium">Medium</option>
                            <option value="Hard">Hard</option>
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setDraftQuestions((prev) =>
                              prev
                                .filter((_, idx) => idx !== qIdx)
                                .map((item, idx) => ({ ...item, number: idx + 1 })),
                            )
                          }
                          aria-label={`Delete question ${qIdx + 1}`}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-rose-700 dark:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        value={q.text}
                        onChange={(e) =>
                          setDraftQuestions((prev) =>
                            prev.map((item, idx) => (idx === qIdx ? { ...item, text: e.target.value } : item)),
                          )
                        }
                        placeholder="Question text..."
                        className="w-full p-3 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {q.options.map((opt, oIdx) => {
                          const isCorrect = q.correctIndex === oIdx;
                          return (
                            <div key={oIdx} className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftQuestions((prev) =>
                                    prev.map((item, idx) =>
                                      idx === qIdx ? { ...item, correctIndex: oIdx } : item,
                                    ),
                                  )
                                }
                                title={`Mark ${OPTION_LETTERS[oIdx]} as correct answer`}
                                className={`min-h-[44px] min-w-[44px] rounded-xl border font-mono text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                                  isCorrect
                                    ? 'bg-emerald-600 border-emerald-500 text-white'
                                    : 'bg-[var(--el-input)] border-[var(--el-border-input)] text-[var(--el-text-sec)] hover:bg-[var(--el-subtle-hover)] hover:text-[var(--el-text)]'
                                }`}
                              >
                                {OPTION_LETTERS[oIdx]}
                              </button>
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) =>
                                  setDraftQuestions((prev) =>
                                    prev.map((item, idx) => {
                                      if (idx !== qIdx) return item;
                                      const nextOpts = [...item.options] as [string, string, string, string];
                                      nextOpts[oIdx] = e.target.value;
                                      return { ...item, options: nextOpts };
                                    }),
                                  )
                                }
                                placeholder={`Option ${OPTION_LETTERS[oIdx]}`}
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        <div className="text-xs font-medium shrink-0">
                          {needsAnswer ? (
                            <span className="text-amber-700 dark:text-amber-300">Tap A, B, C, or D to set correct answer</span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              Correct Answer: Option {OPTION_LETTERS[q.correctIndex]}
                            </span>
                          )}
                        </div>
                        <input
                          type="text"
                          value={q.explanation}
                          onChange={(e) =>
                            setDraftQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx ? { ...item, explanation: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Optional solution explanation shown to students after submission..."
                          className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-xs text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Publish Bar */}
              <div className="pt-4 border-t border-[var(--el-border)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={pdfLimitActive && draftQuestions.length >= PDF_MAX_QUESTIONS}
                  onClick={handleAddBlankQuestion}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] disabled:opacity-50 text-sm font-medium text-[var(--el-text)] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {pdfLimitActive && draftQuestions.length >= PDF_MAX_QUESTIONS
                      ? `Max ${PDF_MAX_QUESTIONS} PDF Questions Reached`
                      : 'Add Question'}
                  </span>
                </button>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    disabled={savingStatus !== null}
                    onClick={() => handleSaveTest('draft')}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-sm font-medium text-[var(--el-text)] cursor-pointer"
                  >
                    {savingStatus === 'draft' ? 'Saving Draft...' : 'Save as Draft'}
                  </button>
                  <button
                    type="button"
                    disabled={savingStatus !== null}
                    onClick={() => handleSaveTest('published')}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] disabled:opacity-60 text-white text-sm font-semibold transition-all cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{savingStatus === 'published' ? 'Publishing...' : 'Publish Mock Test'}</span>
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* SUB-TAB 2: MANAGE TESTS */}
      {subTab === 'manage' && (
        <div className="space-y-4">
          {adminTests.length > 0 && (
            <section className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <FolderOpen className="w-5 h-5 text-[var(--el-accent-text)] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="font-display text-base font-semibold tracking-tight text-[var(--el-text)]">
                      Add Tests to Chapter
                    </h2>
                    <p className="text-xs text-[var(--el-text-sec)]">
                      Check any tests below, enter or select a target chapter, and assign them into that folder.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono px-2.5 py-1 rounded-lg bg-[var(--el-subtle)] border border-[var(--el-border)] text-[var(--el-text)] tabular-nums">
                    {selectedTestIdsForChapter.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedTestIdsForChapter(adminTests.map((t) => t.id))}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-[var(--el-text)] font-medium cursor-pointer"
                  >
                    Select All
                  </button>
                  {selectedTestIdsForChapter.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedTestIdsForChapter([])}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-[var(--el-text-sec)] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1">
                    Target Chapter
                  </label>
                  <input
                    type="text"
                    list="el-bulk-chapters"
                    value={bulkTargetChapter}
                    onChange={(e) => setBulkTargetChapter(e.target.value)}
                    placeholder="e.g. Pronoun, Percentage"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                  />
                  <datalist id="el-bulk-chapters">
                    {existingChaptersForBulk.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1">
                    Target Subject (Optional)
                  </label>
                  <input
                    type="text"
                    list="el-bulk-subjects"
                    value={bulkTargetSubject}
                    onChange={(e) => setBulkTargetSubject(e.target.value)}
                    placeholder="Keep each test's current subject"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                  />
                  <datalist id="el-bulk-subjects">
                    {existingSubjects.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>

                <button
                  type="button"
                  disabled={
                    bulkAssigning ||
                    selectedTestIdsForChapter.length === 0 ||
                    bulkTargetChapter.trim().length === 0
                  }
                  onClick={() => void handleBulkAssignToChapter()}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] disabled:opacity-50 text-white text-sm font-semibold transition-all cursor-pointer"
                >
                  {bulkAssigning ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FolderOpen className="w-4 h-4" />
                  )}
                  <span>
                    {bulkAssigning
                      ? 'Assigning...'
                      : `Add ${selectedTestIdsForChapter.length || ''} Test${selectedTestIdsForChapter.length === 1 ? '' : 's'} to Chapter`}
                  </span>
                </button>
              </div>

              {existingChaptersForBulk.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] font-medium text-[var(--el-text-muted)] mr-1">
                    Quick-pick chapter:
                  </span>
                  {existingChaptersForBulk.map((chap) => {
                    const isPicked = bulkTargetChapter.trim().toLowerCase() === chap.toLowerCase();
                    return (
                      <button
                        key={chap}
                        type="button"
                        onClick={() => setBulkTargetChapter(chap)}
                        className={`px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                          isPicked
                            ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] border-transparent text-white font-semibold'
                            : 'bg-[var(--el-subtle)] border-[var(--el-border-input)] text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:border-[var(--el-active-border)]'
                        }`}
                      >
                        {chap}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <section className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl divide-y divide-[var(--el-border)]">
            {adminTests.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm text-[var(--el-text-sec)]">No mock tests created yet.</p>
                <button
                  type="button"
                  onClick={() => setSubTab('ocr')}
                  className="mt-4 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-sm font-semibold transition-all cursor-pointer"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Upload First Question Paper</span>
                </button>
              </div>
            ) : (
              adminTests.map((t) => {
                const resolvedChapter = getTestChapter(t);
                const isSelectedForChapter = selectedTestIdsForChapter.includes(t.id);
                return (
                  <div
                    key={t.id}
                    className={`p-5 space-y-4 transition-colors ${
                      isSelectedForChapter ? 'bg-[var(--el-active-bg)]' : ''
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelectedForChapter}
                          onChange={() => handleToggleTestForChapter(t.id)}
                          aria-label={`Select ${t.title} for chapter assignment`}
                          className="mt-1.5 w-4 h-4 rounded border-[var(--el-border-input)] bg-[var(--el-input)] text-[#7B6EF6] focus:ring-[#7B6EF6] shrink-0 cursor-pointer"
                        />
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-xs text-[var(--el-text-sec)] tabular-nums flex-wrap">
                            <span className="font-semibold text-[var(--el-accent-text)]">
                              {t.subject} &gt; {resolvedChapter}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{t.questionCount} Questions</span>
                            <span aria-hidden="true">·</span>
                            <span>{t.durationMinutes} min</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              +{t.marksPerQuestion} / {t.negativeMarks > 0 ? `-${t.negativeMarks}` : '0'} neg
                            </span>
                            {typeof t.passingScorePercent === 'number' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Pass {t.passingScorePercent}%</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className={t.status === 'published' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-300 font-medium'}>
                              {t.status === 'published' ? 'Published' : 'Draft'}
                            </span>
                          </div>
                          <h3 className="font-display text-lg font-bold tracking-tight text-[var(--el-text)]">{t.title}</h3>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenQuickSettings(t)}
                          className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                            quickSettingsTestId === t.id
                              ? 'border-[var(--el-active-border)] bg-[var(--el-active-bg)] text-[var(--el-active-text)]'
                              : 'border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-[var(--el-text)]'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Settings</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleLoadTestForEdit(t)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-xs font-medium text-[var(--el-text)] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit Questions</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void toggleTestStatus(t, t.status === 'published' ? 'draft' : 'published')
                          }
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-xs font-medium text-[var(--el-text)] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{t.status === 'published' ? 'Unpublish' : 'Publish'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAnalyticsTestId(t.id);
                            setSubTab('analytics');
                          }}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-xs font-medium text-[var(--el-text)] cursor-pointer"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>Analytics</span>
                        </button>

                        {confirmDeleteId === t.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                void deleteMockTest(t.id);
                                setSelectedTestIdsForChapter((prev) => prev.filter((id) => id !== t.id));
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-medium cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[40px] px-3 py-2 rounded-xl border border-[var(--el-border-input)] text-xs text-[var(--el-text-sec)] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(t.id)}
                            className="min-h-[40px] inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {quickSettingsTestId === t.id && (
                      <div className="p-4 sm:p-5 rounded-xl bg-[var(--el-card)] border border-[var(--el-border-card)] space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1">Test Title</label>
                            <input
                              type="text"
                              value={qsTitle}
                              onChange={(e) => setQsTitle(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1">Subject</label>
                            <input
                              type="text"
                              list="el-qs-subjects"
                              value={qsSubject}
                              onChange={(e) => setQsSubject(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                            />
                            <datalist id="el-qs-subjects">
                              {existingSubjects.map((s) => (
                                <option key={s} value={s} />
                              ))}
                            </datalist>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1">Chapter</label>
                            <input
                              type="text"
                              list="el-qs-chapters"
                              value={qsChapter}
                              onChange={(e) => setQsChapter(e.target.value)}
                              placeholder="e.g. Pronoun"
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                            />
                            <datalist id="el-qs-chapters">
                              {getExistingChaptersForSubject(adminTests, qsSubject || undefined).map((c) => (
                                <option key={c} value={c} />
                              ))}
                            </datalist>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1">Time Limit (min)</label>
                            <input
                              type="number"
                              min={1}
                              max={300}
                              value={qsDuration}
                              onChange={(e) => setQsDuration(Math.max(1, Math.min(300, Number(e.target.value) || 30)))}
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] font-mono text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1">Marks / Question</label>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={qsMarks}
                              onChange={(e) => setQsMarks(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] font-mono text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1">Negative Marks</label>
                            <input
                              type="number"
                              min={0}
                              max={50}
                              step="0.25"
                              value={qsNegative}
                              onChange={(e) => setQsNegative(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] font-mono text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1">Passing Score (%)</label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={qsPassing}
                              onChange={(e) => setQsPassing(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] font-mono text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                            />
                          </div>
                          <div className="sm:col-span-2 lg:col-span-4">
                            <label className="block text-xs font-medium text-[var(--el-text-sec)] mb-1">Description</label>
                            <input
                              type="text"
                              value={qsDescription}
                              onChange={(e) => setQsDescription(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--el-text-sec)]">
                            <label className="inline-flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={qsShuffleQ}
                                onChange={(e) => setQsShuffleQ(e.target.checked)}
                                className="w-4 h-4 rounded border-[var(--el-border-input)] bg-[var(--el-input)] text-[#7B6EF6] focus:ring-[#7B6EF6]"
                              />
                              <span>Shuffle Questions</span>
                            </label>
                            <label className="inline-flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={qsShuffleOpt}
                                onChange={(e) => setQsShuffleOpt(e.target.checked)}
                                className="w-4 h-4 rounded border-[var(--el-border-input)] bg-[var(--el-input)] text-[#7B6EF6] focus:ring-[#7B6EF6]"
                              />
                              <span>Shuffle Options</span>
                            </label>
                            <label className="inline-flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={qsApplyMarksToAll}
                                onChange={(e) => setQsApplyMarksToAll(e.target.checked)}
                                className="w-4 h-4 rounded border-[var(--el-border-input)] bg-[var(--el-input)] text-[#7B6EF6] focus:ring-[#7B6EF6]"
                              />
                              <span>Update marks on all questions</span>
                            </label>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setQuickSettingsTestId(null)}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[var(--el-border-input)] bg-[var(--el-subtle)] text-xs font-medium text-[var(--el-text)] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={qsSaving}
                              onClick={() => void handleSaveQuickSettings(t)}
                              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] disabled:opacity-60 text-white text-xs font-semibold transition-all cursor-pointer"
                            >
                              {qsSaving ? 'Saving...' : 'Save Settings'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 3: ADMIN STUDENT PERFORMANCE ANALYTICS */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--el-text)]">
              Class &amp; Question Performance
            </h2>
            <select
              value={selectedAnalyticsTestId}
              onChange={(e) => setSelectedAnalyticsTestId(e.target.value)}
              aria-label="Filter analytics by test"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6]"
            >
              <option value="all">All Mock Tests</option>
              {adminTests.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-[var(--el-border)] border border-[var(--el-border)] rounded-2xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px tabular-nums">
            <div className="bg-[var(--el-panel)] p-5 sm:p-6">
              <div className="text-xs font-medium text-[var(--el-text-sec)]">Total Submissions</div>
              <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[var(--el-text)]">
                {analyticsData.filtered.length}
              </div>
            </div>
            <div className="bg-[var(--el-panel)] p-5 sm:p-6">
              <div className="text-xs font-medium text-[var(--el-text-sec)]">Average Score</div>
              <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[var(--el-accent-text)]">
                {analyticsData.avgPct}%
              </div>
            </div>
            <div className="bg-[var(--el-panel)] p-5 sm:p-6">
              <div className="text-xs font-medium text-[var(--el-text-sec)]">Highest Score</div>
              <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-emerald-700 dark:text-emerald-400">
                {analyticsData.topPct}%
              </div>
            </div>
            <div className="bg-[var(--el-panel)] p-5 sm:p-6">
              <div className="text-xs font-medium text-[var(--el-text-sec)]">Average Duration</div>
              <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[var(--el-text)]">
                {formatDuration(analyticsData.avgTime)}
              </div>
            </div>
          </div>

          {analyticsData.hardestQuestions.length > 0 && (
            <div className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl p-6 space-y-4">
              <h3 className="font-display text-base font-semibold tracking-tight text-[var(--el-text)]">
                Most Missed Questions
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {analyticsData.hardestQuestions.map((hq, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl border border-[var(--el-border-card)] bg-[var(--el-card)] flex items-center justify-between gap-4 tabular-nums">
                    <div className="min-w-0">
                      <div className="text-xs text-[var(--el-text-sec)] truncate">{hq.testTitle}</div>
                      <div className="text-sm font-semibold text-[var(--el-text)]">Question #{hq.qNum}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-rose-700 dark:text-rose-400">{hq.missRate}% missed</div>
                      <div className="text-[11px] text-[var(--el-text-muted)]">{hq.attempts} responses</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-[var(--el-panel)] border border-[var(--el-border)] rounded-2xl divide-y divide-[var(--el-border)]">
            {analyticsData.filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--el-text-sec)]">
                No student submissions recorded for this selection yet.
              </div>
            ) : (
              analyticsData.filtered.map((att) => {
                const matchedTest = adminTests.find((t) => t.id === att.testId);
                return (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => onInspectAttempt(att, matchedTest)}
                    className="w-full text-left p-4 sm:p-5 hover:bg-[var(--el-subtle)] transition-colors flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-[var(--el-text-sec)]">
                        {att.studentName} · {att.studentEmail} · {formatTimestamp(att.createdAt)}
                      </div>
                      <div className="font-display text-base font-semibold text-[var(--el-text)] truncate mt-0.5">
                        {att.testTitle}
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-mono text-base font-bold text-[var(--el-text)]">
                        {att.percentage}%
                      </div>
                      <div className="font-mono text-xs text-[var(--el-text-sec)]">
                        {att.score}/{att.totalMarks} · {formatDuration(att.timeTakenSeconds)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
