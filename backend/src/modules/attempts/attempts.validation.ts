import { z } from 'zod';
import { ProgrammingLanguage, RoundType } from '@mock/types';

export const startAttemptSchema = z
  .object({
    assignmentId: z.string().min(1).optional(),
    roundType: z.nativeEnum(RoundType).optional(),
  })
  .refine((d) => Boolean(d.assignmentId) || d.roundType !== undefined, {
    message: 'Either assignmentId or roundType is required',
  });

export const autosaveAttemptSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        selectedOptionIndex: z.number().int().min(0).max(100).nullable().optional(),
        textAnswer: z.string().optional(),
        subAnswers: z.record(z.string()).optional(),
        audioAssetId: z.string().optional(),
        markedForReview: z.boolean().optional(),
        timeSpentSec: z.number().min(0).max(86_400).default(0),
        visited: z.boolean().default(true),
      })
    )
    .min(1),
});

export const codeExecutionSchema = z.object({
  questionId: z.string().min(1),
  language: z.nativeEnum(ProgrammingLanguage),
  code: z.string().min(1).max(100_000),
  customInput: z.string().max(10_000).optional(),
});

export const browserCodeSubmissionSchema = z.object({
  questionId: z.string().min(1),
  language: z.enum([ProgrammingLanguage.PYTHON]),
  code: z.string().min(1).max(100_000),
  execution: z.object({
    compileError: z.string().max(10_000).nullable(),
    results: z
      .array(
        z.object({
          stdout: z.string().max(20_000),
          stderr: z.string().max(10_000),
          exitCode: z.number().int(),
          timedOut: z.boolean(),
          durationMs: z.number().min(0),
        })
      )
      .max(200),
  }),
});

export const debugHintSchema = z.object({
  questionId: z.string().min(1),
});

export const audioPlaySchema = z.object({
  questionId: z.string().min(1),
});
