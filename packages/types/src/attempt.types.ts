import { DifficultyLevel, QuestionSubType } from './question.types';
import { AttemptStatus, RoundType } from './round.types';
import { AssessmentProctoringConfig, ProctoringPolicyDTO } from './config.types';

export enum AssignmentMode {
  SINGLE = 'SINGLE',
  MULTI_ROUND = 'MULTI_ROUND',
  FULL_MOCK = 'FULL_MOCK',
}

export interface TestAssignmentDTO {
  id: string;
  title: string;
  mode: AssignmentMode;
  roundType?: RoundType;
  rounds?: RoundType[];
  roundQuestionMap?: Record<string, string[]>;
  batchId: string;
  startWindow: string;
  endWindow: string;
  attemptLimit: number;
  doubleEvaluation: boolean;
  proctoring?: AssessmentProctoringConfig | null;
  attemptsUsed?: number;
  activeAttemptId?: string;
  activeMockSessionId?: string;
  createdAt: string;
}

export interface AssessmentRoundScoreDTO {
  roundType: RoundType;
  attemptId?: string;
  status: AttemptStatus | 'NOT_STARTED';
  finalScore?: number;
  maxPossibleScore?: number;
  originalScore?: number;
  overriddenScore?: number;
  overrideReason?: string;
  pct?: number;
  violationsCount: number;
  pendingEvalCount: number;
  startedAt?: string;
  submittedAt?: string;
}

export interface AssessmentStudentStatusDTO {
  studentId: string;
  name: string;
  email: string;
  rollNumber?: string;
  year?: number;
  skills?: string[];
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  attemptsUsed: number;
  currentRound?: RoundType;
  latestAttemptId?: string;
  latestAttemptStatus?: AttemptStatus;
  mockSessionId?: string;
  totalScore?: number;
  totalMaxScore?: number;
  scorePct?: number;
  readinessRating?: string;
  finalScore?: number;
  maxPossibleScore?: number;
  violationsCount: number;
  pendingEvalCount: number;
  roundScores: AssessmentRoundScoreDTO[];
  startedAt?: string;
  submittedAt?: string;
}

export interface AssessmentMonitorDTO {
  assignment: TestAssignmentDTO;
  batch: {
    id: string;
    name: string;
    academicYear: string;
    orgName?: string;
    deptName?: string;
  };
  totalStudents: number;
  startedStudents: number;
  inProgressCount: number;
  completedCount: number;
  avgScorePct: number;
  totalViolations: number;
  pendingEvalCount: number;
  evaluationTasks?: import('./evaluation.types').EvaluationTaskDTO[];
  students: AssessmentStudentStatusDTO[];
}

export interface RollbackAttemptRequestDTO {
  studentId: string;
  scope: 'FULL' | 'ROUND';
  mode: 'CLEAN' | 'REOPEN';
  roundType?: RoundType;
  reason: string;
}

export interface RollbackAttemptResponseDTO {
  studentId: string;
  scope: 'FULL' | 'ROUND';
  mode: 'CLEAN' | 'REOPEN';
  roundType?: RoundType;
  rolledBackAttemptIds: string[];
  mockSessionId?: string;
  statusAfter: 'NOT_STARTED' | 'IN_PROGRESS';
}

export interface SanitizedSubQuestionDTO {
  id: string;
  prompt: string;
  questionKind: 'MCQ' | 'TRUE_FALSE' | 'FILL_BLANK';
  options?: string[];
  marks: number;
}

export interface SanitizedQuestionDTO {
  id: string;
  roundType: RoundType;
  subType: QuestionSubType;
  title: string;
  prompt: string;
  difficulty: DifficultyLevel;
  topics: string[];
  marks: number;
  negativeMarks: number;
  section?: string;
  options?: string[];
  passage?: string;
  audioAssetId?: string;
  imageAssetId?: string;
  subQuestions?: SanitizedSubQuestionDTO[];
  maxPlays?: number;
  prepSeconds?: number;
  durationSeconds?: number;
  wordLimitMin?: number;
  wordLimitMax?: number;
  constraints?: string;
  starterCodeByLang?: Record<string, string>;
  sampleCases?: Array<{ input: string; expectedOutput: string }>;
  timeLimitMs?: number;
  memoryLimitMb?: number;
  language?: string;
  buggyCode?: string;
  hintsCount?: number;
  specText?: string;
}

export interface AttemptAnswerDTO {
  questionId: string;
  selectedOptionIndex?: number | null;
  textAnswer?: string;
  subAnswers?: Record<string, string>;
  audioAssetId?: string;
  audioPlayCount?: number;
  markedForReview?: boolean;
  timeSpentSec: number;
  visited: boolean;
}

export interface SectionScoreBreakdown {
  section: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  score: number;
  maxScore: number;
  accuracyPct: number;
}

export interface AttemptMetricsDTO {
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  wrongCount: number;
  accuracyPct: number;
  avgTimePerQuestionSec: number;
  batchPercentile?: number;
}

export interface RoundAttemptDTO {
  id: string;
  mockSessionId?: string;
  assignmentId?: string;
  studentId: string;
  batchId?: string;
  roundType: RoundType;
  attemptNumber: number;
  status: AttemptStatus;
  startedAt: string;
  expiresAt: string;
  serverNow: string;
  submittedAt?: string;
  questions: SanitizedQuestionDTO[];
  answers: AttemptAnswerDTO[];
  proctoringPolicy: ProctoringPolicyDTO;
  autoScore: number;
  manualScore?: number;
  finalScore: number;
  originalScore?: number;
  overriddenScore?: number;
  overrideReason?: string;
  maxPossibleScore: number;
  sectionBreakdown: SectionScoreBreakdown[];
  metrics?: AttemptMetricsDTO;
  codeSubmissions?: CodeSubmissionDTO[];
  hintsUsed?: Array<{ questionId: string; hintIndex: number; hintText: string; penalty: number }>;
}

export interface SubQuestionReviewDTO {
  id: string;
  prompt: string;
  questionKind: 'MCQ' | 'TRUE_FALSE' | 'FILL_BLANK';
  studentAnswer?: string;
  correctAnswer?: string;
  isCorrect: boolean;
  marksAwarded: number;
  maxMarks: number;
}

export interface QuestionReviewDTO {
  questionId: string;
  title: string;
  prompt: string;
  section?: string;
  options?: string[];
  selectedOptionIndex?: number;
  correctOptionIndex?: number;
  isCorrect: boolean;
  marksAwarded: number;
  explanation?: string;
  timeSpentSec: number;
  // Coding & Debugging review metadata
  subType?: QuestionSubType;
  submittedCode?: string;
  originalBuggyCode?: string;
  language?: string;
  passedCases?: number;
  totalCases?: number;
  complexityNotes?: string;
  // Round 1 LSRW review metadata
  subQuestionReviews?: SubQuestionReviewDTO[];
  evaluationStatus?: import('./evaluation.types').EvaluationStatus;
  submittedText?: string;
  audioAssetId?: string;
}

export interface TestCaseOutcomeDTO {
  caseIndex: number;
  isHidden: boolean;
  passed: boolean;
  input?: string;
  expectedOutput?: string;
  actualOutput?: string;
  stderr?: string;
  timedOut: boolean;
  durationMs: number;
}

export type CompilerExecutionMode =
  | 'backend-docker'
  | 'backend-native'
  | 'browser-pyodide';

export interface CodeExecutionResultDTO {
  compileError: string | null;
  passedCount: number;
  totalCount: number;
  scoreAwarded: number;
  executionMode?: CompilerExecutionMode;
  runnerName?: string;
  fallbackReason?: string;
  isCustomInput?: boolean;
  plagiarismFlagged?: boolean;
  plagiarismSimilarityPct?: number;
  cases: TestCaseOutcomeDTO[];
}

export interface CodeSubmissionDTO {
  questionId: string;
  language: string;
  code: string;
  passedCount: number;
  totalCount: number;
  runCount: number;
  scoreAwarded: number;
  simHash?: string;
  plagiarismFlagged?: boolean;
  plagiarismSimilarityPct?: number;
  lastSubmittedAt?: string;
}

export interface DebugHintResponseDTO {
  hintIndex: number;
  hintText: string;
  penalty: number;
  totalPenaltySoFar: number;
  remainingHints: number;
}

export interface AttemptResultDTO {
  attempt: RoundAttemptDTO;
  reviews: QuestionReviewDTO[];
  evaluationTasks?: import('./evaluation.types').EvaluationTaskDTO[];
  aiSessionLog?: import('./ai-round5.types').AISessionLogDTO;
}
