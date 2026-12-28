import {
  AISessionEventType,
  AISessionLogDTO,
  AIUsageSummaryDTO,
  AttemptStatus,
  RoundType,
} from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { aiRound5Service } from '../../services/ai-round5.service';
import { AppError } from '../../utils/AppError';
import { toAISessionLogDTO } from '../../utils/prisma-mappers';

export const aiCodingService = {
  async ensureOrCreateSession(attemptId: string, studentId: string, questionId: string) {
    let session = await prisma.aISessionLog.findUnique({ where: { attemptId } });
    if (!session) {
      session = await prisma.aISessionLog.create({
        data: {
          attemptId,
          studentId,
          questionId,
          events: [],
        },
      });
    }
    return session;
  },

  async appendEvent(params: {
    attemptId: string;
    studentId: string;
    questionId: string;
    type: AISessionEventType;
    content: string;
    codeSnapshot?: string;
    language?: string;
    passedCount?: number;
    totalCount?: number;
  }) {
    const session = await this.ensureOrCreateSession(
      params.attemptId,
      params.studentId,
      params.questionId
    );
    const seq = (session.events?.length ?? 0) + 1;
    const updated = await prisma.aISessionLog.update({
      where: { id: session.id },
      data: {
        events: [
          ...(session.events ?? []),
          {
            seq,
            type: params.type,
            content: params.content,
            codeSnapshot: params.codeSnapshot,
            language: params.language,
            passedCount: params.passedCount,
            totalCount: params.totalCount,
            timestamp: new Date(),
          },
        ],
      },
    });
    return updated;
  },

  async sendPrompt(
    attemptId: string,
    studentId: string,
    input: { questionId: string; prompt: string; currentCode: string; language: string }
  ) {
    if (!isValidObjectId(attemptId) || !isValidObjectId(input.questionId)) {
      throw new AppError('Attempt or Question not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    if (attempt.studentId !== studentId) {
      throw new AppError('Access denied to this attempt', 403, 'FORBIDDEN');
    }
    if (attempt.roundType !== RoundType.AI_CODING) {
      throw new AppError(
        'AI assistant is strictly restricted to Round 5 (AI-Assisted Coding)',
        403,
        'AI_ROUND5_ONLY'
      );
    }
    if (attempt.status !== AttemptStatus.IN_PROGRESS || attempt.expiresAt.getTime() <= Date.now()) {
      throw new AppError('Attempt is no longer active', 409, 'ATTEMPT_CLOSED');
    }

    const question = await prisma.question.findUnique({ where: { id: input.questionId } });
    if (!question) throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');

    await this.appendEvent({
      attemptId,
      studentId,
      questionId: input.questionId,
      type: 'PROMPT',
      content: input.prompt,
      codeSnapshot: input.currentCode,
      language: input.language,
    });

    const aiReply = await aiRound5Service.generateAssistantReply({
      userPrompt: input.prompt,
      questionTitle: question.title,
      specText: question.specText || question.prompt,
      currentCode: input.currentCode,
      language: input.language,
    });

    await this.appendEvent({
      attemptId,
      studentId,
      questionId: input.questionId,
      type: 'AI_RESPONSE',
      content: aiReply.responseText,
      codeSnapshot: aiReply.suggestedCode,
      language: input.language,
    });

    await prisma.aIUsageLog.create({
      data: {
        attemptId,
        studentId,
        provider: aiReply.provider,
        modelName: aiReply.model,
        promptTokens: aiReply.promptTokens,
        completionTokens: aiReply.completionTokens,
        estimatedCostUsd: aiReply.estimatedCostUsd,
      },
    });

    return {
      responseText: aiReply.responseText,
      suggestedCode: aiReply.suggestedCode,
      usage: {
        promptTokens: aiReply.promptTokens,
        completionTokens: aiReply.completionTokens,
        estimatedCostUsd: aiReply.estimatedCostUsd,
      },
    };
  },

  async logCodeEvent(
    attemptId: string,
    studentId: string,
    input: {
      questionId: string;
      type: 'CODE_ACCEPT' | 'CODE_EDIT' | 'RUN';
      codeSnapshot: string;
      language?: string;
      content?: string;
      passedCount?: number;
      totalCount?: number;
    }
  ): Promise<AISessionLogDTO> {
    if (!isValidObjectId(attemptId)) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    if (attempt.studentId !== studentId) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }
    if (attempt.roundType !== RoundType.AI_CODING) {
      throw new AppError('AI events apply only to Round 5', 403, 'AI_ROUND5_ONLY');
    }

    const session = await this.appendEvent({
      attemptId,
      studentId,
      questionId: input.questionId,
      type: input.type,
      content:
        input.content ??
        (input.type === 'CODE_ACCEPT'
          ? 'Applied AI suggested code to editor'
          : input.type === 'RUN'
            ? `Browser Sample Run: ${input.passedCount ?? 0}/${input.totalCount ?? 0} passed`
            : 'Manually edited code in editor'),
      codeSnapshot: input.codeSnapshot,
      language: input.language,
      passedCount: input.passedCount,
      totalCount: input.totalCount,
    });

    return toAISessionLogDTO(session);
  },

  async getSessionLog(
    attemptId: string,
    requesterId: string,
    isPrivileged = false
  ): Promise<AISessionLogDTO | null> {
    if (!isValidObjectId(attemptId)) return null;
    const session = await prisma.aISessionLog.findUnique({ where: { attemptId } });
    if (!session) return null;
    if (!isPrivileged && session.studentId !== requesterId) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }
    return toAISessionLogDTO(session);
  },

  async getUsageSummary(): Promise<AIUsageSummaryDTO> {
    const rows = await prisma.aIUsageLog.groupBy({
      by: ['provider', 'modelName'],
      _count: { _all: true },
      _sum: {
        promptTokens: true,
        completionTokens: true,
        estimatedCostUsd: true,
      },
    });

    let totalRequests = 0;
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let totalCostUsd = 0;

    const byModel = rows.map((r) => {
      const requests = r._count._all;
      const pTokens = r._sum.promptTokens ?? 0;
      const cTokens = r._sum.completionTokens ?? 0;
      const costUsd = r._sum.estimatedCostUsd ?? 0;
      totalRequests += requests;
      totalPromptTokens += pTokens;
      totalCompletionTokens += cTokens;
      totalCostUsd += costUsd;
      return {
        provider: r.provider,
        model: r.modelName,
        requests,
        tokens: pTokens + cTokens,
        costUsd: Math.round(costUsd * 1_000_000) / 1_000_000,
      };
    });

    return {
      totalRequests,
      totalPromptTokens,
      totalCompletionTokens,
      totalCostUsd: Math.round(totalCostUsd * 1_000_000) / 1_000_000,
      byModel,
    };
  },
};
