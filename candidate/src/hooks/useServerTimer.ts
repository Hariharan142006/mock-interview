'use client';

import { useEffect, useRef, useState } from 'react';
import { getRemainingSeconds } from '@mock/utils';

export function useServerTimer(
  expiresAtIso?: string,
  serverNowIso?: string,
  onExpire?: () => void
) {
  const offsetRef = useRef(0);
  const expiredCalledRef = useRef(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  useEffect(() => {
    if (!expiresAtIso) return;
    if (serverNowIso) {
      offsetRef.current = new Date(serverNowIso).getTime() - Date.now();
    }
    expiredCalledRef.current = false;

    const tick = () => {
      const rem = getRemainingSeconds(expiresAtIso, offsetRef.current);
      setRemainingSeconds(rem);
      if (rem <= 0 && !expiredCalledRef.current) {
        expiredCalledRef.current = true;
        onExpire?.();
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAtIso, serverNowIso, onExpire]);

  return { remainingSeconds };
}
