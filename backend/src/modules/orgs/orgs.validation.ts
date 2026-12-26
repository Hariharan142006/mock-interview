import { z } from 'zod';

export const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(160),
  code: z.string().trim().min(2).max(32).toUpperCase(),
  domain: z.string().trim().toLowerCase().optional(),
  isActive: z.boolean().optional(),
});

export const updateOrgSchema = createOrgSchema.partial();

export const createDepartmentSchema = z.object({
  orgId: z.string().min(1),
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(24).toUpperCase(),
});

export const updateDepartmentSchema = createDepartmentSchema.partial();

export const createBatchSchema = z.object({
  orgId: z.string().min(1),
  departmentId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  academicYear: z.string().trim().min(4).max(20),
  facultyIds: z.array(z.string()).optional(),
  evaluatorIds: z.array(z.string()).optional(),
  doubleEvaluation: z.boolean().optional(),
});

export const updateBatchSchema = createBatchSchema.partial();

export const updateBatchEvaluatorsSchema = z.object({
  evaluatorIds: z.array(z.string()),
  facultyIds: z.array(z.string()).optional(),
  doubleEvaluation: z.boolean().optional(),
});

export const facultyCreateBatchSchema = z.object({
  name: z.string().trim().min(2).max(80),
  academicYear: z.string().trim().min(4).max(20),
  orgId: z.string().optional(),
  departmentId: z.string().optional(),
});
