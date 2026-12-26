'use client';

import React, { useEffect, useState } from 'react';
import { FullMockConfigDTO, ROUND_LABELS, RoundConfigDTO, RoundType } from '@mock/types';
import { Badge, Button, Card, CardSkeleton, FormField, Input, useToast } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { configsService } from '@/services/configs.service';

export default function RoundsConfigPage() {
  const { pushToast } = useToast();
  const [rounds, setRounds] = useState<RoundConfigDTO[]>([]);
  const [fullMock, setFullMock] = useState<FullMockConfigDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const loadConfigs = async () => {
    setLoading(true);
    try {
      const [r, fm] = await Promise.all([configsService.listRounds(), configsService.getFullMock()]);
      setRounds(r);
      setFullMock(fm);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load configurations', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfigs();
  }, []);

  const handleSaveRound = async (cfg: RoundConfigDTO) => {
    try {
      const updated = await configsService.updateRound(cfg.roundType, {
        enabled: cfg.enabled,
        durationSeconds: cfg.durationSeconds,
        questionCount: cfg.questionCount,
        passMarks: cfg.passMarks,
        attemptLimit: cfg.attemptLimit,
        negativeMarking: cfg.negativeMarking,
        adaptiveDifficulty: cfg.adaptiveDifficulty,
        maxAudioPlays: cfg.maxAudioPlays,
      });
      setRounds((prev) => prev.map((r) => (r.roundType === updated.roundType ? updated : r)));
      pushToast(`Saved Round ${cfg.roundType} configuration`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save round config', 'error');
    }
  };

  const updateLocalRound = (roundType: RoundType, patch: Partial<RoundConfigDTO>) => {
    setRounds((prev) => prev.map((r) => (r.roundType === roundType ? { ...r, ...patch } : r)));
  };

  const totalWeight = fullMock
    ? fullMock.roundOrder.reduce((sum, r) => sum + (fullMock.weights[String(r)] ?? 0), 0)
    : 0;

  const handleSaveFullMock = async () => {
    if (!fullMock) return;
    try {
      const updated = await configsService.updateFullMock({
        roundOrder: fullMock.roundOrder,
        breakSecondsBetweenRounds: fullMock.breakSecondsBetweenRounds,
        weights: fullMock.weights,
        passThreshold: fullMock.passThreshold,
        readinessBands: fullMock.readinessBands,
      });
      setFullMock(updated);
      pushToast('Saved Full Mock weightage configuration', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save Full Mock config', 'error');
    }
  };

  return (
    <AdminSidebarLayout
      title="Round & Full-Mock Configuration"
      subtitle="Configure timings, question counts, negative marking, and full-mock weightages"
    >
      <div className="space-y-6">
        {loading && rounds.length === 0 ? (
          <div className="grid gap-4 lg:grid-cols-2" role="status" aria-label="Loading round configs">
            <CardSkeleton lines={5} hasFooter />
            <CardSkeleton lines={5} hasFooter />
            <CardSkeleton lines={5} hasFooter />
            <CardSkeleton lines={5} hasFooter />
          </div>
        ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rounds.map((cfg) => (
            <Card key={cfg.roundType} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-slate-900 dark:text-white">
                    Round {cfg.roundType}: {ROUND_LABELS[cfg.roundType]}
                  </h2>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={cfg.enabled}
                    onChange={(e) => updateLocalRound(cfg.roundType, { enabled: e.target.checked })}
                  />
                  <span>Enabled</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <FormField label="Duration (sec)" htmlFor={`dur-${cfg.roundType}`}>
                  <Input
                    id={`dur-${cfg.roundType}`}
                    type="number"
                    value={cfg.durationSeconds}
                    onChange={(e) =>
                      updateLocalRound(cfg.roundType, { durationSeconds: Number(e.target.value) })
                    }
                  />
                </FormField>
                <FormField label="Questions" htmlFor={`qcnt-${cfg.roundType}`}>
                  <Input
                    id={`qcnt-${cfg.roundType}`}
                    type="number"
                    value={cfg.questionCount}
                    onChange={(e) =>
                      updateLocalRound(cfg.roundType, { questionCount: Number(e.target.value) })
                    }
                  />
                </FormField>
                <FormField label="Pass Marks" htmlFor={`pass-${cfg.roundType}`}>
                  <Input
                    id={`pass-${cfg.roundType}`}
                    type="number"
                    value={cfg.passMarks}
                    onChange={(e) =>
                      updateLocalRound(cfg.roundType, { passMarks: Number(e.target.value) })
                    }
                  />
                </FormField>
                <FormField label="Attempt Limit" htmlFor={`att-${cfg.roundType}`}>
                  <Input
                    id={`att-${cfg.roundType}`}
                    type="number"
                    value={cfg.attemptLimit}
                    onChange={(e) =>
                      updateLocalRound(cfg.roundType, { attemptLimit: Number(e.target.value) })
                    }
                  />
                </FormField>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cfg.negativeMarking}
                      onChange={(e) =>
                        updateLocalRound(cfg.roundType, { negativeMarking: e.target.checked })
                      }
                    />
                    Negative Marking
                  </label>
                  {cfg.roundType === RoundType.TECHNICAL && (
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={cfg.adaptiveDifficulty}
                        onChange={(e) =>
                          updateLocalRound(cfg.roundType, { adaptiveDifficulty: e.target.checked })
                        }
                      />
                      Adaptive Difficulty
                    </label>
                  )}
                </div>

                <Button size="sm" variant="secondary" onClick={() => handleSaveRound(cfg)}>
                  Save Round {cfg.roundType}
                </Button>
              </div>
            </Card>
          ))}
        </div>
        )}

        {loading && !fullMock && <CardSkeleton lines={4} hasFooter />}

        {fullMock && (
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Full Mock Weightage Matrix</h2>
                <p className="text-xs text-slate-500">
                  Weights across the active round sequence must sum to exactly 100%
                </p>
              </div>
              <Badge tone={Math.abs(totalWeight - 100) < 0.01 ? 'success' : 'danger'}>
                Total: {totalWeight}%
              </Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {fullMock.roundOrder.map((r) => (
                <FormField key={r} label={`R${r} Weight %`} htmlFor={`w-${r}`}>
                  <Input
                    id={`w-${r}`}
                    type="number"
                    min="0"
                    max="100"
                    value={fullMock.weights[String(r)] ?? 0}
                    onChange={(e) =>
                      setFullMock({
                        ...fullMock,
                        weights: { ...fullMock.weights, [String(r)]: Number(e.target.value) },
                      })
                    }
                  />
                </FormField>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Break Between Rounds (sec)" htmlFor="fm-break">
                <Input
                  id="fm-break"
                  type="number"
                  value={fullMock.breakSecondsBetweenRounds}
                  onChange={(e) =>
                    setFullMock({
                      ...fullMock,
                      breakSecondsBetweenRounds: Number(e.target.value),
                    })
                  }
                />
              </FormField>
              <FormField label="Overall Pass Threshold (%)" htmlFor="fm-pass">
                <Input
                  id="fm-pass"
                  type="number"
                  value={fullMock.passThreshold}
                  onChange={(e) =>
                    setFullMock({ ...fullMock, passThreshold: Number(e.target.value) })
                  }
                />
              </FormField>
            </div>

            <div className="flex justify-end">
              <Button variant="secondary" onClick={handleSaveFullMock}>
                Save Full Mock Config
              </Button>
            </div>
          </Card>
        )}
      </div>
    </AdminSidebarLayout>
  );
}
