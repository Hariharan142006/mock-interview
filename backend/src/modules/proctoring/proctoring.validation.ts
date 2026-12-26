import { z } from 'zod';

export const recordProctoringEventSchema = z.object({
  type: z.enum([
    'TAB_SWITCH',
    'WINDOW_BLUR',
    'FULLSCREEN_EXIT',
    'COPY_PASTE',
    'NO_FACE',
    'MULTI_FACE',
    'SNAPSHOT',
  ]),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  metadata: z.record(z.unknown()).optional(),
  snapshotAssetId: z.string().optional(),
});
