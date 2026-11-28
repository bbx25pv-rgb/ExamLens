export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';

export interface QuizQuestion {
  id: string;
  number: number;
  text: string;
  options: [string, string, string, string];
  topic: string;
  difficulty: DifficultyLevel;
  marks: number;
}

export interface AnswerEntry {
  questionId: string;
  correctIndex: number; // 0..3
  explanation: string;
}

export interface MockTest {
  id: string;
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
  questionCount: number;
  totalMarks: number;
  status: 'draft' | 'published';
  questions: QuizQuestion[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OcrDraftQuestion extends QuizQuestion {
  correctIndex: number; // -1 if unassigned yet
  explanation: string;
}

export interface TopicStat {
  topic: string;
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  accuracy: number;
}

export interface DifficultyStat {
  difficulty: DifficultyLevel;
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  accuracy: number;
}

export interface QuestionResponseRecord {
  questionId: string;
  questionNumber: number;
  selectedIndex: number; // -1 if skipped
  correctIndex: number;
  isCorrect: boolean;
  isSkipped: boolean;
  markedForReview: boolean;
  timeSpentSeconds: number;
  explanation?: string;
}

export interface TestAttempt {
  id: string;
  testId: string;
  testTitle: string;
  testSubject: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  score: number;
  totalMarks: number;
  percentage: number;
  accuracy: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  totalQuestions: number;
  timeTakenSeconds: number;
  durationMinutes: number;
  topicStats: TopicStat[];
  difficultyStats: DifficultyStat[];
  responses: QuestionResponseRecord[];
  status: 'completed';
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
