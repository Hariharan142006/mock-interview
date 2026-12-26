import { RubricDTO } from './config.types';

export enum EvaluationStatus {
  PENDING = 'PENDING',
  IN_REVIEW = 'IN_REVIEW',
  COMPLETED = 'COMPLETED',
}

export interface EvaluationReviewDTO {
  evaluatorId: string;
  evaluatorName?: string;
  scoresByCriterion: Record<string, number>;
  totalScore: number;
  comment?: string;
  submittedAt: string;
}

export interface EvaluationTaskDTO {
  id: string;
  attemptId: string;
  studentId: string;
  studentName?: string;
  studentEmail?: string;
  batchId?: string;
  questionId: string;
  promptTitle: string;
  promptText: string;
  subType: 'SPEAKING' | 'WRITING';
  audioAssetId?: string;
  writingText?: string;
  wordCount?: number;
  rubric?: RubricDTO;
  doubleEvaluation: boolean;
  assignedEvaluators: string[];
  reviews: EvaluationReviewDTO[];
  status: EvaluationStatus;
  finalAveragedScore?: number;
  maxScore: number;
  createdAt: string;
  updatedAt: string;
}
