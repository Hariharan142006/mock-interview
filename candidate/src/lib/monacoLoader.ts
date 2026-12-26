'use client';

let configured = false;

export async function ensureLocalMonacoLoader(): Promise<void> {
  if (configured || typeof window === 'undefined') return;
  const { loader } = await import('@monaco-editor/react');
  loader.config({
    paths: {
      vs: '/vendor/monaco/vs',
    },
  });
  configured = true;
}
