import { z } from 'zod';
import { AssignmentMode, RoundType } from '@mock/types';

export const assessmentProctoringSchema = z.object({
  enabled: z.boolean().default(true),
  fullscreenRequired: z.boolean().default(true),
  tabSwitchLimit: z.number().int().min(0).max(50).default(3),
  blockCopyPaste: z.boolean().default(true),
  webcamSnapshotIntervalSec: z.number().int().min(5).max(300).default(30),
  multiFaceDetection: z.boolean().default(false),
  autoSubmitOnViolation: z.boolean().default(true),
  maxViolations: z.number().int().min(1).max(100).default(5),
});

export const createAssignmentSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    mode: z.nativeEnum(AssignmentMode).default(AssignmentMode.SINGLE),
    roundType: z.nativeEnum(RoundType).optional(),
    rounds: z.array(z.nativeEnum(RoundType)).min(1).max(6).optional(),
    roundQuestionMap: z.record(z.array(z.string().min(1))).optional(),
    batchId: z.string().min(1),
    startWindow: z.string().datetime(),
    endWindow: z.string().datetime(),
    attemptLimit: z.number().int().min(1).max(20).default(1),
    doubleEvaluation: z.boolean().default(false),
    proctoring: assessmentProctoringSchema.nullable().optional(),
  })
  .refine((d) => new Date(d.endWindow).getTime() > new Date(d.startWindow).getTime(), {
    message: 'endWindow must be after startWindow',
    path: ['endWindow'],
  })
  .refine(
    (d) =>
      d.mode !== AssignmentMode.SINGLE ||
      d.roundType !== undefined ||
      (d.rounds !== undefined && d.rounds.length > 0),
    {
      message: 'roundType is required for SINGLE mode assignments',
      path: ['roundType'],
    }
  )
  .refine(
    (d) => d.mode !== AssignmentMode.MULTI_ROUND || (d.rounds !== undefined && d.rounds.length > 0),
    {
      message: 'Select at least one round for MULTI_ROUND assessments',
      path: ['rounds'],
    }
  );

export const updateAssignmentSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    mode: z.nativeEnum(AssignmentMode).optional(),
    roundType: z.nativeEnum(RoundType).optional(),
    rounds: z.array(z.nativeEnum(RoundType)).min(1).max(6).optional(),
    roundQuestionMap: z.record(z.array(z.string().min(1))).optional(),
    batchId: z.string().min(1).optional(),
    startWindow: z.string().datetime().optional(),
    endWindow: z.string().datetime().optional(),
    attemptLimit: z.number().int().min(1).max(20).optional(),
    doubleEvaluation: z.boolean().optional(),
    proctoring: assessmentProctoringSchema.nullable().optional(),
  })
  .refine(
    (d) => {
      if (!d.startWindow || !d.endWindow) return true;
      return new Date(d.endWindow).getTime() > new Date(d.startWindow).getTime();
    },
    {
      message: 'endWindow must be after startWindow',
      path: ['endWindow'],
    }
  );

export const assignRoundQuestionsSchema = z.object({
  roundQuestionMap: z.record(z.array(z.string().min(1))),
});

export const rollbackAttemptSchema = z
  .object({
    studentId: z.string().min(1),
    scope: z.enum(['FULL', 'ROUND']),
    mode: z.enum(['CLEAN', 'REOPEN']),
    roundType: z.nativeEnum(RoundType).optional(),
    reason: z.string().trim().min(3, 'Reason must be at least 3 characters').max(500),
  })
  .refine((d) => d.scope === 'FULL' || d.roundType !== undefined, {
    message: 'roundType is required when scope is ROUND',
    path: ['roundType'],
  });
