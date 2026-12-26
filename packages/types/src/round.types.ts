export enum RoundType {
  COMMUNICATION = 1,
  GROUP_DISCUSSION = 2,
  TECHNICAL = 3,
  DEBUGGING = 4,
  AI_CODING = 5,
  APTITUDE = 6,
}

export const ROUND_LABELS: Record<RoundType, string> = {
  [RoundType.COMMUNICATION]: 'Communication (LSRW)',
  [RoundType.GROUP_DISCUSSION]: 'Group Discussion',
  [RoundType.TECHNICAL]: 'Technical (MCQ + Coding)',
  [RoundType.DEBUGGING]: 'Debugging',
  [RoundType.AI_CODING]: 'AI-Assisted Coding',
  [RoundType.APTITUDE]: 'Aptitude',
};

export enum AttemptStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  SUBMITTED = 'SUBMITTED',
  PENDING_EVAL = 'PENDING_EVAL',
  EVALUATED = 'EVALUATED',
  AUTO_SUBMITTED = 'AUTO_SUBMITTED',
}
