import type {
  AnswerEntry,
  DifficultyLevel,
  DifficultyStat,
  MockTest,
  QuestionResponseRecord,
  TestAttempt,
  TopicStat,
} from '../types/exam';

export interface GradeAttemptInput {
  attemptId: string;
  test: MockTest;
  answers: AnswerEntry[];
  selections: Record<string, number>;
  markedIds: Record<string, boolean>;
  questionTimes: Record<string, number>;
  totalTimeTakenSeconds: number;
  userId: string;
  studentName: string;
  studentEmail: string;
}

export function gradeAttempt(input: GradeAttemptInput): Omit<TestAttempt, 'createdAt'> {
  const {
    attemptId,
    test,
    answers,
    selections,
    markedIds,
    questionTimes,
    totalTimeTakenSeconds,
    userId,
    studentName,
    studentEmail,
  } = input;

  const answerMap = new Map<string, AnswerEntry>();
  for (const entry of answers) {
    answerMap.set(entry.questionId, entry);
  }

  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;
  let rawScore = 0;

  const topicMap = new Map<string, { total: number; correct: number; wrong: number; skipped: number }>();
  const diffMap = new Map<DifficultyLevel, { total: number; correct: number; wrong: number; skipped: number }>();

  const responses: QuestionResponseRecord[] = test.questions.map((q) => {
    const keyEntry = answerMap.get(q.id);
    const correctIndex = keyEntry ? keyEntry.correctIndex : 0;
    const selectedIndex = selections[q.id] ?? -1;
    const isSkipped = selectedIndex < 0;
    const isCorrect = !isSkipped && selectedIndex === correctIndex;
    const qMarks = Number.isFinite(q.marks) && q.marks > 0 ? q.marks : test.marksPerQuestion;

    if (isSkipped) {
      skippedCount += 1;
    } else if (isCorrect) {
      correctCount += 1;
      rawScore += qMarks;
    } else {
      wrongCount += 1;
      rawScore -= test.negativeMarks;
    }

    const topicName = (q.topic || test.subject || 'General').trim();
    const tBucket = topicMap.get(topicName) ?? { total: 0, correct: 0, wrong: 0, skipped: 0 };
    tBucket.total += 1;
    if (isSkipped) tBucket.skipped += 1;
    else if (isCorrect) tBucket.correct += 1;
    else tBucket.wrong += 1;
    topicMap.set(topicName, tBucket);

    const diffLevel: DifficultyLevel = q.difficulty || 'Medium';
    const dBucket = diffMap.get(diffLevel) ?? { total: 0, correct: 0, wrong: 0, skipped: 0 };
    dBucket.total += 1;
    if (isSkipped) dBucket.skipped += 1;
    else if (isCorrect) dBucket.correct += 1;
    else dBucket.wrong += 1;
    diffMap.set(diffLevel, dBucket);

    return {
      questionId: q.id,
      questionNumber: q.number,
      selectedIndex,
      correctIndex,
      isCorrect,
      isSkipped,
      markedForReview: Boolean(markedIds[q.id]),
      timeSpentSeconds: Math.max(0, Math.round(questionTimes[q.id] ?? 0)),
      explanation: keyEntry?.explanation ?? '',
    };
  });

  const attemptedCount = correctCount + wrongCount;
  const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 1000) / 10 : 0;
  const boundedScore = Math.round(rawScore * 100) / 100;
  const rawPercentage = test.totalMarks > 0 ? (boundedScore / test.totalMarks) * 100 : 0;
  const percentage = Math.max(0, Math.min(100, Math.round(rawPercentage * 10) / 10));

  const topicStats: TopicStat[] = Array.from(topicMap.entries()).map(([topic, b]) => {
    const topicAttempted = b.correct + b.wrong;
    return {
      topic,
      total: b.total,
      correct: b.correct,
      wrong: b.wrong,
      skipped: b.skipped,
      accuracy: topicAttempted > 0 ? Math.round((b.correct / topicAttempted) * 100) : 0,
    };
  });

  const order: DifficultyLevel[] = ['Easy', 'Medium', 'Hard'];
  const difficultyStats: DifficultyStat[] = order
    .filter((d) => diffMap.has(d))
    .map((difficulty) => {
      const b = diffMap.get(difficulty)!;
      const diffAttempted = b.correct + b.wrong;
      return {
        difficulty,
        total: b.total,
        correct: b.correct,
        wrong: b.wrong,
        skipped: b.skipped,
        accuracy: diffAttempted > 0 ? Math.round((b.correct / diffAttempted) * 100) : 0,
      };
    });

  return {
    id: attemptId,
    testId: test.id,
    testTitle: test.title,
    testSubject: test.subject,
    userId,
    studentName: studentName.slice(0, 120) || 'Student',
    studentEmail: studentEmail.slice(0, 256),
    score: boundedScore,
    totalMarks: test.totalMarks,
    percentage,
    accuracy,
    correctCount,
    wrongCount,
    skippedCount,
    totalQuestions: test.questions.length,
    timeTakenSeconds: Math.max(0, Math.round(totalTimeTakenSeconds)),
    durationMinutes: test.durationMinutes,
    topicStats,
    difficultyStats,
    responses,
    status: 'completed',
  };
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Just now';
  try {
    if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
      return (ts as { toDate: () => Date }).toDate().toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
    if (ts instanceof Date) {
      return ts.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  } catch {
    return 'Recent';
  }
  return 'Recent';
}
