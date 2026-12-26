'use client';

import { useParams } from 'next/navigation';
import { McqExamRunner } from '@/components/organisms/exam/McqExamRunner';

export default function Round6AptitudeExamPage() {
  const params = useParams<{ attemptId: string }>();
  return <McqExamRunner attemptId={params.attemptId} />;
}
