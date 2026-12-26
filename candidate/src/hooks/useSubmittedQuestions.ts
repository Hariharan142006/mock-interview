'use client';

import { useCallback, useEffect, useState } from 'react';
import { AttemptAnswerDTO } from '@mock/types';
import { isAttemptAnswerCompleted } from '@/components/organisms/exam/QuestionPalette';

/** Tracks which question indices have been explicitly submitted ("Completed" / green) per attempt. */
export function useSubmittedQuestions(
  attemptId: string | undefined,
  initialSubmittedFromBackend: number[] = []
) {
  const storageKey = attemptId ? `placeprep_submitted_${attemptId}` : null;
  const [submittedIndices, setSubmittedIndices] = useState<Set<number>>(
    () => new Set(initialSubmittedFromBackend)
  );

  // Hydrate persisted submitted state on mount / attemptId load
  useEffect(() => {
    const merged = new Set<number>(initialSubmittedFromBackend);
    if (storageKey && typeof window !== 'undefined') {
      try {
        const raw = window.sessionStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach((n) => {
              if (typeof n === 'number') merged.add(n);
            });
          }
        }
      } catch {
        // Ignore storage errors
      }
    }
    setSubmittedIndices(merged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId, initialSubmittedFromBackend.join(',')]);

  const persist = useCallback(
    (next: Set<number>) => {
      if (storageKey && typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
        } catch {
          // Ignore storage errors
        }
      }
    },
    [storageKey]
  );

  const markSubmitted = useCallback(
    (idx: number) => {
      setSubmittedIndices((prev) => {
        if (prev.has(idx)) return prev;
        const next = new Set(prev);
        next.add(idx);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const unmarkSubmitted = useCallback(
    (idx: number) => {
      setSubmittedIndices((prev) => {
        if (!prev.has(idx)) return prev;
        const next = new Set(prev);
        next.delete(idx);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  return { submittedIndices, markSubmitted, unmarkSubmitted };
}

export type QuestionTileStatus = 'submitted' | 'not_submitted' | 'skipped';

export function getQuestionTileStatus(
  ans: AttemptAnswerDTO | undefined,
  idx: number,
  submittedIndices: Set<number>
): QuestionTileStatus {
  const answered = isAttemptAnswerCompleted(ans);
  if (!answered) return 'skipped';
  return submittedIndices.has(idx) ? 'submitted' : 'not_submitted';
}
