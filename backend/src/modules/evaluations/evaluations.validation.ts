import { z } from 'zod';

export const submitEvaluationReviewSchema = z.object({
  scoresByCriterion: z.record(z.number().min(0)),
  comment: z.string().trim().max(2000).optional(),
});

export const overrideAttemptScoreSchema = z.object({
  overriddenScore: z.number().min(0),
  reason: z.string().trim().min(3).max(500),
});
