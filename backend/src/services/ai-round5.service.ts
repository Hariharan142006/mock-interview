import {
  AICollaborationMetricsDTO,
  AIProvider,
  AISessionEventDTO,
} from '@mock/types';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { cryptoService } from './crypto.service';

export interface LlmChatRequest {
  provider: AIProvider;
  model: string;
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
}

export interface LlmChatResponse {
  text: string;
  promptTokens: number;
  completionTokens: number;
}

export type LlmAdapterFn = (req: LlmChatRequest) => Promise<LlmChatResponse>;

function extractCodeBlock(markdown: string): string | undefined {
  const match = /```[a-zA-Z0-9_-]*\n([\s\S]*?)```/.exec(markdown);
  return match ? match[1].trim() : undefined;
}

const defaultLlmAdapter: LlmAdapterFn = async (req) => {
  if (req.provider === AIProvider.OPENAI || req.provider === AIProvider.OPENAI_COMPATIBLE) {
    const baseUrl = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${req.apiKey}`,
      },
      body: JSON.stringify({
        model: req.model,
        temperature: req.temperature,
        max_tokens: Math.min(2048, req.maxTokens),
        messages: [
          { role: 'system', content: req.systemPrompt },
          { role: 'user', content: req.userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      throw new AppError(`LLM provider error (${res.status})`, 502, 'LLM_PROVIDER_ERROR');
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    return {
      text: json.choices?.[0]?.message?.content ?? '',
      promptTokens: json.usage?.prompt_tokens ?? 0,
      completionTokens: json.usage?.completion_tokens ?? 0,
    };
  }

  if (req.provider === AIProvider.GEMINI) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      req.model
    )}:generateContent?key=${encodeURIComponent(req.apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: req.userPrompt }] }],
        generationConfig: { temperature: req.temperature, maxOutputTokens: 2048 },
      }),
    });
    if (!res.ok) {
      throw new AppError(`Gemini provider error (${res.status})`, 502, 'LLM_PROVIDER_ERROR');
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    return {
      text: json.candidates?.[0]?.content?.parts?.[0]?.text ?? '',
      promptTokens: json.usageMetadata?.promptTokenCount ?? 0,
      completionTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }

  // Anthropic Messages API
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': req.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: req.model,
      max_tokens: 2048,
      temperature: req.temperature,
      system: req.systemPrompt,
      messages: [{ role: 'user', content: req.userPrompt }],
    }),
  });
  if (!res.ok) {
    throw new AppError(`Anthropic provider error (${res.status})`, 502, 'LLM_PROVIDER_ERROR');
  }
  const json = (await res.json()) as {
    content?: Array<{ text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  return {
    text: json.content?.[0]?.text ?? '',
    promptTokens: json.usage?.input_tokens ?? 0,
    completionTokens: json.usage?.output_tokens ?? 0,
  };
};

class AIRound5Service {
  private adapter: LlmAdapterFn = defaultLlmAdapter;

  setAdapter(fn: LlmAdapterFn) {
    this.adapter = fn;
  }

  resetAdapter() {
    this.adapter = defaultLlmAdapter;
  }

  async generateAssistantReply(params: {
    userPrompt: string;
    questionTitle: string;
    specText: string;
    currentCode: string;
    language: string;
  }) {
    const cfg = await prisma.aIConfig.findFirst();
    if (!cfg || !cfg.isActive || !cfg.encryptedApiKey) {
      throw new AppError(
        'Round 5 AI Assistant is not configured with an active API key',
        503,
        'AI_NOT_CONFIGURED'
      );
    }

    const apiKey = cryptoService.decryptSecret(cfg.encryptedApiKey);
    const composedPrompt = [
      `Problem: ${params.questionTitle}`,
      `Specification:\n${params.specText}`,
      `Current Student Code (${params.language}):\n\`\`\`${params.language}\n${params.currentCode}\n\`\`\``,
      `Student Request:\n${params.userPrompt}`,
    ].join('\n\n');

    const result = await this.adapter({
      provider: cfg.provider as AIProvider,
      model: cfg.modelName,
      apiKey,
      systemPrompt: cfg.systemPromptTemplate,
      userPrompt: composedPrompt,
      temperature: cfg.temperature,
      maxTokens: cfg.maxTokensPerSession,
    });

    const estimatedCostUsd =
      Math.round(
        ((result.promptTokens / 1000) * cfg.costPer1kInputUsd +
          (result.completionTokens / 1000) * cfg.costPer1kOutputUsd) *
          1_000_000
      ) / 1_000_000;

    return {
      provider: cfg.provider,
      model: cfg.modelName,
      responseText: result.text,
      suggestedCode: extractCodeBlock(result.text),
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      estimatedCostUsd,
    };
  }

  evaluateCollaboration(params: {
    events: AISessionEventDTO[];
    passedRatio: number;
    hasDeliberateTrap: boolean;
  }): AICollaborationMetricsDTO {
    const prompts = params.events.filter((e) => e.type === 'PROMPT');
    const accepts = params.events.filter((e) => e.type === 'CODE_ACCEPT');
    const edits = params.events.filter((e) => e.type === 'CODE_EDIT');
    const runs = params.events.filter((e) => e.type === 'RUN');

    // 1. Prompt clarity & specificity (0 - 25): length, constraints/edge-case keywords
    const avgPromptLen =
      prompts.length > 0
        ? prompts.reduce((s, p) => s + p.content.trim().length, 0) / prompts.length
        : 0;
    const specificityHits = prompts.filter((p) =>
      /(edge|constraint|complexity|test|bug|error|input|output|fix|why)/i.test(p.content)
    ).length;
    const promptClarityScore = Math.min(
      25,
      Math.round((Math.min(avgPromptLen, 160) / 160) * 15 + Math.min(specificityHits, 2) * 5)
    );

    // 2. Iterative refinement (0 - 25)
    const iterativeRefinementScore = Math.min(25, prompts.length >= 2 ? 15 + Math.min(prompts.length - 2, 2) * 5 : prompts.length * 8);

    // 3. Verification via test runs after AI responses/accepts (0 - 25)
    let verifiedAfterAccept = 0;
    for (let i = 0; i < params.events.length; i++) {
      if (params.events[i].type === 'AI_RESPONSE' || params.events[i].type === 'CODE_ACCEPT') {
        const hasFollowingRun = params.events.slice(i + 1).some((e) => e.type === 'RUN');
        if (hasFollowingRun) verifiedAfterAccept++;
      }
    }
    const verificationRateScore =
      runs.length === 0
        ? 0
        : Math.min(25, Math.round(10 + Math.min(verifiedAfterAccept, 3) * 5));

    // 4. Caught deliberate trap / edge cases (0 - 25)
    const trapCaughtScore = params.hasDeliberateTrap
      ? Math.round(params.passedRatio * 25)
      : Math.round(params.passedRatio * 25);

    // 5. Over-reliance penalty: accepted AI code without any subsequent manual edits
    const overReliancePenalty =
      accepts.length > 0 && edits.length === 0 ? 15 : 0;

    const rawTotal =
      promptClarityScore +
      iterativeRefinementScore +
      verificationRateScore +
      trapCaughtScore -
      overReliancePenalty;
    const finalCollabScore = Math.max(0, Math.min(100, rawTotal));

    const feedbackParts: string[] = [];
    if (prompts.length === 0) feedbackParts.push('Did not utilize the AI assistant.');
    if (overReliancePenalty > 0) {
      feedbackParts.push('Accepted AI code without manual review/edits (-15 over-reliance penalty).');
    } else if (edits.length > 0) {
      feedbackParts.push('Reviewed and refined AI-generated code before finalizing.');
    }
    if (runs.length > 0) {
      feedbackParts.push(`Verified implementation with ${runs.length} test execution(s).`);
    } else {
      feedbackParts.push('No test runs performed to verify AI output.');
    }

    return {
      promptCount: prompts.length,
      promptClarityScore,
      iterativeRefinementScore,
      verificationRateScore,
      trapCaughtScore,
      overReliancePenalty,
      finalCollabScore,
      feedback: feedbackParts.join(' '),
    };
  }
}

export const aiRound5Service = new AIRound5Service();
