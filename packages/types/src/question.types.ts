import { RoundType } from './round.types';

export enum QuestionSubType {
  LISTENING = 'LISTENING',
  READING = 'READING',
  SPEAKING = 'SPEAKING',
  WRITING = 'WRITING',
  GD_TOPIC = 'GD_TOPIC',
  MCQ = 'MCQ',
  CODING = 'CODING',
  DEBUGGING = 'DEBUGGING',
  AI_CODING = 'AI_CODING',
  APTITUDE = 'APTITUDE',
}

export const ROUND_ALLOWED_SUBTYPES: Record<RoundType, QuestionSubType[]> = {
  [RoundType.COMMUNICATION]: [
    QuestionSubType.LISTENING,
    QuestionSubType.READING,
    QuestionSubType.SPEAKING,
    QuestionSubType.WRITING,
  ],
  [RoundType.GROUP_DISCUSSION]: [QuestionSubType.GD_TOPIC],
  [RoundType.TECHNICAL]: [QuestionSubType.MCQ, QuestionSubType.CODING],
  [RoundType.DEBUGGING]: [QuestionSubType.DEBUGGING],
  [RoundType.AI_CODING]: [QuestionSubType.AI_CODING],
  [RoundType.APTITUDE]: [QuestionSubType.APTITUDE],
};

export type MediaCategory =
  | 'LISTENING_AUDIO'
  | 'SPEAKING_RECORDING'
  | 'PROMPT_IMAGE'
  | 'SNAPSHOT'
  | 'GD_RECORDING';

export interface MediaAssetDTO {
  id: string;
  category: MediaCategory;
  mimeType: string;
  originalName: string;
  sizeBytes: number;
  streamUrl: string;
}

export enum DifficultyLevel {
  EASY = 'EASY',
  MEDIUM = 'MEDIUM',
  HARD = 'HARD',
}

export enum AptitudeSection {
  QUANT = 'QUANT',
  LOGICAL = 'LOGICAL',
  VERBAL = 'VERBAL',
  DI = 'DI',
}

export enum ProgrammingLanguage {
  JAVA = 'java',
  PYTHON = 'python',
  CSHARP = 'csharp',
}

export interface SubQuestionDTO {
  id: string;
  prompt: string;
  questionKind: 'MCQ' | 'TRUE_FALSE' | 'FILL_BLANK';
  options?: string[];
  correctAnswer: string;
  marks: number;
}

export interface TestCaseDTO {
  input: string;
  expectedOutput: string;
  isHidden: boolean;
}

export interface DebugHintDTO {
  text: string;
  penalty: number;
}

export interface QuestionDTO {
  id: string;
  questionGroupId: string;
  version: number;
  isLatest: boolean;
  roundType: RoundType;
  subType: QuestionSubType;
  title: string;
  prompt: string;
  difficulty: DifficultyLevel;
  topics: string[];
  tags: string[];
  marks: number;
  negativeMarks: number;
  isActive: boolean;
  orgId?: string;
  departmentId?: string;
  batchId?: string;

  // Round 1
  audioAssetId?: string;
  imageAssetId?: string;
  maxPlays?: number;
  passage?: string;
  subQuestions?: SubQuestionDTO[];
  prepSeconds?: number;
  durationSeconds?: number;
  wordLimitMin?: number;
  wordLimitMax?: number;

  // Round 2
  gdCategory?: string;

  // Round 3A & 6
  section?: AptitudeSection | string;
  options?: string[];
  correctOptionIndex?: number;
  explanation?: string;

  // Round 3B, 4, 5
  constraints?: string;
  starterCodeByLang?: Partial<Record<ProgrammingLanguage, string>>;
  sampleCases?: TestCaseDTO[];
  hiddenCases?: TestCaseDTO[];
  timeLimitMs?: number;
  memoryLimitMb?: number;
  complexityNotes?: string;

  // Round 4 specific
  language?: ProgrammingLanguage;
  buggyCode?: string;
  fixedReferenceCode?: string;
  knownBugsCount?: number;
  hints?: DebugHintDTO[];

  // Round 5 specific
  specText?: string;
  hasDeliberateTrap?: boolean;
  trapDescription?: string;

  createdAt: string;
  updatedAt: string;
}
