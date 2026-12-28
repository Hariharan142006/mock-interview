import { z } from 'zod';

export const aiPromptSchema = z.object({
  questionId: z.string().min(1),
  prompt: z.string().trim().min(1).max(4000),
  currentCode: z.string().default(''),
  language: z.string().default('python'),
});

export const aiEventSchema = z.object({
  questionId: z.string().min(1),
  type: z.enum(['CODE_ACCEPT', 'CODE_EDIT', 'RUN']),
  codeSnapshot: z.string(),
  language: z.string().optional(),
  content: z.string().optional(),
  passedCount: z.number().int().min(0).optional(),
  totalCount: z.number().int().min(0).optional(),
});
