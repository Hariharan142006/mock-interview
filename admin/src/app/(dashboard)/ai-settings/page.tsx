'use client';

import React, { useEffect, useState } from 'react';
import { AIConfigDTO, AIProvider, AIUsageSummaryDTO } from '@mock/types';
import { Badge, Button, Card, CardSkeleton, DataTable, FormField, Input, Select, useToast } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { configsService } from '@/services/configs.service';

export default function Round5AISettingsPage() {
  const { pushToast } = useToast();
  const [config, setConfig] = useState<AIConfigDTO | null>(null);
  const [usage, setUsage] = useState<AIUsageSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [c, u] = await Promise.all([
        configsService.getRound5AI(),
        configsService.getRound5Usage(),
      ]);
      setConfig(c);
      setUsage(u);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load AI configuration', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    try {
      const updated = await configsService.updateRound5AI({
        provider: config.provider,
        model: config.model,
        apiKey: apiKeyInput.trim() || undefined,
        systemPromptTemplate: config.systemPromptTemplate,
        evaluationRubricPrompt: config.evaluationRubricPrompt,
        temperature: config.temperature,
        maxTokensPerSession: config.maxTokensPerSession,
        costPer1kInputUsd: config.costPer1kInputUsd,
        costPer1kOutputUsd: config.costPer1kOutputUsd,
        isActive: config.isActive,
      });
      setConfig(updated);
      setApiKeyInput('');
      pushToast('Round 5 AI settings saved (API key encrypted at rest)', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save AI settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSidebarLayout
      title="AI Configuration (Round 5 Only)"
      subtitle="Encrypted LLM credentials, Round 5 prompt templates, and token/cost telemetry"
    >
      <div className="space-y-6">
        {loading && !config && (
          <div className="space-y-5" role="status" aria-label="Loading AI settings">
            <CardSkeleton lines={7} hasFooter />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <p className="text-xs font-medium uppercase text-slate-500">Total AI Prompts</p>
            <p className="mt-2 text-3xl font-bold">{usage?.totalRequests ?? 0}</p>
          </Card>
          <Card>
            <p className="text-xs font-medium uppercase text-slate-500">Prompt Tokens</p>
            <p className="mt-2 text-3xl font-bold">
              {(usage?.totalPromptTokens ?? 0).toLocaleString()}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-medium uppercase text-slate-500">Completion Tokens</p>
            <p className="mt-2 text-3xl font-bold">
              {(usage?.totalCompletionTokens ?? 0).toLocaleString()}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-medium uppercase text-slate-500">Estimated Cost (USD)</p>
            <p className="mt-2 text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              ${(usage?.totalCostUsd ?? 0).toFixed(4)}
            </p>
          </Card>
        </div>

        {config && (
          <Card>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-semibold">Round 5 Provider & Encrypted Key</h2>
                  <p className="text-xs text-slate-500">
                    Used strictly for Round 5 (AI-Assisted Coding). Rounds 1–4 & 6 never call AI.
                  </p>
                </div>
                <Badge tone={config.hasApiKey ? 'success' : 'warning'}>
                  {config.hasApiKey ? `Key Stored (${config.maskedApiKey})` : 'No API Key Stored'}
                </Badge>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label="Provider" htmlFor="ai-provider">
                  <Select
                    id="ai-provider"
                    value={config.provider}
                    onChange={(e) =>
                      setConfig({ ...config, provider: e.target.value as AIProvider })
                    }
                  >
                    {Object.values(AIProvider).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField label="Model ID" htmlFor="ai-model" required>
                  <Input
                    id="ai-model"
                    value={config.model}
                    onChange={(e) => setConfig({ ...config, model: e.target.value })}
                    required
                  />
                </FormField>

                <FormField
                  label="Update API Key"
                  htmlFor="ai-key"
                  hint="Encrypted with AES-256-GCM; leave blank to keep existing key"
                >
                  <Input
                    id="ai-key"
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={config.maskedApiKey || 'sk-...'}
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <FormField label="Temperature" htmlFor="ai-temp">
                  <Input
                    id="ai-temp"
                    type="number"
                    step="0.1"
                    min="0"
                    max="1.5"
                    value={config.temperature}
                    onChange={(e) =>
                      setConfig({ ...config, temperature: Number(e.target.value) })
                    }
                  />
                </FormField>
                <FormField label="Max Session Tokens" htmlFor="ai-maxtok">
                  <Input
                    id="ai-maxtok"
                    type="number"
                    value={config.maxTokensPerSession}
                    onChange={(e) =>
                      setConfig({ ...config, maxTokensPerSession: Number(e.target.value) })
                    }
                  />
                </FormField>
                <FormField label="Input $/1K Tokens" htmlFor="ai-cin">
                  <Input
                    id="ai-cin"
                    type="number"
                    step="0.0001"
                    value={config.costPer1kInputUsd}
                    onChange={(e) =>
                      setConfig({ ...config, costPer1kInputUsd: Number(e.target.value) })
                    }
                  />
                </FormField>
                <FormField label="Output $/1K Tokens" htmlFor="ai-cout">
                  <Input
                    id="ai-cout"
                    type="number"
                    step="0.0001"
                    value={config.costPer1kOutputUsd}
                    onChange={(e) =>
                      setConfig({ ...config, costPer1kOutputUsd: Number(e.target.value) })
                    }
                  />
                </FormField>
              </div>

              <FormField label="Round 5 Assistant System Prompt" htmlFor="ai-sys">
                <textarea
                  id="ai-sys"
                  rows={3}
                  value={config.systemPromptTemplate}
                  onChange={(e) =>
                    setConfig({ ...config, systemPromptTemplate: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <FormField label="Round 5 Collaboration Evaluation Rubric Prompt" htmlFor="ai-eval">
                <textarea
                  id="ai-eval"
                  rows={3}
                  value={config.evaluationRubricPrompt}
                  onChange={(e) =>
                    setConfig({ ...config, evaluationRubricPrompt: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={config.isActive}
                    onChange={(e) => setConfig({ ...config, isActive: e.target.checked })}
                  />
                  Enable Round 5 AI Assistant
                </label>
                <Button type="submit" variant="secondary" loading={saving}>
                  Save AI Settings
                </Button>
              </div>
            </form>
          </Card>
        )}

        {usage && usage.byModel.length > 0 && (
          <DataTable
            data={usage.byModel}
            rowKey={(r) => `${r.provider}-${r.model}`}
            columns={[
              { key: 'provider', header: 'Provider', render: (r) => r.provider },
              { key: 'model', header: 'Model', render: (r) => r.model },
              { key: 'requests', header: 'Prompts', render: (r) => r.requests },
              { key: 'tokens', header: 'Total Tokens', render: (r) => r.tokens.toLocaleString() },
              { key: 'cost', header: 'Cost (USD)', render: (r) => `$${r.costUsd.toFixed(5)}` },
            ]}
          />
        )}
      </div>
    </AdminSidebarLayout>
  );
}
