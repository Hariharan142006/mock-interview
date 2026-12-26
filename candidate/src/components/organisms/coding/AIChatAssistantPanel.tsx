'use client';

import React, { useState } from 'react';
import { Bot, Check, Send, Sparkles, User } from 'lucide-react';
import { Badge, Button, Card, Input, useToast } from '@mock/ui';
import { cn } from '@mock/utils';
import { aiCodingService } from '@/services/aiCoding.service';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedCode?: string;
}

const QUICK_PROMPTS = [
  'Analyze edge cases for this specification',
  'Suggest time complexity optimization',
  'Review my current code for hidden bugs',
];

export const AIChatAssistantPanel: React.FC<{
  attemptId: string;
  questionId: string;
  currentCode: string;
  language: string;
  onApplyCode: (code: string) => void;
}> = ({ attemptId, questionId, currentCode, language, onApplyCode }) => {
  const { pushToast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
    ]);
    setPrompt('');
    setSending(true);

    try {
      const reply = await aiCodingService.sendPrompt(attemptId, {
        questionId,
        prompt: trimmed,
        currentCode,
        language,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: reply.responseText,
          suggestedCode: reply.suggestedCode,
        },
      ]);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'AI request failed', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(prompt);
  };

  const handleAccept = async (code: string) => {
    onApplyCode(code);
    try {
      await aiCodingService.logEvent(attemptId, {
        questionId,
        type: 'CODE_ACCEPT',
        codeSnapshot: code,
        language,
      });
      pushToast('AI code applied to editor (logged)', 'info');
    } catch {
      // Non-blocking
    }
  };

  return (
    <Card className="flex h-full min-h-[520px] flex-col overflow-hidden p-0">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-white">
            <Bot className="h-4 w-4" />
          </span>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
              AI Pair Programmer
            </span>
          </div>
        </div>
        <Badge tone="info" className="gap-1 text-[10px]">
          <Sparkles className="h-3 w-3" />
          Prompts Logged
        </Badge>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="space-y-3 rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
            <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Ask clear, specific prompts for algorithm design, edge cases, or debugging. Every
              prompt, AI response, accepted snippet, manual edit, and test run is recorded for
              collaboration scoring — verify AI output carefully!
            </p>
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Suggested Prompts
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => sendMessage(qp)}
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-left text-[11px] font-medium text-zinc-700 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={cn(
              'rounded-2xl p-3.5 text-xs',
              m.role === 'user'
                ? 'ml-6 bg-blue-600 text-white shadow-2xs'
                : 'mr-3 border border-zinc-200/90 bg-zinc-50/80 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-200'
            )}
          >
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold opacity-85">
              {m.role === 'user' ? (
                <User className="h-3.5 w-3.5" />
              ) : (
                <Bot className="h-3.5 w-3.5 text-blue-500" />
              )}
              <span>{m.role === 'user' ? 'You' : 'AI Copilot'}</span>
            </div>
            <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
            {m.suggestedCode && (
              <div className="mt-2.5 space-y-2">
                <pre className="max-h-40 overflow-auto rounded-lg bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-100">
                  {m.suggestedCode}
                </pre>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => handleAccept(m.suggestedCode!)}
                >
                  <Check className="h-3.5 w-3.5" />
                  Apply Code to Editor
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 border-t border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/95"
      >
        <Input
          placeholder="Ask AI about edge cases, algorithm, or verify output..."
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <Button type="submit" size="sm" loading={sending} aria-label="Send prompt">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </Card>
  );
};
