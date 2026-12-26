'use client';

import React from 'react';
import { ShellSkeleton } from '@mock/ui';

export default function AdminDashboardSegmentLoading() {
  return <ShellSkeleton portal="admin" metricCount={4} hasChart hasTable />;
}
