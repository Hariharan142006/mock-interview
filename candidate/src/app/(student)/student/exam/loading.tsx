'use client';

import React from 'react';
import { ExamWorkspaceSkeleton } from '@mock/ui';

export default function ExamSegmentLoading() {
  return <ExamWorkspaceSkeleton mode="split" label="Preparing secure exam workspace..." />;
}
