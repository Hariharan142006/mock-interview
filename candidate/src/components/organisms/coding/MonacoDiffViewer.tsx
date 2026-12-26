'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import { Skeleton } from '@mock/ui';
import { ensureLocalMonacoLoader } from '@/lib/monacoLoader';

const DiffEditor = dynamic(
  async () => {
    await ensureLocalMonacoLoader();
    const mod = await import('@monaco-editor/react');
    return mod.DiffEditor;
  },
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Loading diff viewer"
        className="grid h-72 grid-cols-2 gap-4 bg-zinc-950 p-5"
      >
        <div className="space-y-3">
          <Skeleton className="h-3.5 w-2/3 bg-zinc-800/90" />
          <Skeleton className="h-3.5 w-5/6 bg-zinc-800/90" />
          <Skeleton className="h-3.5 w-1/2 bg-zinc-800/90" />
          <Skeleton className="h-3.5 w-3/4 bg-zinc-800/90" />
        </div>
        <div className="space-y-3 border-l border-zinc-800 pl-4">
          <Skeleton className="h-3.5 w-3/4 bg-zinc-800/90" />
          <Skeleton className="h-3.5 w-1/2 bg-zinc-800/90" />
          <Skeleton className="h-3.5 w-5/6 bg-zinc-800/90" />
          <Skeleton className="h-3.5 w-2/3 bg-zinc-800/90" />
        </div>
      </div>
    ),
  }
);

export const MonacoDiffViewer: React.FC<{
  original: string;
  modified: string;
  language?: string;
}> = ({ original, modified, language = 'python' }) => {
  const { resolvedTheme } = useTheme();
  const monacoLang = language === 'java' || language === 'csharp' || language === 'python' ? language : 'python';

  return (
    <div className="h-80 w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
      <DiffEditor
        height="100%"
        language={monacoLang}
        original={original}
        modified={modified}
        theme={resolvedTheme === 'dark' ? 'vs-dark' : 'light'}
        options={{
          readOnly: true,
          renderSideBySide: true,
          minimap: { enabled: false },
          fontSize: 13,
        }}
      />
    </div>
  );
};
