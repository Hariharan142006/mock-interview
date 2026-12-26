import { z } from 'zod';
import { PortalType } from '@mock/types';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  rollNumber: z.string().trim().max(40).optional(),
  year: z.number().int().min(1).max(6).optional(),
  skills: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
});

export const loginSchema = z
  .object({
    email: z.string().trim().min(1).toLowerCase(),
    password: z.string().min(1),
    portal: z.nativeEnum(PortalType),
  })
  .superRefine((data, ctx) => {
    if (
      data.portal === PortalType.CANDIDATE &&
      !z.string().email().safeParse(data.email).success
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email'],
        message: 'Invalid email address',
      });
    }
  });

export const refreshSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});
