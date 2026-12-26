import { z } from 'zod';
import { GDSessionStatus } from '@mock/types';

export const createGDSessionSchema = z.object({
  title: z.string().trim().min(2).max(160),
  batchId: z.string().min(1),
  topicId: z.string().min(1),
  sessionCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,20}$/, 'Session code must be 4-20 alphanumeric/hyphen characters')
    .optional(),
  openJoinByCode: z.boolean().optional(),
  maxParticipants: z.number().int().min(2).max(20).optional(),
  facultyIds: z.array(z.string()).optional(),
  participantIds: z.array(z.string()).max(20).optional(),
  randomGroupSize: z.number().int().min(2).max(20).optional(),
  prepSeconds: z.number().int().min(15).max(900).optional(),
  discussSeconds: z.number().int().min(60).max(3600).optional(),
  recordingEnabled: z.boolean().optional(),
  peerFeedbackEnabled: z.boolean().optional(),
});

export const joinGDByCodeSchema = z.object({
  sessionCode: z.string().trim().min(3).max(24),
});

export const autoAllocateBatchSchema = z.object({
  titlePrefix: z.string().trim().min(2).max(120).default('GD Group'),
  batchId: z.string().min(1),
  topicId: z.string().min(1),
  groupSize: z.number().int().min(4).max(8).default(6),
  prepSeconds: z.number().int().min(15).max(900).optional(),
  discussSeconds: z.number().int().min(60).max(3600).optional(),
  recordingEnabled: z.boolean().optional(),
  peerFeedbackEnabled: z.boolean().optional(),
});

export const updateGDPhaseSchema = z.object({
  status: z.nativeEnum(GDSessionStatus),
});

export const updateGDSessionSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  batchId: z.string().min(1).optional(),
  topicId: z.string().min(1).optional(),
  sessionCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,20}$/, 'Session code must be 4-20 alphanumeric/hyphen characters')
    .optional(),
  maxParticipants: z.number().int().min(2).max(20).optional(),
  facultyIds: z.array(z.string()).optional(),
  participantIds: z.array(z.string()).max(20).optional(),
  prepSeconds: z.number().int().min(15).max(900).optional(),
  discussSeconds: z.number().int().min(60).max(3600).optional(),
  recordingEnabled: z.boolean().optional(),
  peerFeedbackEnabled: z.boolean().optional(),
  status: z.nativeEnum(GDSessionStatus).optional(),
});

export const gdPrivateNoteSchema = z.object({
  studentId: z.string().optional(),
  content: z.string().trim().min(1).max(2000),
});

export const gdTelemetrySchema = z.object({
  action: z.enum(['JOIN', 'LEAVE', 'SPEAKING_PULSE']),
  secondsDelta: z.number().min(0).max(60).optional(),
});

export const gdEvaluateParticipantSchema = z.object({
  studentId: z.string().min(1),
  scoresByCriterion: z.record(z.number().min(0)),
  comment: z.string().trim().max(1500).optional(),
});

export const gdPeerFeedbackSchema = z.object({
  toStudentId: z.string().min(1),
  clarity: z.number().min(1).max(5),
  teamwork: z.number().min(1).max(5),
  listening: z.number().min(1).max(5),
});

export const updateGDSettingsSchema = z.object({
  defaultPrepSeconds: z.number().int().min(15).max(900),
  defaultDiscussSeconds: z.number().int().min(60).max(3600),
  minGroupSize: z.number().int().min(4).max(8),
  maxGroupSize: z.number().int().min(4).max(8),
  defaultPeerFeedbackEnabled: z.boolean(),
  defaultRecordingEnabled: z.boolean(),
});
