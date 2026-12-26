export enum AIProvider {
  OPENAI = 'OPENAI',
  ANTHROPIC = 'ANTHROPIC',
  GEMINI = 'GEMINI',
  OPENAI_COMPATIBLE = 'OPENAI_COMPATIBLE',
}

export interface AIConfigDTO {
  id: string;
  provider: AIProvider;
  model: string;
  maskedApiKey: string;
  hasApiKey: boolean;
  systemPromptTemplate: string;
  evaluationRubricPrompt: string;
  temperature: number;
  maxTokensPerSession: number;
  costPer1kInputUsd: number;
  costPer1kOutputUsd: number;
  isActive: boolean;
  updatedAt: string;
}

export interface AIUsageSummaryDTO {
  totalRequests: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalCostUsd: number;
  byModel: Array<{
    provider: string;
    model: string;
    requests: number;
    tokens: number;
    costUsd: number;
  }>;
}

export type AISessionEventType =
  | 'PROMPT'
  | 'AI_RESPONSE'
  | 'CODE_ACCEPT'
  | 'CODE_EDIT'
  | 'RUN';

export interface AISessionEventDTO {
  seq: number;
  type: AISessionEventType;
  content: string;
  codeSnapshot?: string;
  language?: string;
  passedCount?: number;
  totalCount?: number;
  timestamp: string;
}

export interface AICollaborationMetricsDTO {
  promptCount: number;
  promptClarityScore: number;
  iterativeRefinementScore: number;
  verificationRateScore: number;
  trapCaughtScore: number;
  overReliancePenalty: number;
  finalCollabScore: number;
  feedback: string;
}

export interface AISessionLogDTO {
  id: string;
  attemptId: string;
  studentId: string;
  questionId: string;
  events: AISessionEventDTO[];
  collaborationMetrics?: AICollaborationMetricsDTO;
  outcomeScore: number;
  collabScore: number;
}
