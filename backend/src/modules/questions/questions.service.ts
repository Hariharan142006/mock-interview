import crypto from 'crypto';
import { Prisma, Question } from '@prisma/client';
import {
  DifficultyLevel,
  QuestionDTO,
  QuestionSubType,
  ROUND_ALLOWED_SUBTYPES,
  RoundType,
} from '@mock/types';
import { generateObjectId, isValidObjectId, prisma } from '../../config/prisma';
import { parseCsvRecords } from '../../services/excel.service';
import { AppError } from '../../utils/AppError';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { toQuestionDTO } from '../../utils/prisma-mappers';
import { createQuestionSchema } from './questions.validation';

const CLEARABLE_FIELDS = ['orgId', 'departmentId', 'batchId', 'audioAssetId', 'imageAssetId'] as const;

function normalizeClearableId(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || (typeof val === 'string' && !val.trim())) return null;
  if (typeof val === 'string' && isValidObjectId(val.trim())) return val.trim();
  return null;
}

function normalizeSubQuestions(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  return raw.map((item) => {
    const sq = item as Record<string, unknown>;
    return {
      id: typeof sq.id === 'string' && sq.id ? sq.id : generateObjectId(),
      prompt: String(sq.prompt ?? ''),
      questionKind: String(sq.questionKind ?? 'MCQ'),
      options: Array.isArray(sq.options) ? sq.options.map(String) : [],
      correctAnswer: String(sq.correctAnswer ?? ''),
      marks: typeof sq.marks === 'number' ? sq.marks : Number(sq.marks ?? 1),
    };
  });
}

function normalizeTestCases(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  return raw.map((item) => {
    const tc = item as Record<string, unknown>;
    return {
      input: String(tc.input ?? ''),
      expectedOutput: String(tc.expectedOutput ?? ''),
      isHidden: Boolean(tc.isHidden),
    };
  });
}

function normalizeHints(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  return raw.map((item) => {
    const h = item as Record<string, unknown>;
    return {
      text: String(h.text ?? ''),
      penalty: typeof h.penalty === 'number' ? h.penalty : Number(h.penalty ?? 0.5),
    };
  });
}

function buildQuestionWriteFields(
  input: Record<string, unknown>,
  isUpdate: boolean
): Record<string, unknown> {
  const data: Record<string, unknown> = {};

  if (input.roundType !== undefined) data.roundType = Number(input.roundType);
  if (input.subType !== undefined) data.subType = String(input.subType);
  if (input.title !== undefined) data.title = String(input.title).trim();
  if (input.prompt !== undefined) data.prompt = String(input.prompt);
  if (input.difficulty !== undefined) data.difficulty = String(input.difficulty);
  if (input.topics !== undefined) data.topics = Array.isArray(input.topics) ? input.topics : [];
  if (input.tags !== undefined) data.tags = Array.isArray(input.tags) ? input.tags : [];
  if (input.marks !== undefined) data.marks = Number(input.marks);
  if (input.negativeMarks !== undefined) data.negativeMarks = Number(input.negativeMarks);
  if (input.isActive !== undefined) data.isActive = Boolean(input.isActive);

  for (const key of CLEARABLE_FIELDS) {
    if (key in input) {
      const normalized = normalizeClearableId(input[key]);
      if (normalized === null) {
        data[key] = isUpdate ? null : undefined;
      } else if (normalized !== undefined) {
        data[key] = normalized;
      }
    }
  }

  if ('maxPlays' in input) data.maxPlays = input.maxPlays ?? (isUpdate ? null : undefined);
  if ('passage' in input) data.passage = input.passage ?? (isUpdate ? null : undefined);
  if ('subQuestions' in input) {
    const subQuestions = normalizeSubQuestions(input.subQuestions);
    if (subQuestions !== undefined) data.subQuestions = subQuestions;
  }
  if ('prepSeconds' in input) data.prepSeconds = input.prepSeconds ?? (isUpdate ? null : undefined);
  if ('durationSeconds' in input) {
    data.durationSeconds = input.durationSeconds ?? (isUpdate ? null : undefined);
  }
  if ('wordLimitMin' in input) data.wordLimitMin = input.wordLimitMin ?? (isUpdate ? null : undefined);
  if ('wordLimitMax' in input) data.wordLimitMax = input.wordLimitMax ?? (isUpdate ? null : undefined);
  if ('gdCategory' in input) data.gdCategory = input.gdCategory ?? (isUpdate ? null : undefined);
  if ('section' in input) data.section = input.section ?? (isUpdate ? null : undefined);
  if ('options' in input) data.options = Array.isArray(input.options) ? input.options : [];
  if ('correctOptionIndex' in input) {
    data.correctOptionIndex = input.correctOptionIndex ?? (isUpdate ? null : undefined);
  }
  if ('explanation' in input) data.explanation = input.explanation ?? (isUpdate ? null : undefined);
  if ('constraints' in input) data.constraints = input.constraints ?? (isUpdate ? null : undefined);
  if ('starterCodeByLang' in input && input.starterCodeByLang !== undefined) {
    data.starterCodeByLang = input.starterCodeByLang as Prisma.InputJsonValue;
  }
  if ('sampleCases' in input) {
    const sampleCases = normalizeTestCases(input.sampleCases);
    if (sampleCases !== undefined) data.sampleCases = sampleCases;
  }
  if ('hiddenCases' in input) {
    const hiddenCases = normalizeTestCases(input.hiddenCases);
    if (hiddenCases !== undefined) data.hiddenCases = hiddenCases;
  }
  if ('timeLimitMs' in input) data.timeLimitMs = input.timeLimitMs ?? (isUpdate ? null : undefined);
  if ('memoryLimitMb' in input) {
    data.memoryLimitMb = input.memoryLimitMb ?? (isUpdate ? null : undefined);
  }
  if ('complexityNotes' in input) {
    data.complexityNotes = input.complexityNotes ?? (isUpdate ? null : undefined);
  }
  if ('language' in input) data.language = input.language ?? (isUpdate ? null : undefined);
  if ('buggyCode' in input) data.buggyCode = input.buggyCode ?? (isUpdate ? null : undefined);
  if ('fixedReferenceCode' in input) {
    data.fixedReferenceCode = input.fixedReferenceCode ?? (isUpdate ? null : undefined);
  }
  if ('knownBugsCount' in input) {
    data.knownBugsCount = input.knownBugsCount ?? (isUpdate ? null : undefined);
  }
  if ('hints' in input) {
    const hints = normalizeHints(input.hints);
    if (hints !== undefined) data.hints = hints;
  }
  if ('specText' in input) data.specText = input.specText ?? (isUpdate ? null : undefined);
  if ('hasDeliberateTrap' in input) {
    data.hasDeliberateTrap = input.hasDeliberateTrap ?? (isUpdate ? null : undefined);
  }
  if ('trapDescription' in input) {
    data.trapDescription = input.trapDescription ?? (isUpdate ? null : undefined);
  }

  return data;
}

function assertValidRoundSubType(roundType: RoundType, subType: QuestionSubType) {
  const allowed = ROUND_ALLOWED_SUBTYPES[roundType];
  if (!allowed || !allowed.includes(subType)) {
    throw new AppError(
      `Question type "${subType}" is not valid for Round ${roundType}`,
      400,
      'INVALID_ROUND_SUBTYPE'
    );
  }
}

export const questionsService = {
  async list(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query, 25);
    const where: Prisma.QuestionWhereInput = {};

    if (query.includeAllVersions !== 'true') {
      where.isLatest = true;
    }
    if (query.roundType) where.roundType = Number(query.roundType);
    if (typeof query.subType === 'string' && query.subType) where.subType = query.subType;
    if (typeof query.difficulty === 'string' && query.difficulty) {
      where.difficulty = query.difficulty;
    }
    if (typeof query.orgId === 'string' && isValidObjectId(query.orgId)) {
      where.orgId = query.orgId;
    }
    if (typeof query.departmentId === 'string' && isValidObjectId(query.departmentId)) {
      where.departmentId = query.departmentId;
    }
    if (typeof query.batchId === 'string' && isValidObjectId(query.batchId)) {
      where.batchId = query.batchId;
    }
    if (typeof query.topic === 'string' && query.topic) {
      where.topics = { has: query.topic };
    }
    if (typeof query.tag === 'string' && query.tag) {
      where.tags = { has: query.tag };
    }
    if (query.isActive === 'true') where.isActive = true;
    if (query.isActive === 'false') where.isActive = false;

    if (typeof query.search === 'string' && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { prompt: { contains: term, mode: 'insensitive' } },
        { topics: { has: term } },
        { tags: { has: term } },
      ];
    }

    const [docs, total] = await Promise.all([
      prisma.question.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.question.count({ where }),
    ]);

    return {
      items: docs.map(toQuestionDTO),
      meta: buildPaginationMeta(page, limit, total),
    };
  },

  async getById(id: string): Promise<QuestionDTO> {
    if (!isValidObjectId(id)) {
      throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    }
    const doc = await prisma.question.findUnique({ where: { id } });
    if (!doc) throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    return toQuestionDTO(doc);
  },

  async getVersions(questionGroupId: string): Promise<QuestionDTO[]> {
    const docs = await prisma.question.findMany({
      where: { questionGroupId },
      orderBy: { version: 'desc' },
    });
    if (docs.length === 0) {
      throw new AppError('Question group not found', 404, 'QUESTION_NOT_FOUND');
    }
    return docs.map(toQuestionDTO);
  },

  async create(input: Record<string, unknown>, createdBy?: string): Promise<QuestionDTO> {
    const fields = buildQuestionWriteFields(input, false);
    const doc = await prisma.question.create({
      data: {
        ...(fields as Omit<Prisma.QuestionCreateInput, 'questionGroupId'>),
        questionGroupId: crypto.randomUUID(),
        version: 1,
        isLatest: true,
        createdBy: createdBy && isValidObjectId(createdBy) ? createdBy : undefined,
      },
    });
    return toQuestionDTO(doc);
  },

  async updateInPlace(
    id: string,
    updates: Record<string, unknown>
  ): Promise<{ before: QuestionDTO; after: QuestionDTO }> {
    if (!isValidObjectId(id)) {
      throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    }
    const existing = await prisma.question.findUnique({ where: { id } });
    if (!existing) throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    const before = toQuestionDTO(existing);

    const fields = buildQuestionWriteFields(updates, true);
    const mergedRound = ((fields.roundType as number | undefined) ?? existing.roundType) as RoundType;
    const mergedSub = ((fields.subType as string | undefined) ?? existing.subType) as QuestionSubType;
    assertValidRoundSubType(mergedRound, mergedSub);

    const updated = await prisma.question.update({
      where: { id },
      data: fields as Prisma.QuestionUpdateInput,
    });
    return { before, after: toQuestionDTO(updated) };
  },

  async remove(id: string): Promise<QuestionDTO> {
    if (!isValidObjectId(id)) {
      throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    }
    const existing = await prisma.question.findUnique({ where: { id } });
    if (!existing) throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    const snapshot = toQuestionDTO(existing);
    await prisma.question.deleteMany({ where: { questionGroupId: existing.questionGroupId } });
    return snapshot;
  },

  async createNewVersion(
    id: string,
    updates: Record<string, unknown>,
    updatedBy?: string
  ): Promise<{ before: QuestionDTO; after: QuestionDTO }> {
    if (!isValidObjectId(id)) {
      throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    }
    const existing = await prisma.question.findUnique({ where: { id } });
    if (!existing) throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');

    const before = toQuestionDTO(existing);

    const latestVersionDoc = await prisma.question.findFirst({
      where: { questionGroupId: existing.questionGroupId },
      orderBy: { version: 'desc' },
    });
    const nextVersion = (latestVersionDoc?.version ?? existing.version) + 1;

    await prisma.question.updateMany({
      where: { questionGroupId: existing.questionGroupId, isLatest: true },
      data: { isLatest: false },
    });

    const {
      id: _ignoredId,
      createdAt: _ignoredCreatedAt,
      updatedAt: _ignoredUpdatedAt,
      ...baseFields
    } = existing;

    const updateFields = buildQuestionWriteFields(updates, true);
    const merged: Record<string, unknown> = {
      ...baseFields,
      ...updateFields,
      questionGroupId: existing.questionGroupId,
      version: nextVersion,
      isLatest: true,
      createdBy:
        updatedBy && isValidObjectId(updatedBy) ? updatedBy : existing.createdBy ?? undefined,
    };

    const mergedRound = merged.roundType as RoundType;
    const mergedSub = merged.subType as QuestionSubType;
    assertValidRoundSubType(mergedRound, mergedSub);

    const nextDoc = await prisma.question.create({
      data: merged as Prisma.QuestionCreateInput,
    });

    return { before, after: toQuestionDTO(nextDoc) };
  },

  async toggleActive(id: string, isActive: boolean): Promise<QuestionDTO> {
    if (!isValidObjectId(id)) {
      throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    }
    const existing = await prisma.question.findUnique({ where: { id } });
    if (!existing) throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    const doc = await prisma.question.update({
      where: { id },
      data: { isActive },
    });
    return toQuestionDTO(doc);
  },

  async bulkImportJson(
    items: Array<Record<string, unknown>>,
    createdBy?: string
  ): Promise<{ importedCount: number; questions: QuestionDTO[] }> {
    const validCreator = createdBy && isValidObjectId(createdBy) ? createdBy : undefined;
    const docs: Question[] = await Promise.all(
      items.map((item) => {
        const fields = buildQuestionWriteFields(item, false);
        return prisma.question.create({
          data: {
            ...(fields as Omit<Prisma.QuestionCreateInput, 'questionGroupId'>),
            questionGroupId: crypto.randomUUID(),
            version: 1,
            isLatest: true,
            createdBy: validCreator,
          },
        });
      })
    );
    return {
      importedCount: docs.length,
      questions: docs.map(toQuestionDTO),
    };
  },

  async bulkImportCsv(
    csvText: string,
    createdBy?: string,
    defaultScope?: { orgId?: string; departmentId?: string; batchId?: string }
  ) {
    const records = parseCsvRecords(csvText);
    if (records.length === 0) {
      throw new AppError('CSV must have header and at least one row', 400, 'EMPTY_CSV');
    }

    let importedCount = 0;
    const failedRows: Array<{ row: number; reason: string }> = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const rowNum = i + 2;

      const options = [row.optionA, row.optionB, row.optionC, row.optionD].filter(
        (v): v is string => typeof v === 'string' && v.trim().length > 0
      );

      const candidate = {
        roundType: Number(row.roundType) as RoundType,
        subType: (row.subType?.trim().toUpperCase() || QuestionSubType.MCQ) as QuestionSubType,
        title: row.title || row.prompt?.slice(0, 60) || '',
        prompt: row.prompt || '',
        difficulty: (row.difficulty?.trim().toUpperCase() ||
          DifficultyLevel.MEDIUM) as DifficultyLevel,
        topics: row.topics ? row.topics.split('|').map((s) => s.trim()).filter(Boolean) : [],
        tags: row.tags ? row.tags.split('|').map((s) => s.trim()).filter(Boolean) : [],
        marks: row.marks ? Number(row.marks) : 1,
        negativeMarks: row.negativeMarks ? Number(row.negativeMarks) : 0,
        section: row.section || undefined,
        options: options.length > 0 ? options : undefined,
        correctOptionIndex:
          row.correctOptionIndex !== undefined && row.correctOptionIndex !== ''
            ? Number(row.correctOptionIndex)
            : undefined,
        explanation: row.explanation || undefined,
        gdCategory: row.gdCategory || undefined,
        orgId: defaultScope?.orgId || undefined,
        departmentId: defaultScope?.departmentId || undefined,
        batchId: defaultScope?.batchId || undefined,
      };

      const parsed = createQuestionSchema.safeParse(candidate);
      if (!parsed.success) {
        failedRows.push({
          row: rowNum,
          reason: JSON.stringify(parsed.error.flatten().fieldErrors),
        });
        continue;
      }

      await this.create(parsed.data as Record<string, unknown>, createdBy);
      importedCount++;
    }

    return { importedCount, failedRows };
  },
};
