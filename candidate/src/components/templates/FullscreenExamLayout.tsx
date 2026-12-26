'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { ProctoringPolicyDTO } from '@mock/types';
import { Badge } from '@mock/ui';
import { cn } from '@mock/utils';
import { ServerTimerBar, ServerTimerBarProps } from '@/components/organisms/exam/ServerTimerBar';
import { useProctoring } from '@/hooks/useProctoring';

export const FullscreenExamLayout: React.FC<
  ServerTimerBarProps & {
    attemptId?: string;
    proctoringPolicy?: ProctoringPolicyDTO;
    fullWidth?: boolean;
    children: React.ReactNode;
  }
> = ({ attemptId, proctoringPolicy, fullWidth = false, children, ...barProps }) => {
  const router = useRouter();
  const { violationCount, maxViolations } = useProctoring({
    attemptId,
    policy: proctoringPolicy,
    onForceSubmitted: () => {
      if (attemptId) router.replace(`/student/results/${attemptId}`);
    },
  });

  return (
    <div className="bg-candidate-ambient flex min-h-screen flex-col bg-[#f6f7fb] dark:bg-[#07080d]">
      <ServerTimerBar {...barProps} />
      {attemptId && proctoringPolicy && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/70 bg-white/70 px-4 py-1.5 text-xs backdrop-blur-sm dark:border-zinc-800/80 dark:bg-zinc-900/70 lg:px-6">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-600 dark:text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Proctoring Guard Active
            {proctoringPolicy.fullscreenRequired ? ' · Fullscreen' : ''}
            {proctoringPolicy.blockCopyPaste ? ' · Clipboard Locked' : ''}
          </span>
          <Badge tone={violationCount > 0 ? 'warning' : 'success'} className="font-mono text-[11px]">
            Violations: {violationCount} / {maxViolations}
          </Badge>
        </div>
      )}
      <main
        className={cn(
          'mx-auto w-full flex-1',
          fullWidth ? 'max-w-none p-3 lg:p-4' : 'max-w-7xl p-4 lg:p-6'
        )}
      >
        {children}
      </main>
    </div>
  );
};
