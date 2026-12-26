import { z } from 'zod';
import { UserRole } from '@mock/types';

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  rollNumber: z.string().trim().max(40).optional(),
  year: z.number().int().min(1).max(6).optional(),
  skills: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
});

export const adminCreateUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128).default('Welcome@123'),
  role: z.nativeEnum(UserRole),
  rollNumber: z.string().trim().max(40).optional(),
  orgId: z.string().optional(),
  departmentId: z.string().optional(),
  batchId: z.string().optional(),
  year: z.number().int().min(1).max(6).optional(),
  skills: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
  isActive: z.boolean().optional(),
});

export const adminUpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  password: z.string().min(8).max(128).optional(),
  role: z.nativeEnum(UserRole).optional(),
  rollNumber: z.string().trim().max(40).nullable().optional(),
  orgId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
  batchId: z.string().nullable().optional(),
  year: z.number().int().min(1).max(6).nullable().optional(),
  skills: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
  isActive: z.boolean().optional(),
});
