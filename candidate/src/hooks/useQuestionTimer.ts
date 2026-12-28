'use client';

import { useEffect, useRef } from 'react';
import { AttemptAnswerDTO } from '@mock/types';

/**
 * Increments per-question `timeSpentSec` each second while an attempt is active.
 */
export function useQuestionTimer(
  enabled: boolean,
  currentIndex: number,
  setAnswers: React.Dispatch<React.SetStateAction<AttemptAnswerDTO[]>>
) {
  const lastTickRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!enabled) return;
    lastTickRef.current = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const delta = Math.max(1, Math.round((now - lastTickRef.current) / 1000));
      lastTickRef.current = now;
      setAnswers((prev) =>
        prev.map((a, idx) =>
          idx === currentIndex
            ? { ...a, timeSpentSec: a.timeSpentSec + delta, visited: true }
            : a
        )
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [enabled, currentIndex, setAnswers]);
}
