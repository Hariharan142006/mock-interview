import { Prisma } from '@prisma/client';
import {
  AIConfigDTO,
  AIProvider,
  FullMockConfigDTO,
  ProctoringPolicyDTO,
  RoundConfigDTO,
  RoundType,
  RubricDTO,
} from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { cryptoService } from '../../services/crypto.service';
import { AppError } from '../../utils/AppError';
import { withDbLock } from '../../utils/dbLock';
import {
  toAIConfigDTO,
  toFullMockConfigDTO,
  toProctoringPolicyDTO,
  toRoundConfigDTO,
  toRubricDTO,
} from '../../utils/prisma-mappers';

const DEFAULT_ROUND_DEFAULTS: Record<
  RoundType,
  { durationSeconds: number; questionCount: number; passMarks: number }
> = {
  [RoundType.COMMUNICATION]: { durationSeconds: 2400, questionCount: 8, passMarks: 50 },
  [RoundType.GROUP_DISCUSSION]: { durationSeconds: 1200, questionCount: 1, passMarks: 50 },
  [RoundType.TECHNICAL]: { durationSeconds: 3600, questionCount: 22, passMarks: 50 },
  [RoundType.DEBUGGING]: { durationSeconds: 1800, questionCount: 3, passMarks: 50 },
  [RoundType.AI_CODING]: { durationSeconds: 2400, questionCount: 1, passMarks: 50 },
  [RoundType.APTITUDE]: { durationSeconds: 2700, questionCount: 30, passMarks: 45 },
};

const DEFAULT_FULL_MOCK_DATA: Prisma.FullMockConfigCreateInput = {
  roundOrder: [6, 1, 3, 4, 5, 2],
  breakSecondsBetweenRounds: 120,
  weights: { '1': 15, '2': 15, '3': 25, '4': 15, '5': 15, '6': 15 },
  passThreshold: 60,
  readinessBands: [
    { label: 'Placement Ready', minScore: 80 },
    { label: 'Strong', minScore: 65 },
    { label: 'Developing', minScore: 45 },
    { label: 'Needs Practice', minScore: 0 },
  ],
};

const DEFAULT_AI_CONFIG_DATA: Prisma.AIConfigCreateInput = {
  provider: AIProvider.OPENAI,
  modelName: 'gpt-4o-mini',
  encryptedApiKey: '',
  maskedApiKey: '',
  systemPromptTemplate:
    'You are a coding assistant in Round 5 (AI-Assisted Coding). Guide the student clearly, provide concise code snippets when asked, and encourage testing and verification.',
  evaluationRubricPrompt:
    'Evaluate prompt clarity, iterative refinement, verification via test runs, catching subtle edge cases, and avoiding blind copy-paste.',
  temperature: 0.3,
  maxTokensPerSession: 12000,
  costPer1kInputUsd: 0.00015,
  costPer1kOutputUsd: 0.0006,
  isActive: true,
};

async function ensureDefaultRoundConfigs(): Promise<void> {
  const existingCount = await prisma.roundConfig.count();
  if (existingCount >= 6) return;

  await withDbLock('CONFIG:ROUND_DEFAULTS', async () => {
    const recheck = await prisma.roundConfig.count();
    if (recheck >= 6) return;

    const rounds = [
      RoundType.COMMUNICATION,
      RoundType.GROUP_DISCUSSION,
      RoundType.TECHNICAL,
      RoundType.DEBUGGING,
      RoundType.AI_CODING,
      RoundType.APTITUDE,
    ];

    for (const roundType of rounds) {
      const defaults = DEFAULT_ROUND_DEFAULTS[roundType];
      await prisma.roundConfig
        .upsert({
          where: { roundType },
          update: {},
          create: {
            roundType,
            enabled: true,
            durationSeconds: defaults.durationSeconds,
            questionCount: defaults.questionCount,
            negativeMarking: roundType === RoundType.APTITUDE,
            passMarks: defaults.passMarks,
            attemptLimit: 3,
            adaptiveDifficulty: false,
            maxAudioPlays: 2,
            proctoring: {
              roundType,
              fullscreenRequired: roundType !== RoundType.GROUP_DISCUSSION,
              tabSwitchLimit: 3,
              blockCopyPaste: roundType !== RoundType.AI_CODING,
              webcamSnapshotIntervalSec: 30,
              multiFaceDetection: true,
              autoSubmitOnViolation: true,
              maxViolations: 5,
            },
          },
        })
        .catch((err) => {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            return null;
          }
          throw err;
        });
    }
  });
}

async function ensureDefaultRubrics(): Promise<void> {
  const count = await prisma.rubric.count();
  if (count > 0) return;

  await withDbLock('CONFIG:RUBRIC_DEFAULTS', async () => {
    const recheck = await prisma.rubric.count();
    if (recheck > 0) return;

    await prisma.rubric.createMany({
      data: [
        {
          name: 'Default Speaking Rubric (Round 1)',
          roundType: RoundType.COMMUNICATION,
          subType: 'SPEAKING',
          criteria: [
            { key: 'fluency', label: 'Fluency', maxMarks: 5, weightage: 20 },
            { key: 'pronunciation', label: 'Pronunciation', maxMarks: 5, weightage: 20 },
            { key: 'vocabulary', label: 'Vocabulary', maxMarks: 5, weightage: 20 },
            { key: 'confidence', label: 'Confidence', maxMarks: 5, weightage: 20 },
            { key: 'relevance', label: 'Content Relevance', maxMarks: 5, weightage: 20 },
          ],
          isActive: true,
        },
        {
          name: 'Default Writing Rubric (Round 1)',
          roundType: RoundType.COMMUNICATION,
          subType: 'WRITING',
          criteria: [
            { key: 'grammar', label: 'Grammar', maxMarks: 5, weightage: 20 },
            { key: 'structure', label: 'Structure', maxMarks: 5, weightage: 20 },
            { key: 'relevance', label: 'Relevance', maxMarks: 5, weightage: 20 },
            { key: 'vocabulary', label: 'Vocabulary', maxMarks: 5, weightage: 20 },
            { key: 'tone', label: 'Tone', maxMarks: 5, weightage: 20 },
          ],
          isActive: true,
        },
        {
          name: 'Default Group Discussion Rubric (Round 2)',
          roundType: RoundType.GROUP_DISCUSSION,
          subType: 'GD',
          criteria: [
            { key: 'content', label: 'Content', maxMarks: 5, weightage: 20 },
            { key: 'communication', label: 'Communication', maxMarks: 5, weightage: 20 },
            { key: 'initiative', label: 'Initiative', maxMarks: 5, weightage: 15 },
            { key: 'leadership', label: 'Leadership', maxMarks: 5, weightage: 15 },
            { key: 'listening', label: 'Listening', maxMarks: 5, weightage: 15 },
            { key: 'teamwork', label: 'Teamwork', maxMarks: 5, weightage: 15 },
          ],
          isActive: true,
        },
      ],
    });
  });
}

export const configsService = {
  async listRoundConfigs(): Promise<RoundConfigDTO[]> {
    await ensureDefaultRoundConfigs();
    const docs = await prisma.roundConfig.findMany({ orderBy: { roundType: 'asc' } });
    return docs.map(toRoundConfigDTO);
  },

  async updateRoundConfig(
    roundType: RoundType,
    input: Partial<RoundConfigDTO>
  ): Promise<{ before: RoundConfigDTO; after: RoundConfigDTO }> {
    await ensureDefaultRoundConfigs();
    const doc = await prisma.roundConfig.findUnique({ where: { roundType } });
    if (!doc) throw new AppError('Round config not found', 404, 'ROUND_CONFIG_NOT_FOUND');

    const before = toRoundConfigDTO(doc);

    const updated = await prisma.roundConfig.update({
      where: { roundType },
      data: {
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.durationSeconds !== undefined
          ? { durationSeconds: input.durationSeconds }
          : {}),
        ...(input.sectionalTimers !== undefined
          ? { sectionalTimers: input.sectionalTimers as Prisma.InputJsonValue }
          : {}),
        ...(input.questionCount !== undefined ? { questionCount: input.questionCount } : {}),
        ...(input.sectionWeights !== undefined
          ? { sectionWeights: input.sectionWeights as Prisma.InputJsonValue }
          : {}),
        ...(input.negativeMarking !== undefined
          ? { negativeMarking: input.negativeMarking }
          : {}),
        ...(input.passMarks !== undefined ? { passMarks: input.passMarks } : {}),
        ...(input.attemptLimit !== undefined ? { attemptLimit: input.attemptLimit } : {}),
        ...(input.adaptiveDifficulty !== undefined
          ? { adaptiveDifficulty: input.adaptiveDifficulty }
          : {}),
        ...(input.maxAudioPlays !== undefined ? { maxAudioPlays: input.maxAudioPlays } : {}),
        ...(input.proctoring !== undefined
          ? {
              proctoring: {
                ...input.proctoring,
                roundType,
              },
            }
          : {}),
      },
    });

    return { before, after: toRoundConfigDTO(updated) };
  },

  async updateProctoringPolicy(
    roundType: RoundType,
    policy: Omit<ProctoringPolicyDTO, 'roundType'>
  ): Promise<{ before: ProctoringPolicyDTO; after: ProctoringPolicyDTO }> {
    await ensureDefaultRoundConfigs();
    const doc = await prisma.roundConfig.findUnique({ where: { roundType } });
    if (!doc) throw new AppError('Round config not found', 404, 'ROUND_CONFIG_NOT_FOUND');

    const before = toProctoringPolicyDTO(doc.proctoring);
    const updated = await prisma.roundConfig.update({
      where: { roundType },
      data: {
        proctoring: { ...policy, roundType },
      },
    });
    return { before, after: toProctoringPolicyDTO(updated.proctoring) };
  },

  async getFullMockConfig(): Promise<FullMockConfigDTO> {
    let doc = await prisma.fullMockConfig.findFirst();
    if (!doc) {
      doc = await prisma.fullMockConfig.create({ data: DEFAULT_FULL_MOCK_DATA });
    }
    return toFullMockConfigDTO(doc);
  },

  async updateFullMockConfig(input: {
    roundOrder: RoundType[];
    breakSecondsBetweenRounds: number;
    weights: Record<string, number>;
    passThreshold: number;
    readinessBands: Array<{ label: string; minScore: number }>;
  }): Promise<{ before: FullMockConfigDTO; after: FullMockConfigDTO }> {
    let doc = await prisma.fullMockConfig.findFirst();
    if (!doc) {
      doc = await prisma.fullMockConfig.create({ data: DEFAULT_FULL_MOCK_DATA });
    }
    const before = toFullMockConfigDTO(doc);

    const updated = await prisma.fullMockConfig.update({
      where: { id: doc.id },
      data: {
        roundOrder: input.roundOrder,
        breakSecondsBetweenRounds: input.breakSecondsBetweenRounds,
        weights: input.weights as Prisma.InputJsonValue,
        passThreshold: input.passThreshold,
        readinessBands: input.readinessBands,
      },
    });

    return { before, after: toFullMockConfigDTO(updated) };
  },

  async listRubrics(): Promise<RubricDTO[]> {
    await ensureDefaultRubrics();
    const docs = await prisma.rubric.findMany({
      orderBy: [{ roundType: 'asc' }, { subType: 'asc' }, { createdAt: 'desc' }],
    });
    return docs.map(toRubricDTO);
  },

  async createRubric(input: {
    name: string;
    roundType: RoundType.COMMUNICATION | RoundType.GROUP_DISCUSSION;
    subType: 'SPEAKING' | 'WRITING' | 'GD';
    criteria: Array<{
      key: string;
      label: string;
      description?: string;
      maxMarks: number;
      weightage: number;
    }>;
    isActive?: boolean;
  }): Promise<RubricDTO> {
    const doc = await prisma.rubric.create({
      data: {
        name: input.name.trim(),
        roundType: input.roundType,
        subType: input.subType,
        criteria: input.criteria,
        isActive: input.isActive ?? true,
      },
    });
    return toRubricDTO(doc);
  },

  async updateRubric(
    id: string,
    input: Partial<{
      name: string;
      criteria: Array<{
        key: string;
        label: string;
        description?: string;
        maxMarks: number;
        weightage: number;
      }>;
      isActive: boolean;
    }>
  ): Promise<{ before: RubricDTO; after: RubricDTO }> {
    if (!isValidObjectId(id)) {
      throw new AppError('Rubric not found', 404, 'RUBRIC_NOT_FOUND');
    }
    const doc = await prisma.rubric.findUnique({ where: { id } });
    if (!doc) throw new AppError('Rubric not found', 404, 'RUBRIC_NOT_FOUND');

    const before = toRubricDTO(doc);
    const updated = await prisma.rubric.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.criteria !== undefined ? { criteria: input.criteria } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    return { before, after: toRubricDTO(updated) };
  },

  async getRound5AIConfig(): Promise<AIConfigDTO> {
    let doc = await prisma.aIConfig.findFirst();
    if (!doc) {
      doc = await prisma.aIConfig.create({ data: DEFAULT_AI_CONFIG_DATA });
    }
    return toAIConfigDTO(doc);
  },

  async updateRound5AIConfig(input: {
    provider: AIProvider;
    model: string;
    apiKey?: string;
    systemPromptTemplate: string;
    evaluationRubricPrompt: string;
    temperature: number;
    maxTokensPerSession: number;
    costPer1kInputUsd: number;
    costPer1kOutputUsd: number;
    isActive: boolean;
  }): Promise<{ before: AIConfigDTO; after: AIConfigDTO }> {
    let doc = await prisma.aIConfig.findFirst();
    if (!doc) {
      doc = await prisma.aIConfig.create({ data: DEFAULT_AI_CONFIG_DATA });
    }
    const before = toAIConfigDTO(doc);

    const apiKeyUpdate: Partial<Prisma.AIConfigUpdateInput> = {};
    if (input.apiKey && input.apiKey.trim().length > 0) {
      apiKeyUpdate.encryptedApiKey = cryptoService.encryptSecret(input.apiKey.trim());
      apiKeyUpdate.maskedApiKey = cryptoService.maskApiKey(input.apiKey.trim());
    }

    const updated = await prisma.aIConfig.update({
      where: { id: doc.id },
      data: {
        provider: input.provider,
        modelName: input.model,
        systemPromptTemplate: input.systemPromptTemplate,
        evaluationRubricPrompt: input.evaluationRubricPrompt,
        temperature: input.temperature,
        maxTokensPerSession: input.maxTokensPerSession,
        costPer1kInputUsd: input.costPer1kInputUsd,
        costPer1kOutputUsd: input.costPer1kOutputUsd,
        isActive: input.isActive,
        ...apiKeyUpdate,
      },
    });

    return { before, after: toAIConfigDTO(updated) };
  },
};
