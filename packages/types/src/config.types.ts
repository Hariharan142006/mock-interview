import { RoundType } from './round.types';

export interface ProctoringPolicyDTO {
  roundType: RoundType;
  enabled?: boolean;
  fullscreenRequired: boolean;
  tabSwitchLimit: number;
  blockCopyPaste: boolean;
  webcamSnapshotIntervalSec: number;
  multiFaceDetection: boolean;
  autoSubmitOnViolation: boolean;
  maxViolations: number;
}

export interface AssessmentProctoringConfig {
  enabled: boolean;
  fullscreenRequired: boolean;
  tabSwitchLimit: number;
  blockCopyPaste: boolean;
  webcamSnapshotIntervalSec: number;
  multiFaceDetection: boolean;
  autoSubmitOnViolation: boolean;
  maxViolations: number;
}

export interface RoundConfigDTO {
  id: string;
  roundType: RoundType;
  enabled: boolean;
  durationSeconds: number;
  sectionalTimers?: Record<string, number>;
  questionCount: number;
  sectionWeights?: Record<string, number>;
  negativeMarking: boolean;
  passMarks: number;
  attemptLimit: number;
  adaptiveDifficulty: boolean;
  maxAudioPlays: number;
  proctoring: ProctoringPolicyDTO;
  updatedAt: string;
}

export interface ReadinessBandDTO {
  label: string;
  minScore: number;
}

export interface FullMockConfigDTO {
  id: string;
  orgId?: string;
  roundOrder: RoundType[];
  breakSecondsBetweenRounds: number;
  weights: Record<string, number>;
  passThreshold: number;
  readinessBands: ReadinessBandDTO[];
  updatedAt: string;
}

export interface RubricCriterionDTO {
  key: string;
  label: string;
  description?: string;
  maxMarks: number;
  weightage: number;
}

export type RubricTargetType = 'SPEAKING' | 'WRITING' | 'GD';

export interface RubricDTO {
  id: string;
  name: string;
  roundType: RoundType.COMMUNICATION | RoundType.GROUP_DISCUSSION;
  subType: RubricTargetType;
  criteria: RubricCriterionDTO[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogDTO {
  _id: string;
  actorId?: {
    _id: string;
    name: string;
    email: string;
    role: string;
  };
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  ip?: string;
  createdAt: string;
}
