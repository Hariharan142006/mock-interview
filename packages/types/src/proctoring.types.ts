export type ProctoringViolationType =
  | 'TAB_SWITCH'
  | 'WINDOW_BLUR'
  | 'FULLSCREEN_EXIT'
  | 'COPY_PASTE'
  | 'NO_FACE'
  | 'MULTI_FACE'
  | 'SNAPSHOT';

export interface ProctoringEventDTO {
  id: string;
  attemptId: string;
  studentId: string;
  type: ProctoringViolationType;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  metadata?: Record<string, unknown>;
  snapshotAssetId?: string;
  createdAt: string;
}

export interface ProctoringRecordResultDTO {
  event: ProctoringEventDTO;
  violationCount: number;
  maxViolations: number;
  autoSubmitted: boolean;
}
