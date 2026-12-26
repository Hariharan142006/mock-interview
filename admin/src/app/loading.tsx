'use client';

import React from 'react';
import { PageLoader } from '@mock/ui';

export default function AdminRootLoading() {
  return (
    <PageLoader
      portal="admin"
      title="Loading Super Admin Console"
      subtitle="Initializing platform governance, question bank, and telemetry..."
    />
  );
}
