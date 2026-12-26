'use client';

import React, { useEffect, useRef, useState } from 'react';
import { FileAudio, ImageIcon, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { MediaAssetDTO, MediaCategory } from '@mock/types';
import { Badge, Button, useToast } from '@mock/ui';
import { adminMediaService, formatFileSize } from '@/services/media.service';

const MAX_BYTES = 25 * 1024 * 1024;

export const MediaUploadField: React.FC<{
  kind: 'audio' | 'image';
  category: Extract<MediaCategory, 'LISTENING_AUDIO' | 'PROMPT_IMAGE'>;
  label: string;
  helperText?: string;
  value: string;
  onChange: (assetId: string) => void;
}> = ({ kind, category, label, helperText, value, onChange }) => {
  const { pushToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [meta, setMeta] = useState<MediaAssetDTO | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let revokedUrl: string | null = null;

    if (!value.trim()) {
      setMeta(null);
      setPreviewUrl(null);
      return;
    }

    adminMediaService
      .getMetadata(value.trim())
      .then((asset) => {
        if (active) setMeta(asset);
      })
      .catch(() => {
        if (active) setMeta(null);
      });

    adminMediaService
      .fetchAuthenticatedMediaUrl(value.trim())
      .then((url) => {
        revokedUrl = url;
        if (active) {
          setPreviewUrl(url);
        } else {
          URL.revokeObjectURL(url);
        }
      })
      .catch(() => {
        if (active) setPreviewUrl(null);
      });

    return () => {
      active = false;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [value]);

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    if (kind === 'audio' && !file.type.startsWith('audio/')) {
      pushToast('Please select an audio file (.mp3, .wav, .ogg, .m4a, .webm)', 'error');
      return;
    }
    if (kind === 'image' && !file.type.startsWith('image/')) {
      pushToast('Please select an image file (.png, .jpg, .webp, .svg)', 'error');
      return;
    }
    if (file.size > MAX_BYTES) {
      pushToast('File exceeds the 25 MB upload limit', 'error');
      return;
    }

    setUploading(true);
    try {
      const uploaded = await adminMediaService.upload(file, category);
      setMeta(uploaded);
      onChange(uploaded.id);
      pushToast(
        `${kind === 'audio' ? 'Audio clip' : 'Image'} "${uploaded.originalName}" uploaded`,
        'success'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Media upload failed', 'error');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const acceptAttr = kind === 'audio' ? 'audio/*' : 'image/*';
  const Icon = kind === 'audio' ? FileAudio : ImageIcon;

  return (
    <div className="space-y-2">
      <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
        {label}
      </span>

      <input
        ref={inputRef}
        type="file"
        accept={acceptAttr}
        onChange={(e) => handleFile(e.target.files?.[0])}
        className="hidden"
      />

      {!value.trim() ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
            dragging
              ? 'border-teal-500 bg-teal-50/70 dark:border-teal-400 dark:bg-teal-950/30'
              : 'border-zinc-300 bg-white hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900/70 dark:hover:border-zinc-600'
          }`}
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/70 dark:text-teal-400">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
              {uploading
                ? `Uploading ${kind}...`
                : kind === 'audio'
                  ? 'Drop audio file here (.mp3, .wav, .ogg, .m4a, .webm)'
                  : 'Drop image file here (.png, .jpg, .webp)'}
            </p>
            {helperText && (
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{helperText}</p>
            )}
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={uploading}
            onClick={() => inputRef.current?.click()}
          >
            <UploadCloud className="h-3.5 w-3.5" />
            Choose {kind === 'audio' ? 'Audio File' : 'Image File'}
          </Button>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                  {meta?.originalName ?? `Uploaded ${kind}`}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                  {meta && <span>{formatFileSize(meta.sizeBytes)}</span>}
                  {meta && <Badge tone="info">{meta.mimeType}</Badge>}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={uploading}
                onClick={() => inputRef.current?.click()}
              >
                <RefreshCw className="h-3 w-3" />
                Replace
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  onChange('');
                  setMeta(null);
                  setPreviewUrl(null);
                }}
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-500" />
              </Button>
            </div>
          </div>

          {previewUrl && kind === 'audio' && (
            <audio controls src={previewUrl} className="h-9 w-full" />
          )}

          {previewUrl && kind === 'image' && (
            <div className="overflow-hidden rounded-lg border border-zinc-200/80 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-950">
              <img
                src={previewUrl}
                alt={meta?.originalName ?? 'Prompt reference'}
                className="mx-auto max-h-48 rounded object-contain"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
