'use client';

import React from 'react';
import { ShellSkeleton } from '@mock/ui';

export default function FacultySegmentLoading() {
  return <ShellSkeleton portal="faculty" metricCount={4} hasChart hasTable />;
}
