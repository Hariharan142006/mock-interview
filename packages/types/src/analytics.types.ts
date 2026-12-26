import { AttemptStatus, RoundType } from './round.types';

export interface MockSessionDTO {
  id: string;
  studentId: string;
  assignmentId?: string;
  roundOrder: RoundType[];
  currentRoundIndex: number;
  status: 'IN_PROGRESS' | 'ON_BREAK' | 'COMPLETED';
  breakEndsAt?: string;
  roundAttemptIds: string[];
  roundSummaries: Array<{
    roundType: RoundType;
    attemptId?: string;
    status?: AttemptStatus;
    score?: number;
    maxScore?: number;
    pct?: number;
  }>;
  gdScoreSummary?: {
    sessionId: string;
    title: string;
    score: number;
    maxScore: number;
    pct: number;
  };
  includedWeight?: number;
  totalConfiguredWeight?: number;
  isProvisional?: boolean;
  finalWeightedScore?: number;
  readinessRating?: string;
  startedAt: string;
  completedAt?: string;
}

export interface LeaderboardEntryDTO {
  rank: number;
  studentId: string;
  name: string;
  rollNumber?: string;
  batchName?: string;
  avgScorePct: number;
  roundsCompleted: number;
}

export interface StudentDashboardAnalyticsDTO {
  readinessScore: number | null;
  roundsCompleted: number;
  totalAttempts: number;
  skillRadar: Array<{ round: string; roundType: RoundType; scorePct: number }>;
}

export interface FacultyBatchAnalyticsDTO {
  batchId: string;
  batchName: string;
  totalStudents: number;
  attemptedStudents: number;
  roundAverages: Array<{ round: string; roundType: RoundType; avgPct: number; attempts: number }>;
  weakTopics: Array<{ topic: string; accuracyPct: number; attempts: number }>;
  nonAttempters: Array<{ id: string; name: string; email: string; rollNumber?: string }>;
  topPerformers: Array<{ studentId: string; name: string; avgScorePct: number }>;
}

export interface AdminAnalyticsDTO {
  totalUsers: number;
  totalAttempts: number;
  roundAverages: Array<{ round: string; roundType: RoundType; avgPct: number; attempts: number }>;
  departmentComparisons: Array<{ department: string; avgPct: number; attempts: number }>;
  questionDifficultyAccuracy: Array<{
    questionId: string;
    title: string;
    roundType: RoundType;
    difficulty: string;
    attempts: number;
    accuracyPct: number;
  }>;
}
