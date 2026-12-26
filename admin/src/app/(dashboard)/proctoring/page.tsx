'use client';

import React, { useEffect, useState } from 'react';
import { ProctoringPolicyDTO, ROUND_LABELS, RoundConfigDTO, RoundType } from '@mock/types';
import { Button, Card, CardSkeleton, FormField, Input, useToast } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { configsService } from '@/services/configs.service';

export default function ProctoringSettingsPage() {
  const { pushToast } = useToast();
  const [rounds, setRounds] = useState<RoundConfigDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    configsService
      .listRounds()
      .then(setRounds)
      .catch((err) =>
        pushToast(err instanceof Error ? err.message : 'Failed to load proctoring rules', 'error')
      )
      .finally(() => setLoading(false));
  }, []);

  const updatePolicy = (roundType: RoundType, patch: Partial<ProctoringPolicyDTO>) => {
    setRounds((prev) =>
      prev.map((r) =>
        r.roundType === roundType ? { ...r, proctoring: { ...r.proctoring, ...patch } } : r
      )
    );
  };

  const savePolicy = async (cfg: RoundConfigDTO) => {
    try {
      const { roundType: _rt, ...rest } = cfg.proctoring;
      await configsService.updateProctoring(cfg.roundType, rest);
      pushToast(`Saved proctoring policy for Round ${cfg.roundType}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save proctoring policy', 'error');
    }
  };

  return (
    <AdminSidebarLayout
      title="Proctoring Policies"
      subtitle="Configure fullscreen enforcement, tab-switch limits, webcam intervals, and auto-submit thresholds"
    >
      <div className="grid gap-4 lg:grid-cols-2">
        {loading && rounds.length === 0 && (
          <>
            <CardSkeleton lines={5} hasFooter />
            <CardSkeleton lines={5} hasFooter />
            <CardSkeleton lines={5} hasFooter />
            <CardSkeleton lines={5} hasFooter />
          </>
        )}
        {rounds.map((cfg) => (
          <Card key={cfg.roundType} className="space-y-4">
            <h2 className="font-semibold text-slate-900 dark:text-white">
              Round {cfg.roundType}: {ROUND_LABELS[cfg.roundType]}
            </h2>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={cfg.proctoring.fullscreenRequired}
                  onChange={(e) =>
                    updatePolicy(cfg.roundType, { fullscreenRequired: e.target.checked })
                  }
                />
                Enforce Fullscreen
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={cfg.proctoring.blockCopyPaste}
                  onChange={(e) =>
                    updatePolicy(cfg.roundType, { blockCopyPaste: e.target.checked })
                  }
                />
                Block Copy/Paste
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={cfg.proctoring.multiFaceDetection}
                  onChange={(e) =>
                    updatePolicy(cfg.roundType, { multiFaceDetection: e.target.checked })
                  }
                />
                Multi-Face Check
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={cfg.proctoring.autoSubmitOnViolation}
                  onChange={(e) =>
                    updatePolicy(cfg.roundType, { autoSubmitOnViolation: e.target.checked })
                  }
                />
                Auto-Submit on Limit
              </label>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <FormField label="Tab Switch Limit" htmlFor={`tab-${cfg.roundType}`}>
                <Input
                  id={`tab-${cfg.roundType}`}
                  type="number"
                  value={cfg.proctoring.tabSwitchLimit}
                  onChange={(e) =>
                    updatePolicy(cfg.roundType, { tabSwitchLimit: Number(e.target.value) })
                  }
                />
              </FormField>
              <FormField label="Snapshot (sec)" htmlFor={`snap-${cfg.roundType}`}>
                <Input
                  id={`snap-${cfg.roundType}`}
                  type="number"
                  value={cfg.proctoring.webcamSnapshotIntervalSec}
                  onChange={(e) =>
                    updatePolicy(cfg.roundType, {
                      webcamSnapshotIntervalSec: Number(e.target.value),
                    })
                  }
                />
              </FormField>
              <FormField label="Max Violations" htmlFor={`maxv-${cfg.roundType}`}>
                <Input
                  id={`maxv-${cfg.roundType}`}
                  type="number"
                  value={cfg.proctoring.maxViolations}
                  onChange={(e) =>
                    updatePolicy(cfg.roundType, { maxViolations: Number(e.target.value) })
                  }
                />
              </FormField>
            </div>

            <div className="flex justify-end">
              <Button size="sm" variant="secondary" onClick={() => savePolicy(cfg)}>
                Save Policy
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </AdminSidebarLayout>
  );
}
