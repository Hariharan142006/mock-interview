export enum GDSessionStatus {
  SCHEDULED = 'SCHEDULED',
  PREP = 'PREP',
  DISCUSSION = 'DISCUSSION',
  PEER_FEEDBACK = 'PEER_FEEDBACK',
  COMPLETED = 'COMPLETED',
}

export interface GDJoinLeaveLogDTO {
  action: 'JOIN' | 'LEAVE';
  timestamp: string;
}

export interface GDParticipantMetricDTO {
  studentId: string;
  studentName?: string;
  speakingTimeSec: number;
  joinLeaveLogs: GDJoinLeaveLogDTO[];
}

export interface GDFacultyEvaluationDTO {
  evaluatorId: string;
  evaluatorName?: string;
  studentId: string;
  scoresByCriterion: Record<string, number>;
  totalScore: number;
  comment?: string;
  submittedAt: string;
}

export interface GDPrivateNoteDTO {
  id: string;
  authorId: string;
  authorName?: string;
  studentId?: string;
  studentName?: string;
  content: string;
  updatedAt: string;
}

export interface GDPeerFeedbackDTO {
  toStudentId: string;
  clarity: number;
  teamwork: number;
  listening: number;
  totalScore: number;
}

export interface GDSessionDTO {
  id: string;
  title: string;
  batchId: string;
  topicId: string;
  topicTitle: string;
  topicPrompt: string;
  roomName: string;
  sessionCode: string;
  status: GDSessionStatus;
  prepSeconds: number;
  discussSeconds: number;
  maxParticipants: number;
  phaseEndsAt?: string;
  recordingEnabled: boolean;
  peerFeedbackEnabled: boolean;
  recordingAssetId?: string;
  facultyIds: string[];
  facultyMonitors?: Array<{ id: string; name: string; email: string }>;
  participantIds: string[];
  participants: Array<{ id: string; name: string; email: string }>;
  participantMetrics: GDParticipantMetricDTO[];
  facultyEvaluations: GDFacultyEvaluationDTO[];
  privateNotes?: GDPrivateNoteDTO[];
  peerAverages?: Record<string, { avgScore: number; count: number }>;
  rubricId?: string;
  createdAt: string;
}

export interface GDGlobalSettingsDTO {
  defaultPrepSeconds: number;
  defaultDiscussSeconds: number;
  minGroupSize: number;
  maxGroupSize: number;
  defaultPeerFeedbackEnabled: boolean;
  defaultRecordingEnabled: boolean;
}
