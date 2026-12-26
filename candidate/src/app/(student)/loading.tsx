'use client';

import React from 'react';
import { ShellSkeleton } from '@mock/ui';

export default function StudentSegmentLoading() {
  return <ShellSkeleton portal="candidate" metricCount={4} hasChart hasTable />;
}
