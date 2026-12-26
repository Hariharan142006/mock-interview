import { z } from 'zod';
import {
  DifficultyLevel,
  ProgrammingLanguage,
  QuestionSubType,
  ROUND_ALLOWED_SUBTYPES,
  RoundType,
} from '@mock/types';

const subQuestionSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(1),
  questionKind: z.enum(['MCQ', 'TRUE_FALSE', 'FILL_BLANK']),
  options: z.array(z.string()).optional(),
  correctAnswer: z.string().min(1),
  marks: z.number().min(0).default(1),
});

const testCaseSchema = z.object({
  input: z.string().default(''),
  expectedOutput: z.string(),
  isHidden: z.boolean().default(false),
});

const debugHintSchema = z.object({
  text: z.string().min(1),
  penalty: z.number().min(0).default(1),
});

const createQuestionBaseSchema = z.object({
  roundType: z.nativeEnum(RoundType),
  subType: z.nativeEnum(QuestionSubType),
  title: z.string().trim().min(2).max(200),
  prompt: z.string().min(1),
  difficulty: z.nativeEnum(DifficultyLevel).default(DifficultyLevel.MEDIUM),
  topics: z.array(z.string().trim()).default([]),
  tags: z.array(z.string().trim()).default([]),
  marks: z.number().min(0).default(1),
  negativeMarks: z.number().min(0).default(0),
  isActive: z.boolean().default(true),
  orgId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
  batchId: z.string().nullable().optional(),

  audioAssetId: z.string().nullable().optional(),
  imageAssetId: z.string().nullable().optional(),
  maxPlays: z.number().int().min(1).max(10).optional(),
  passage: z.string().optional(),
  subQuestions: z.array(subQuestionSchema).optional(),
  prepSeconds: z.number().int().min(0).optional(),
  durationSeconds: z.number().int().min(10).optional(),
  wordLimitMin: z.number().int().min(0).optional(),
  wordLimitMax: z.number().int().min(1).optional(),

  gdCategory: z.string().optional(),

  section: z.string().optional(),
  options: z.array(z.string()).optional(),
  correctOptionIndex: z.number().int().min(0).optional(),
  explanation: z.string().optional(),

  constraints: z.string().optional(),
  starterCodeByLang: z.record(z.string()).optional(),
  sampleCases: z.array(testCaseSchema).optional(),
  hiddenCases: z.array(testCaseSchema).optional(),
  timeLimitMs: z.number().int().min(200).max(15000).optional(),
  memoryLimitMb: z.number().int().min(32).max(1024).optional(),
  complexityNotes: z.string().optional(),

  language: z.nativeEnum(ProgrammingLanguage).optional(),
  buggyCode: z.string().optional(),
  fixedReferenceCode: z.string().optional(),
  knownBugsCount: z.number().int().min(1).optional(),
  hints: z.array(debugHintSchema).optional(),

  specText: z.string().optional(),
  hasDeliberateTrap: z.boolean().optional(),
  trapDescription: z.string().optional(),
});

export const createQuestionSchema = createQuestionBaseSchema.superRefine((data, ctx) => {
  const allowed = ROUND_ALLOWED_SUBTYPES[data.roundType];
  if (!allowed || !allowed.includes(data.subType)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['subType'],
      message: `Question type "${data.subType}" is not valid for Round ${data.roundType}`,
    });
  }
});

export const updateQuestionSchema = createQuestionBaseSchema
  .partial()
  .superRefine((data, ctx) => {
    if (data.roundType !== undefined && data.subType !== undefined) {
      const allowed = ROUND_ALLOWED_SUBTYPES[data.roundType];
      if (!allowed || !allowed.includes(data.subType)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['subType'],
          message: `Question type "${data.subType}" is not valid for Round ${data.roundType}`,
        });
      }
    }
  });

export const bulkImportJsonSchema = z.object({
  questions: z.array(createQuestionSchema).min(1).max(500),
});
