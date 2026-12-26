import { z } from 'zod';
import { AIProvider, RoundType } from '@mock/types';

export const proctoringPolicySchema = z.object({
  enabled: z.boolean().optional(),
  fullscreenRequired: z.boolean(),
  tabSwitchLimit: z.number().int().min(0).max(50),
  blockCopyPaste: z.boolean(),
  webcamSnapshotIntervalSec: z.number().int().min(5).max(300),
  multiFaceDetection: z.boolean(),
  autoSubmitOnViolation: z.boolean(),
  maxViolations: z.number().int().min(1).max(100),
});

export const updateRoundConfigSchema = z.object({
  enabled: z.boolean().optional(),
  durationSeconds: z.number().int().min(60).max(14400).optional(),
  sectionalTimers: z.record(z.number().int().min(30)).optional(),
  questionCount: z.number().int().min(1).max(200).optional(),
  sectionWeights: z.record(z.number().min(0)).optional(),
  negativeMarking: z.boolean().optional(),
  passMarks: z.number().min(0).max(100).optional(),
  attemptLimit: z.number().int().min(1).max(50).optional(),
  adaptiveDifficulty: z.boolean().optional(),
  maxAudioPlays: z.number().int().min(1).max(10).optional(),
  proctoring: proctoringPolicySchema.optional(),
});

export const updateFullMockConfigSchema = z
  .object({
    roundOrder: z.array(z.nativeEnum(RoundType)).min(1).max(6),
    breakSecondsBetweenRounds: z.number().int().min(0).max(1800),
    weights: z.record(z.number().min(0).max(100)),
    passThreshold: z.number().min(0).max(100),
    readinessBands: z
      .array(
        z.object({
          label: z.string().min(1),
          minScore: z.number().min(0).max(100),
        })
      )
      .min(1),
  })
  .refine(
    (data) => {
      const total = data.roundOrder.reduce((sum, r) => sum + (data.weights[String(r)] ?? 0), 0);
      return Math.abs(total - 100) < 0.01;
    },
    {
      message: 'Full mock weights across enabled roundOrder must sum to exactly 100',
      path: ['weights'],
    }
  );

export const createRubricSchema = z.object({
  name: z.string().trim().min(2).max(120),
  roundType: z.union([
    z.literal(RoundType.COMMUNICATION),
    z.literal(RoundType.GROUP_DISCUSSION),
  ]),
  subType: z.enum(['SPEAKING', 'WRITING', 'GD']),
  criteria: z
    .array(
      z.object({
        key: z.string().trim().min(1),
        label: z.string().trim().min(1),
        description: z.string().optional(),
        maxMarks: z.number().min(1).max(100),
        weightage: z.number().min(0).max(100),
      })
    )
    .min(1),
  isActive: z.boolean().default(true),
});

export const updateRubricSchema = createRubricSchema.partial();

export const updateRound5AIConfigSchema = z.object({
  provider: z.nativeEnum(AIProvider),
  model: z.string().trim().min(1).max(120),
  apiKey: z.string().trim().min(4).optional(),
  systemPromptTemplate: z.string().trim().min(10).max(4000),
  evaluationRubricPrompt: z.string().trim().min(10).max(4000),
  temperature: z.number().min(0).max(1.5).default(0.3),
  maxTokensPerSession: z.number().int().min(500).max(100000).default(12000),
  costPer1kInputUsd: z.number().min(0).default(0.00015),
  costPer1kOutputUsd: z.number().min(0).default(0.0006),
  isActive: z.boolean().default(true),
});
