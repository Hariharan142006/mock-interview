'use client';

import React from 'react';
import { PageLoader } from '@mock/ui';

export default function CandidateRootLoading() {
  return (
    <PageLoader
      portal="candidate"
      title="Loading PlacePrep"
      subtitle="Preparing your mock interview workspace and verifying session..."
    />
  );
}
