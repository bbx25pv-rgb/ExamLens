import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  auth,
  getSafeApiBaseUrl,
  handleFirestoreError,
  OperationType,
  requireDb,
} from './firebase';
import type {
  AnswerEntry,
  MockTest,
  OcrDraftQuestion,
  QuizQuestion,
  TestAttempt,
} from '../types/exam';
import { gradeAttempt } from './grading';

function sortByTimestampDesc<T extends { updatedAt?: unknown; createdAt?: unknown }>(items: T[]): T[] {
  const getMillis = (val: unknown): number => {
    if (!val) return 0;
    if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    return 0;
  };
  return [...items].sort((a, b) => {
    const aMs = getMillis(a.updatedAt ?? a.createdAt);
    const bMs = getMillis(b.updatedAt ?? b.createdAt);
    return bMs - aMs;
  });
}

export async function syncUserProfile(user: User): Promise<void> {
  const db = requireDb();
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Student').trim().slice(0, 120) || 'Student';
    const rawEmail = (user.email || '').trim();
    const email = (rawEmail.length >= 3 ? rawEmail : `${user.uid}@user.local`).slice(0, 256);
    const photoURL = (user.photoURL || '').slice(0, 500);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;

  // 1. Prefer server-verified admin status check (keeps admin email & logic off the client)
  try {
    const idToken = await user.getIdToken();
    const apiBase = getSafeApiBaseUrl();
    const resp = await fetch(`${apiBase}/api/auth/admin-status`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    const contentType = resp.headers.get('content-type') || '';
    if (resp.ok && contentType.includes('application/json')) {
      const data = (await resp.json()) as { isAdmin?: boolean };
      return Boolean(data.isAdmin);
    }
  } catch {
    // Fall back to Firestore rule check below when running without backend
  }

  // 2. Fallback: verify against Firestore /admins/{uid} or admin-only draft test list rule
  try {
    const db = requireDb();
    const adminDoc = await getDoc(doc(db, 'admins', user.uid));
    if (adminDoc.exists()) return true;

    const draftCheck = query(
      collection(db, 'tests'),
      where('status', '==', 'draft'),
      limit(1),
    );
    await getDocs(draftCheck);
    return true;
  } catch {
    return false;
  }
}

export function subscribePublishedTests(
  onData: (tests: MockTest[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const db = requireDb();
  const path = 'tests';
  const q = query(collection(db, path), where('status', '==', 'published'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as MockTest);
      onData(sortByTimestampDesc(list));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (err) {
        onError?.(err as Error);
      }
    },
  );
}

export function subscribeAllTestsAdmin(
  onData: (tests: MockTest[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const db = requireDb();
  const path = 'tests';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as MockTest);
      onData(sortByTimestampDesc(list));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (err) {
        onError?.(err as Error);
      }
    },
  );
}

export function subscribeMyAttempts(
  userId: string,
  onData: (attempts: TestAttempt[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const db = requireDb();
  const path = 'attempts';
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as TestAttempt);
      onData(sortByTimestampDesc(list));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (err) {
        onError?.(err as Error);
      }
    },
  );
}

export function subscribeAllAttemptsAdmin(
  onData: (attempts: TestAttempt[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const db = requireDb();
  const path = 'attempts';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as TestAttempt);
      onData(sortByTimestampDesc(list));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (err) {
        onError?.(err as Error);
      }
    },
  );
}

export async function getTestAnswerKeyAdmin(testId: string): Promise<AnswerEntry[]> {
  const db = requireDb();
  const path = `tests/${testId}/answerKeys/key`;
  try {
    const snap = await getDoc(doc(db, 'tests', testId, 'answerKeys', 'key'));
    if (!snap.exists()) return [];
    const data = snap.data() as { answers?: AnswerEntry[] };
    return data.answers ?? [];
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface SaveTestPayload {
  existingTestId?: string;
  title: string;
  subject: string;
  chapter?: string;
  description: string;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMarks: number;
  passingScorePercent?: number;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  status: 'draft' | 'published';
  draftQuestions: OcrDraftQuestion[];
}

export async function saveMockTestWithKey(payload: SaveTestPayload): Promise<string> {
  const db = requireDb();
  const user = auth?.currentUser;
  if (!user) throw new Error('You must be signed in as an admin.');

  const testId = payload.existingTestId || `test_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const sanitizedQuestions: QuizQuestion[] = payload.draftQuestions.slice(0, 150).map((q, idx) => ({
    id: (q.id || `q_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_'),
    number: idx + 1,
    text: q.text.trim().slice(0, 2000),
    options: [
      (q.options[0] || 'Option A').trim().slice(0, 500),
      (q.options[1] || 'Option B').trim().slice(0, 500),
      (q.options[2] || 'Option C').trim().slice(0, 500),
      (q.options[3] || 'Option D').trim().slice(0, 500),
    ],
    topic: (q.topic || payload.chapter || payload.subject || 'General').trim().slice(0, 80),
    difficulty: q.difficulty || 'Medium',
    marks: Math.max(1, Math.min(100, Number(q.marks) || payload.marksPerQuestion || 1)),
  }));

  const answers: AnswerEntry[] = payload.draftQuestions.slice(0, 150).map((q, idx) => ({
    questionId: sanitizedQuestions[idx].id,
    correctIndex: q.correctIndex >= 0 && q.correctIndex <= 3 ? q.correctIndex : 0,
    explanation: (q.explanation || '').trim().slice(0, 1000),
  }));

  const questionCount = sanitizedQuestions.length;
  const totalMarks = sanitizedQuestions.reduce((acc, q) => acc + q.marks, 0);

  const testRef = doc(db, 'tests', testId);
  const keyRef = doc(db, 'tests', testId, 'answerKeys', 'key');
  const testPath = `tests/${testId}`;

  const passingScorePercent = Math.max(
    0,
    Math.min(100, Number(payload.passingScorePercent ?? 40)),
  );
  const shuffleQuestions = Boolean(payload.shuffleQuestions);
  const shuffleOptions = Boolean(payload.shuffleOptions);
  const cleanChapter = (payload.chapter || '').trim().slice(0, 80);

  try {
    const existingSnap = payload.existingTestId ? await getDoc(testRef) : null;

    if (existingSnap && existingSnap.exists()) {
      await updateDoc(testRef, {
        title: payload.title.trim().slice(0, 160),
        subject: payload.subject.trim().slice(0, 80),
        chapter: cleanChapter,
        description: payload.description.trim().slice(0, 500),
        durationMinutes: Math.max(1, Math.min(300, Math.round(payload.durationMinutes))),
        marksPerQuestion: Math.max(1, Math.min(100, Number(payload.marksPerQuestion))),
        negativeMarks: Math.max(0, Math.min(50, Number(payload.negativeMarks))),
        passingScorePercent,
        shuffleQuestions,
        shuffleOptions,
        questionCount,
        totalMarks,
        status: payload.status,
        questions: sanitizedQuestions,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(testRef, {
        id: testId,
        title: payload.title.trim().slice(0, 160),
        subject: payload.subject.trim().slice(0, 80),
        chapter: cleanChapter,
        description: payload.description.trim().slice(0, 500),
        durationMinutes: Math.max(1, Math.min(300, Math.round(payload.durationMinutes))),
        marksPerQuestion: Math.max(1, Math.min(100, Number(payload.marksPerQuestion))),
        negativeMarks: Math.max(0, Math.min(50, Number(payload.negativeMarks))),
        passingScorePercent,
        shuffleQuestions,
        shuffleOptions,
        questionCount,
        totalMarks,
        status: payload.status,
        questions: sanitizedQuestions,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const keySnap = await getDoc(keyRef);
    if (keySnap.exists()) {
      await updateDoc(keyRef, {
        answers,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(keyRef, {
        testId,
        answers,
        createdBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    }

    return testId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, testPath);
  }
}

export async function updateTestSettingsAdmin(
  test: MockTest,
  settings: {
    title: string;
    subject: string;
    chapter?: string;
    description: string;
    durationMinutes: number;
    marksPerQuestion: number;
    negativeMarks: number;
    passingScorePercent: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    applyMarksToAllQuestions?: boolean;
  },
): Promise<void> {
  const db = requireDb();
  const path = `tests/${test.id}`;
  const cleanMarks = Math.max(1, Math.min(100, Number(settings.marksPerQuestion) || 1));
  const updatedQuestions = settings.applyMarksToAllQuestions
    ? test.questions.map((q) => ({ ...q, marks: cleanMarks }))
    : test.questions;
  const totalMarks = updatedQuestions.reduce((acc, q) => acc + q.marks, 0);
  const cleanChapter = (settings.chapter ?? test.chapter ?? '').trim().slice(0, 80);

  try {
    await updateDoc(doc(db, 'tests', test.id), {
      title: settings.title.trim().slice(0, 160),
      subject: settings.subject.trim().slice(0, 80),
      chapter: cleanChapter,
      description: settings.description.trim().slice(0, 500),
      durationMinutes: Math.max(1, Math.min(300, Math.round(settings.durationMinutes))),
      marksPerQuestion: cleanMarks,
      negativeMarks: Math.max(0, Math.min(50, Number(settings.negativeMarks) || 0)),
      passingScorePercent: Math.max(0, Math.min(100, Number(settings.passingScorePercent) || 0)),
      shuffleQuestions: Boolean(settings.shuffleQuestions),
      shuffleOptions: Boolean(settings.shuffleOptions),
      questions: updatedQuestions,
      totalMarks,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function assignTestsToChapterAdmin(
  tests: MockTest[],
  targetChapter: string,
  targetSubject?: string,
): Promise<void> {
  const db = requireDb();
  const cleanChapter = targetChapter.trim().slice(0, 80);
  const cleanSubject = (targetSubject || '').trim().slice(0, 80);
  if (cleanChapter.length < 1) {
    throw new Error('Please enter a chapter name.');
  }

  for (const test of tests) {
    const path = `tests/${test.id}`;
    try {
      const updatePayload: {
        chapter: string;
        subject?: string;
        updatedAt: ReturnType<typeof serverTimestamp>;
      } = {
        chapter: cleanChapter,
        updatedAt: serverTimestamp(),
      };
      if (cleanSubject.length >= 2) {
        updatePayload.subject = cleanSubject;
      }
      await updateDoc(doc(db, 'tests', test.id), updatePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function toggleTestStatus(test: MockTest, nextStatus: 'draft' | 'published'): Promise<void> {
  const db = requireDb();
  const path = `tests/${test.id}`;
  try {
    await updateDoc(doc(db, 'tests', test.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMockTest(testId: string): Promise<void> {
  const db = requireDb();
  const keyPath = `tests/${testId}/answerKeys/key`;
  const testPath = `tests/${testId}`;
  try {
    const keySnap = await getDoc(doc(db, 'tests', testId, 'answerKeys', 'key'));
    if (keySnap.exists()) {
      await deleteDoc(doc(db, 'tests', testId, 'answerKeys', 'key'));
    }
    await deleteDoc(doc(db, 'tests', testId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, keyPath + ' / ' + testPath);
  }
}

export async function submitAndGradeTest(params: {
  test: MockTest;
  selections: Record<string, number>;
  markedIds: Record<string, boolean>;
  questionTimes: Record<string, number>;
  totalTimeTakenSeconds: number;
}): Promise<TestAttempt> {
  const db = requireDb();
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Please sign in to submit and view your instant analytics.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before submitting your test.');
  }

  const { test, selections, markedIds, questionTimes, totalTimeTakenSeconds } = params;
  const submissionId = `${user.uid}_${test.id}`;
  const submissionPath = `submissions/${submissionId}`;
  const subRef = doc(db, 'submissions', submissionId);

  let alreadySubmitted = false;
  try {
    const existingSub = await getDoc(subRef);
    alreadySubmitted = existingSub.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, submissionPath);
  }

  if (!alreadySubmitted) {
    try {
      await setDoc(subRef, {
        userId: user.uid,
        testId: test.id,
        submittedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, submissionPath);
    }
  }

  let answers: AnswerEntry[] = [];
  const keyPath = `tests/${test.id}/answerKeys/key`;
  try {
    const keySnap = await getDoc(doc(db, 'tests', test.id, 'answerKeys', 'key'));
    if (keySnap.exists()) {
      const data = keySnap.data() as { answers?: AnswerEntry[] };
      answers = data.answers ?? [];
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, keyPath);
  }

  const cleanName =
    (user.displayName || user.email?.split('@')[0] || 'Student').trim().slice(0, 120) || 'Student';
  const rawEmail = (user.email || '').trim();
  const cleanEmail = (rawEmail.length >= 3 ? rawEmail : `${user.uid}@user.local`).slice(0, 256);

  const attemptId = `att_${user.uid.slice(0, 8)}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const graded = gradeAttempt({
    attemptId,
    test,
    answers,
    selections,
    markedIds,
    questionTimes,
    totalTimeTakenSeconds,
    userId: user.uid,
    studentName: cleanName,
    studentEmail: cleanEmail,
  });

  const attemptPath = `attempts/${attemptId}`;
  try {
    await setDoc(doc(db, 'attempts', attemptId), {
      ...graded,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, attemptPath);
  }

  return {
    ...graded,
    createdAt: new Date(),
  };
}

export async function fetchAttemptsForTestAdmin(testId: string): Promise<TestAttempt[]> {
  const db = requireDb();
  const path = 'attempts';
  try {
    const q = query(collection(db, path), where('testId', '==', testId));
    const snap = await getDocs(q);
    return sortByTimestampDesc(snap.docs.map((d) => d.data() as TestAttempt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
