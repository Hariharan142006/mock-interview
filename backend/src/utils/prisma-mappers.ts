import {
  AIConfig,
  AISessionLog,
  Batch,
  Department,
  FullMockConfig,
  MediaAsset,
  Organization,
  ProctoringEvent,
  Question,
  RoundConfig,
  Rubric,
  TestAssignment,
  User,
} from '@prisma/client';
import {
  AICollaborationMetricsDTO,
  AIConfigDTO,
  AIProvider,
  AISessionEventType,
  AISessionLogDTO,
  AssessmentProctoringConfig,
  AssignmentMode,
  BatchDTO,
  DepartmentDTO,
  DifficultyLevel,
  FullMockConfigDTO,
  MediaAssetDTO,
  MediaCategory,
  OrganizationDTO,
  ProgrammingLanguage,
  ProctoringEventDTO,
  ProctoringPolicyDTO,
  ProctoringViolationType,
  QuestionDTO,
  QuestionSubType,
  RoundConfigDTO,
  RoundType,
  RubricDTO,
  RubricTargetType,
  TestAssignmentDTO,
  UserProfile,
  UserRole,
} from '@mock/types';

export function toUserProfile(user: User): UserProfile {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role as UserRole,
    rollNumber: user.rollNumber ?? undefined,
    orgId: user.orgId ?? undefined,
    departmentId: user.departmentId ?? undefined,
    batchId: user.batchId ?? undefined,
    year: user.year ?? undefined,
    skills: user.skills ?? [],
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : undefined,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function toOrganizationDTO(org: Organization): OrganizationDTO {
  return {
    id: org.id,
    name: org.name,
    code: org.code,
    domain: org.domain ?? undefined,
    isActive: org.isActive,
    createdAt: org.createdAt.toISOString(),
    updatedAt: org.updatedAt.toISOString(),
  };
}

export function toDepartmentDTO(dept: Department): DepartmentDTO {
  return {
    id: dept.id,
    orgId: dept.orgId,
    name: dept.name,
    code: dept.code,
    createdAt: dept.createdAt.toISOString(),
    updatedAt: dept.updatedAt.toISOString(),
  };
}

export function toBatchDTO(batch: Batch, studentCount?: number): BatchDTO {
  return {
    id: batch.id,
    orgId: batch.orgId,
    departmentId: batch.departmentId,
    name: batch.name,
    academicYear: batch.academicYear,
    facultyIds: batch.facultyIds ?? [],
    evaluatorIds: batch.evaluatorIds ?? [],
    doubleEvaluation: Boolean(batch.doubleEvaluation),
    studentCount,
    createdAt: batch.createdAt.toISOString(),
    updatedAt: batch.updatedAt.toISOString(),
  };
}

export function toProctoringPolicyDTO(policy: RoundConfig['proctoring']): ProctoringPolicyDTO {
  return {
    roundType: policy.roundType as RoundType,
    enabled: policy.enabled ?? true,
    fullscreenRequired: policy.fullscreenRequired,
    tabSwitchLimit: policy.tabSwitchLimit,
    blockCopyPaste: policy.blockCopyPaste,
    webcamSnapshotIntervalSec: policy.webcamSnapshotIntervalSec,
    multiFaceDetection: policy.multiFaceDetection,
    autoSubmitOnViolation: policy.autoSubmitOnViolation,
    maxViolations: policy.maxViolations,
  };
}

export function toRoundConfigDTO(cfg: RoundConfig): RoundConfigDTO {
  return {
    id: cfg.id,
    roundType: cfg.roundType as RoundType,
    enabled: cfg.enabled,
    durationSeconds: cfg.durationSeconds,
    sectionalTimers: (cfg.sectionalTimers as Record<string, number> | null) ?? undefined,
    questionCount: cfg.questionCount,
    sectionWeights: (cfg.sectionWeights as Record<string, number> | null) ?? undefined,
    negativeMarking: cfg.negativeMarking,
    passMarks: cfg.passMarks,
    attemptLimit: cfg.attemptLimit,
    adaptiveDifficulty: cfg.adaptiveDifficulty,
    maxAudioPlays: cfg.maxAudioPlays,
    proctoring: toProctoringPolicyDTO(cfg.proctoring),
    updatedAt: cfg.updatedAt.toISOString(),
  };
}

export function toFullMockConfigDTO(cfg: FullMockConfig): FullMockConfigDTO {
  return {
    id: cfg.id,
    orgId: cfg.orgId ?? undefined,
    roundOrder: cfg.roundOrder as RoundType[],
    breakSecondsBetweenRounds: cfg.breakSecondsBetweenRounds,
    weights: (cfg.weights as Record<string, number>) ?? {},
    passThreshold: cfg.passThreshold,
    readinessBands: cfg.readinessBands.map((b) => ({
      label: b.label,
      minScore: b.minScore,
    })),
    updatedAt: cfg.updatedAt.toISOString(),
  };
}

export function toRubricDTO(rubric: Rubric): RubricDTO {
  return {
    id: rubric.id,
    name: rubric.name,
    roundType: rubric.roundType as RoundType.COMMUNICATION | RoundType.GROUP_DISCUSSION,
    subType: rubric.subType as RubricTargetType,
    criteria: rubric.criteria.map((c) => ({
      key: c.key,
      label: c.label,
      description: c.description ?? undefined,
      maxMarks: c.maxMarks,
      weightage: c.weightage,
    })),
    isActive: rubric.isActive,
    createdAt: rubric.createdAt.toISOString(),
    updatedAt: rubric.updatedAt.toISOString(),
  };
}

export function toAIConfigDTO(ai: AIConfig): AIConfigDTO {
  return {
    id: ai.id,
    provider: ai.provider as AIProvider,
    model: ai.modelName,
    maskedApiKey: ai.maskedApiKey || '',
    hasApiKey: Boolean(ai.maskedApiKey),
    systemPromptTemplate: ai.systemPromptTemplate,
    evaluationRubricPrompt: ai.evaluationRubricPrompt,
    temperature: ai.temperature,
    maxTokensPerSession: ai.maxTokensPerSession,
    costPer1kInputUsd: ai.costPer1kInputUsd,
    costPer1kOutputUsd: ai.costPer1kOutputUsd,
    isActive: ai.isActive,
    updatedAt: ai.updatedAt.toISOString(),
  };
}

export function toMediaAssetDTO(asset: MediaAsset): MediaAssetDTO {
  return {
    id: asset.id,
    category: asset.category as MediaCategory,
    mimeType: asset.mimeType,
    originalName: asset.originalName,
    sizeBytes: asset.sizeBytes,
    streamUrl: `/api/v1/media/${asset.id}/stream`,
  };
}

export function toQuestionDTO(q: Question): QuestionDTO {
  return {
    id: q.id,
    questionGroupId: q.questionGroupId,
    version: q.version,
    isLatest: q.isLatest,
    roundType: q.roundType as RoundType,
    subType: q.subType as QuestionSubType,
    title: q.title,
    prompt: q.prompt,
    difficulty: q.difficulty as DifficultyLevel,
    topics: q.topics ?? [],
    tags: q.tags ?? [],
    marks: q.marks,
    negativeMarks: q.negativeMarks,
    isActive: q.isActive,
    orgId: q.orgId ?? undefined,
    departmentId: q.departmentId ?? undefined,
    batchId: q.batchId ?? undefined,
    audioAssetId: q.audioAssetId ?? undefined,
    imageAssetId: q.imageAssetId ?? undefined,
    maxPlays: q.maxPlays ?? undefined,
    passage: q.passage ?? undefined,
    subQuestions: (q.subQuestions ?? []).map((sq) => ({
      id: sq.id,
      prompt: sq.prompt,
      questionKind: sq.questionKind as 'MCQ' | 'TRUE_FALSE' | 'FILL_BLANK',
      options: sq.options ?? undefined,
      correctAnswer: sq.correctAnswer,
      marks: sq.marks,
    })),
    prepSeconds: q.prepSeconds ?? undefined,
    durationSeconds: q.durationSeconds ?? undefined,
    wordLimitMin: q.wordLimitMin ?? undefined,
    wordLimitMax: q.wordLimitMax ?? undefined,
    gdCategory: q.gdCategory ?? undefined,
    section: q.section ?? undefined,
    options: q.options ?? undefined,
    correctOptionIndex: q.correctOptionIndex ?? undefined,
    explanation: q.explanation ?? undefined,
    constraints: q.constraints ?? undefined,
    starterCodeByLang:
      (q.starterCodeByLang as Partial<Record<ProgrammingLanguage, string>> | null) ?? undefined,
    sampleCases: (q.sampleCases ?? []).map((c) => ({
      input: c.input,
      expectedOutput: c.expectedOutput,
      isHidden: c.isHidden,
    })),
    hiddenCases: (q.hiddenCases ?? []).map((c) => ({
      input: c.input,
      expectedOutput: c.expectedOutput,
      isHidden: c.isHidden,
    })),
    timeLimitMs: q.timeLimitMs ?? undefined,
    memoryLimitMb: q.memoryLimitMb ?? undefined,
    complexityNotes: q.complexityNotes ?? undefined,
    language: (q.language as ProgrammingLanguage | null) ?? undefined,
    buggyCode: q.buggyCode ?? undefined,
    fixedReferenceCode: q.fixedReferenceCode ?? undefined,
    knownBugsCount: q.knownBugsCount ?? undefined,
    hints: (q.hints ?? []).map((h) => ({ text: h.text, penalty: h.penalty })),
    specText: q.specText ?? undefined,
    hasDeliberateTrap: q.hasDeliberateTrap ?? undefined,
    trapDescription: q.trapDescription ?? undefined,
    createdAt: q.createdAt.toISOString(),
    updatedAt: q.updatedAt.toISOString(),
  };
}

export function toAssignmentDTO(a: TestAssignment): TestAssignmentDTO {
  const proctoring: AssessmentProctoringConfig | null = a.proctoring
    ? {
        enabled: a.proctoring.enabled ?? true,
        fullscreenRequired: a.proctoring.fullscreenRequired,
        tabSwitchLimit: a.proctoring.tabSwitchLimit,
        blockCopyPaste: a.proctoring.blockCopyPaste,
        webcamSnapshotIntervalSec: a.proctoring.webcamSnapshotIntervalSec,
        multiFaceDetection: a.proctoring.multiFaceDetection,
        autoSubmitOnViolation: a.proctoring.autoSubmitOnViolation,
        maxViolations: a.proctoring.maxViolations,
      }
    : null;

  return {
    id: a.id,
    title: a.title,
    mode: a.mode as AssignmentMode,
    roundType: (a.roundType as RoundType | null) ?? undefined,
    rounds: a.rounds.length > 0 ? (a.rounds as RoundType[]) : undefined,
    roundQuestionMap: (a.roundQuestionMap as Record<string, string[]> | null) ?? undefined,
    batchId: a.batchId,
    startWindow: a.startWindow.toISOString(),
    endWindow: a.endWindow.toISOString(),
    attemptLimit: a.attemptLimit,
    doubleEvaluation: a.doubleEvaluation,
    proctoring,
    createdAt: a.createdAt.toISOString(),
  };
}

export function toProctoringEventDTO(e: ProctoringEvent): ProctoringEventDTO {
  return {
    id: e.id,
    attemptId: e.attemptId,
    studentId: e.studentId,
    type: e.type as ProctoringViolationType,
    severity: e.severity as 'LOW' | 'MEDIUM' | 'HIGH',
    metadata: (e.metadata as Record<string, unknown> | null) ?? undefined,
    snapshotAssetId: e.snapshotAssetId ?? undefined,
    createdAt: e.createdAt.toISOString(),
  };
}

export function toAISessionLogDTO(log: AISessionLog): AISessionLogDTO {
  return {
    id: log.id,
    attemptId: log.attemptId,
    studentId: log.studentId,
    questionId: log.questionId,
    events: (log.events ?? []).map((ev) => ({
      seq: ev.seq,
      type: ev.type as AISessionEventType,
      content: ev.content,
      codeSnapshot: ev.codeSnapshot ?? undefined,
      language: ev.language ?? undefined,
      passedCount: ev.passedCount ?? undefined,
      totalCount: ev.totalCount ?? undefined,
      timestamp: ev.timestamp.toISOString(),
    })),
    collaborationMetrics:
      (log.collaborationMetrics as AICollaborationMetricsDTO | null) ?? undefined,
    outcomeScore: log.outcomeScore,
    collabScore: log.collabScore,
  };
}
