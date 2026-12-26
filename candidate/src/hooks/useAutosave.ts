'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AttemptAnswerDTO } from '@mock/types';
import { attemptService } from '@/services/attempt.service';

export function useAutosave(attemptId: string | undefined, answers: AttemptAnswerDTO[], enabled: boolean) {
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const latestAnswersRef = useRef(answers);
  latestAnswersRef.current = answers;
  const inFlightRef = useRef<Promise<void> | null>(null);

  const flushSave = useCallback(async (): Promise<void> => {
    if (!attemptId || !enabled || latestAnswersRef.current.length === 0) return;

    // Serialize against any active save so overlapping calls flush sequentially
    while (inFlightRef.current) {
      await inFlightRef.current.catch(() => undefined);
    }

    const runSave = async () => {
      setSaving(true);
      setSaveError(null);
      try {
        const res = await attemptService.autosave(attemptId, latestAnswersRef.current);
        setLastSavedAt(res.savedAt);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Autosave failed';
        setSaveError(msg);
        throw err;
      } finally {
        setSaving(false);
        inFlightRef.current = null;
      }
    };

    const promise = runSave();
    inFlightRef.current = promise;
    return promise;
  }, [attemptId, enabled]);

  useEffect(() => {
    if (!attemptId || !enabled) return;
    const timer = setInterval(() => {
      void flushSave().catch(() => undefined);
    }, 5000);
    return () => clearInterval(timer);
  }, [attemptId, enabled, flushSave]);

  return { saving, lastSavedAt, saveError, flushSave };
}
