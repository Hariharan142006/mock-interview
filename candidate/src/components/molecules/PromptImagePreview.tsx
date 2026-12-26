'use client';

import React, { useEffect, useState } from 'react';
import { attemptService } from '@/services/attempt.service';

export const PromptImagePreview: React.FC<{
  assetId?: string;
  alt?: string;
}> = ({ assetId, alt = 'Question visual prompt' }) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    if (!assetId) {
      setImageUrl(null);
      return;
    }

    attemptService
      .fetchAuthenticatedMediaUrl(assetId)
      .then((url) => {
        objectUrl = url;
        if (active) {
          setImageUrl(url);
        } else {
          URL.revokeObjectURL(url);
        }
      })
      .catch(() => {
        if (active) setImageUrl(null);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [assetId]);

  if (!imageUrl) return null;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
      <img
        src={imageUrl}
        alt={alt}
        className="mx-auto max-h-72 rounded-lg object-contain"
      />
    </div>
  );
};
