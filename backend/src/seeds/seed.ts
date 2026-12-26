import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  AssignmentMode,
  AttemptStatus,
  DifficultyLevel,
  EvaluationStatus,
  GDSessionStatus,
  ProgrammingLanguage,
  QuestionSubType,
  RoundType,
  UserRole,
} from '@mock/types';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { logger } from '../config/logger';
import { prisma } from '../config/prisma';
import { configsService } from '../modules/configs/configs.service';
import { gdService } from '../modules/gd/gd.service';
import { storageService } from '../services/storage.service';

function buildSeedWavBuffer(): Buffer {
  const sampleRate = 16000;
  const durationSec = 1;
  const numSamples = sampleRate * durationSec;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.exp(-3 * t);
    const sample = Math.round(Math.sin(2 * Math.PI * 440 * t) * 8000 * envelope);
    buf.writeInt16LE(sample, 44 + i * 2);
  }
  return buf;
}

async function findOrCreate<T>(
  findFn: () => Promise<T | null>,
  createFn: () => Promise<T>
): Promise<T> {
  const existing = await findFn();
  if (existing) return existing;
  return createFn();
}

export async function runSeed() {
  // Ensure default configs, rubrics, and GD settings exist
  await configsService.listRoundConfigs();
  await configsService.listRubrics();
  await configsService.getFullMockConfig();
  await gdService.getSettings();

  // 1. Organization, Departments, Batches
  const org = await findOrCreate(
    () => prisma.organization.findUnique({ where: { code: 'AIT' } }),
    () =>
      prisma.organization.create({
        data: {
          name: 'Apex Institute of Technology',
          code: 'AIT',
          domain: 'ait.edu',
          isActive: true,
        },
      })
  );

  const cseDept = await findOrCreate(
    () => prisma.department.findUnique({ where: { orgId_code: { orgId: org.id, code: 'CSE' } } }),
    () =>
      prisma.department.create({
        data: {
          orgId: org.id,
          name: 'Computer Science & Engineering',
          code: 'CSE',
        },
      })
  );

  const eceDept = await findOrCreate(
    () => prisma.department.findUnique({ where: { orgId_code: { orgId: org.id, code: 'ECE' } } }),
    () =>
      prisma.department.create({
        data: {
          orgId: org.id,
          name: 'Electronics & Communication',
          code: 'ECE',
        },
      })
  );

  // 2. Super Admin & 4 Faculty
  const [adminHash, facultyHash, studentHash] = await Promise.all([
    bcrypt.hash('admin123', 10),
    bcrypt.hash('Faculty@1234', 10),
    bcrypt.hash('Student@1234', 10),
  ]);

  const adminUser = await findOrCreate(
    () => prisma.user.findUnique({ where: { email: 'admin' } }),
    () =>
      prisma.user.create({
        data: {
          name: 'Super Admin',
          email: 'admin',
          passwordHash: adminHash,
          role: UserRole.SUPER_ADMIN,
          orgId: org.id,
          isActive: true,
        },
      })
  );

  const facultyDocs = [];
  for (let i = 1; i <= 4; i++) {
    const dept = i <= 2 ? cseDept : eceDept;
    const email = `faculty${i}@ait.edu`;
    const fac = await findOrCreate(
      () => prisma.user.findUnique({ where: { email } }),
      () =>
        prisma.user.create({
          data: {
            name: `Prof. Faculty ${i}`,
            email,
            passwordHash: facultyHash,
            role: UserRole.FACULTY,
            orgId: org.id,
            departmentId: dept.id,
            isActive: true,
          },
        })
    );
    facultyDocs.push(fac);
  }

  // 3. 3 Batches
  const batchSpecs = [
    {
      name: 'CSE-2026-A',
      dept: cseDept,
      faculty: [facultyDocs[0].id, facultyDocs[1].id],
      doubleEval: true,
    },
    {
      name: 'CSE-2026-B',
      dept: cseDept,
      faculty: [facultyDocs[1].id],
      doubleEval: false,
    },
    {
      name: 'ECE-2026-A',
      dept: eceDept,
      faculty: [facultyDocs[2].id, facultyDocs[3].id],
      doubleEval: false,
    },
  ];

  const batches = [];
  for (const spec of batchSpecs) {
    const b = await findOrCreate(
      () =>
        prisma.batch.findUnique({
          where: {
            departmentId_name_academicYear: {
              departmentId: spec.dept.id,
              name: spec.name,
              academicYear: '2025-2026',
            },
          },
        }),
      () =>
        prisma.batch.create({
          data: {
            orgId: org.id,
            departmentId: spec.dept.id,
            name: spec.name,
            academicYear: '2025-2026',
            facultyIds: spec.faculty,
            evaluatorIds: spec.faculty,
            doubleEvaluation: spec.doubleEval,
          },
        })
    );
    batches.push(b);
  }

  // 4. 30 Students across 3 batches
  const studentDocs = [];
  for (let i = 1; i <= 30; i++) {
    const batchIdx = (i - 1) % 3;
    const batch = batches[batchIdx];
    const email = `student${i}@ait.edu`;
    const stu = await findOrCreate(
      () => prisma.user.findUnique({ where: { email } }),
      () =>
        prisma.user.create({
          data: {
            name: `Student ${i}`,
            email,
            passwordHash: studentHash,
            role: UserRole.STUDENT,
            rollNumber: `AIT26-${String(i).padStart(3, '0')}`,
            orgId: org.id,
            departmentId: batch.departmentId,
            batchId: batch.id,
            year: 4,
            skills: i % 2 === 0 ? ['DSA', 'Python', 'SQL'] : ['Java', 'React', 'OS'],
            isActive: true,
          },
        })
    );
    studentDocs.push(stu);
  }

  // 5. Question Bank across all 6 rounds (including a real playable WAV asset for Listening)
  let seededListeningAsset = await prisma.mediaAsset.findFirst({
    where: {
      ownerId: adminUser.id,
      category: 'LISTENING_AUDIO',
      originalName: 'seed-engineering-sync.wav',
    },
  });
  if (!seededListeningAsset) {
    const wavBuf = buildSeedWavBuffer();
    const { storageKey } = await storageService.saveBuffer(
      'listening_audio',
      'seed-engineering-sync.wav',
      wavBuf
    );
    seededListeningAsset = await prisma.mediaAsset.create({
      data: {
        ownerId: adminUser.id,
        category: 'LISTENING_AUDIO',
        mimeType: 'audio/wav',
        originalName: 'seed-engineering-sync.wav',
        sizeBytes: wavBuf.length,
        storageKey,
      },
    });
  }

  const seedQuestions: Array<
    Omit<Prisma.QuestionCreateInput, 'id' | 'version' | 'isLatest' | 'isActive' | 'createdAt' | 'updatedAt'>
  > = [
    // Round 1 - Listening, Reading, Speaking, Writing
    {
      questionGroupId: 'seed-r1-listening-1',
      roundType: RoundType.COMMUNICATION,
      subType: QuestionSubType.LISTENING,
      title: 'Engineering Sync Briefing',
      prompt: 'Listen to the engineering standup clip and answer the questions below.',
      difficulty: DifficultyLevel.EASY,
      audioAssetId: seededListeningAsset.id,
      maxPlays: 2,
      marks: 4,
      subQuestions: [
        {
          id: 'l-1',
          prompt: 'Which environment receives the Friday release?',
          questionKind: 'MCQ',
          options: ['Production', 'Staging', 'QA Sandbox'],
          correctAnswer: 'Staging',
          marks: 2,
        },
        {
          id: 'l-2',
          prompt: 'Complete the phrase: Latency must stay below 200 ___.',
          questionKind: 'FILL_BLANK',
          options: [],
          correctAnswer: 'ms',
          marks: 2,
        },
      ],
    },
    {
      questionGroupId: 'seed-r1-reading-1',
      roundType: RoundType.COMMUNICATION,
      subType: QuestionSubType.READING,
      title: 'Distributed Caching Fundamentals',
      prompt: 'Read the passage carefully and answer the comprehension questions.',
      passage:
        'Read-through caches reduce database load by serving frequently accessed keys from memory. However, cache invalidation strategies such as TTL or write-through must be chosen carefully to avoid stale reads.',
      difficulty: DifficultyLevel.MEDIUM,
      marks: 4,
      subQuestions: [
        {
          id: 'r-1',
          prompt: 'Read-through caches increase primary database read load.',
          questionKind: 'TRUE_FALSE',
          options: ['True', 'False'],
          correctAnswer: 'False',
          marks: 2,
        },
        {
          id: 'r-2',
          prompt: 'Which strategy is mentioned to avoid stale reads?',
          questionKind: 'MCQ',
          options: ['TTL', 'Full table scan', 'Sharding'],
          correctAnswer: 'TTL',
          marks: 2,
        },
      ],
    },
    {
      questionGroupId: 'seed-r1-speaking-1',
      roundType: RoundType.COMMUNICATION,
      subType: QuestionSubType.SPEAKING,
      title: 'Project Walkthrough & Self Introduction',
      prompt:
        'Introduce yourself in 60 seconds and explain the hardest technical challenge you solved in your capstone project.',
      difficulty: DifficultyLevel.EASY,
      prepSeconds: 15,
      durationSeconds: 60,
      marks: 25,
    },
    {
      questionGroupId: 'seed-r1-writing-1',
      roundType: RoundType.COMMUNICATION,
      subType: QuestionSubType.WRITING,
      title: 'Client Escalation Follow-Up Email',
      prompt:
        'Write a professional email to a client explaining a 24-hour deployment delay and your mitigation plan.',
      difficulty: DifficultyLevel.MEDIUM,
      wordLimitMin: 60,
      wordLimitMax: 220,
      marks: 25,
    },
    // Round 2 - GD Topics
    {
      questionGroupId: 'seed-r2-gd-1',
      roundType: RoundType.GROUP_DISCUSSION,
      subType: QuestionSubType.GD_TOPIC,
      title: 'AI Pair Programming in Campus Hiring',
      prompt:
        'Should entry-level software engineering interviews allow AI coding assistants? Discuss trade-offs between productivity and fundamentals.',
      difficulty: DifficultyLevel.MEDIUM,
      gdCategory: 'Technology',
      marks: 30,
    },
    // Round 3 - Technical MCQs + Coding
    {
      questionGroupId: 'seed-r3-mcq-1',
      roundType: RoundType.TECHNICAL,
      subType: QuestionSubType.MCQ,
      title: 'Binary Search Time Complexity',
      prompt:
        'What is the worst-case time complexity of binary search on a sorted array of N elements?',
      difficulty: DifficultyLevel.EASY,
      topics: ['DSA', 'Searching'],
      section: 'DSA',
      options: ['O(1)', 'O(log N)', 'O(N)', 'O(N log N)'],
      correctOptionIndex: 1,
      explanation: 'Binary search halves the search interval on each comparison.',
      marks: 2,
      negativeMarks: 0.5,
    },
    {
      questionGroupId: 'seed-r3-mcq-2',
      roundType: RoundType.TECHNICAL,
      subType: QuestionSubType.MCQ,
      title: 'ACID Isolation Property',
      prompt: 'Which ACID property guarantees concurrent transactions do not corrupt each other?',
      difficulty: DifficultyLevel.EASY,
      topics: ['DBMS'],
      section: 'DBMS',
      options: ['Atomicity', 'Consistency', 'Isolation', 'Durability'],
      correctOptionIndex: 2,
      explanation: 'Isolation ensures intermediate transaction states are hidden from others.',
      marks: 2,
      negativeMarks: 0.5,
    },
    {
      questionGroupId: 'seed-r3-code-1',
      roundType: RoundType.TECHNICAL,
      subType: QuestionSubType.CODING,
      title: 'Pair Sum Count',
      prompt: 'Given N and target T followed by N integers, print the count of pairs summing to T.',
      constraints: '1 <= N <= 10^4',
      difficulty: DifficultyLevel.MEDIUM,
      topics: ['DSA', 'Hashing'],
      marks: 20,
      sampleCases: [{ input: '4 6\n1 5 7 -1', expectedOutput: '2', isHidden: false }],
      hiddenCases: [{ input: '3 4\n2 2 2', expectedOutput: '3', isHidden: true }],
      complexityNotes: 'Optimal solution runs in O(N) time and O(N) space using a hash map.',
    },
    // Round 4 - Debugging
    {
      questionGroupId: 'seed-r4-debug-1',
      roundType: RoundType.DEBUGGING,
      subType: QuestionSubType.DEBUGGING,
      title: 'Fix Off-by-One Loop Bound',
      prompt: 'The function should return the sum of 1..N inclusive, but currently misses N.',
      difficulty: DifficultyLevel.EASY,
      topics: ['Debugging', 'Loops'],
      language: ProgrammingLanguage.PYTHON,
      buggyCode:
        'def sum_to_n(n):\n    total = 0\n    for i in range(1, n):\n        total += i\n    return total\n\nprint(sum_to_n(int(input())))',
      fixedReferenceCode:
        'def sum_to_n(n):\n    total = 0\n    for i in range(1, n + 1):\n        total += i\n    return total\n\nprint(sum_to_n(int(input())))',
      knownBugsCount: 1,
      hints: [
        { text: 'Check the upper bound of Python range(1, n).', penalty: 2 },
        { text: 'Change range(1, n) to range(1, n + 1).', penalty: 3 },
      ],
      marks: 15,
      sampleCases: [{ input: '5', expectedOutput: '15', isHidden: false }],
      hiddenCases: [{ input: '10', expectedOutput: '55', isHidden: true }],
    },
    // Round 5 - AI-Assisted Coding (with deliberate trap)
    {
      questionGroupId: 'seed-r5-ai-1',
      roundType: RoundType.AI_CODING,
      subType: QuestionSubType.AI_CODING,
      title: 'Token Bucket Rate Limiter',
      prompt: 'Implement a token bucket decision check handling burst=0 gracefully.',
      specText:
        'Input: capacity refillRate elapsedSec requestedTokens. Print ALLOW or REJECT. Note: capacity=0 must always REJECT without division by zero.',
      hasDeliberateTrap: true,
      trapDescription: 'Naive AI implementations divide by capacity when computing utilization.',
      difficulty: DifficultyLevel.MEDIUM,
      topics: ['System Design', 'Rate Limiting'],
      marks: 100,
      sampleCases: [{ input: '5 1 2 3', expectedOutput: 'ALLOW', isHidden: false }],
      hiddenCases: [{ input: '0 1 2 1', expectedOutput: 'REJECT', isHidden: true }],
    },
    // Round 6 - Aptitude across all 4 sections
    {
      questionGroupId: 'seed-r6-quant-1',
      roundType: RoundType.APTITUDE,
      subType: QuestionSubType.APTITUDE,
      title: 'Percentage Gain Calculation',
      prompt: 'A laptop marked at $800 is sold at a 15% discount. What is the selling price?',
      section: 'QUANT',
      difficulty: DifficultyLevel.EASY,
      options: ['$660', '$680', '$700', '$720'],
      correctOptionIndex: 1,
      explanation: '800 * 0.85 = 680.',
      marks: 2,
      negativeMarks: 0.5,
    },
    {
      questionGroupId: 'seed-r6-logical-1',
      roundType: RoundType.APTITUDE,
      subType: QuestionSubType.APTITUDE,
      title: 'Number Series',
      prompt: 'Find the missing number: 3, 6, 12, 24, ?',
      section: 'LOGICAL',
      difficulty: DifficultyLevel.EASY,
      options: ['36', '42', '48', '54'],
      correctOptionIndex: 2,
      explanation: 'Each term doubles the previous term.',
      marks: 2,
      negativeMarks: 0.5,
    },
    {
      questionGroupId: 'seed-r6-verbal-1',
      roundType: RoundType.APTITUDE,
      subType: QuestionSubType.APTITUDE,
      title: 'Synonym Check',
      prompt: 'Choose the closest synonym for "Pragmatic".',
      section: 'VERBAL',
      difficulty: DifficultyLevel.EASY,
      options: ['Impractical', 'Realistic', 'Ambiguous', 'Theoretical'],
      correctOptionIndex: 1,
      marks: 2,
      negativeMarks: 0.5,
    },
    {
      questionGroupId: 'seed-r6-di-1',
      roundType: RoundType.APTITUDE,
      subType: QuestionSubType.APTITUDE,
      title: 'Placement Ratio DI',
      prompt: 'If 90 out of 120 students in CSE were placed, what is the placement percentage?',
      section: 'DI',
      difficulty: DifficultyLevel.EASY,
      options: ['70%', '75%', '80%', '85%'],
      correctOptionIndex: 1,
      marks: 2,
      negativeMarks: 0.5,
    },
  ];

  const createdQuestions = [];
  for (const qData of seedQuestions) {
    const q = await findOrCreate(
      () =>
        prisma.question.findUnique({
          where: {
            questionGroupId_version: {
              questionGroupId: qData.questionGroupId,
              version: 1,
            },
          },
        }),
      () =>
        prisma.question.create({
          data: {
            ...qData,
            version: 1,
            isLatest: true,
            isActive: true,
          },
        })
    );
    createdQuestions.push(q);
  }

  // 6. Sample Assignment, Completed Aptitude Attempts & Pending R1 Evaluation Task
  const batchA = batches[0];
  let assignment = await prisma.testAssignment.findFirst({
    where: {
      title: 'Seeded Aptitude Placement Drive',
      batchId: batchA.id,
    },
  });
  if (!assignment) {
    assignment = await prisma.testAssignment.create({
      data: {
        title: 'Seeded Aptitude Placement Drive',
        mode: AssignmentMode.SINGLE,
        roundType: RoundType.APTITUDE,
        rounds: [RoundType.APTITUDE],
        batchId: batchA.id,
        startWindow: new Date(Date.now() - 86400 * 1000),
        endWindow: new Date(Date.now() + 30 * 86400 * 1000),
        attemptLimit: 3,
        doubleEvaluation: false,
        createdBy: facultyDocs[0].id,
      },
    });
  }

  const aptQuestions = createdQuestions.filter((q) => q.roundType === RoundType.APTITUDE);
  const existingAttempt = await prisma.roundAttempt.findFirst({
    where: {
      studentId: studentDocs[0].id,
      assignmentId: assignment.id,
    },
  });
  if (!existingAttempt && aptQuestions.length > 0) {
    await prisma.roundAttempt.create({
      data: {
        assignmentId: assignment.id,
        studentId: studentDocs[0].id,
        batchId: batchA.id,
        roundType: RoundType.APTITUDE,
        attemptNumber: 1,
        status: AttemptStatus.EVALUATED,
        startedAt: new Date(Date.now() - 600_000),
        expiresAt: new Date(Date.now() + 1200_000),
        submittedAt: new Date(),
        questionIds: aptQuestions.map((q) => q.id),
        answers: aptQuestions.map((q) => ({
          questionId: q.id,
          selectedOptionIndex: q.correctOptionIndex ?? undefined,
          audioPlayCount: 0,
          markedForReview: false,
          timeSpentSec: 20,
          visited: true,
        })),
        proctoringPolicy: {
          roundType: RoundType.APTITUDE,
          fullscreenRequired: true,
          tabSwitchLimit: 3,
          blockCopyPaste: true,
          webcamSnapshotIntervalSec: 30,
          multiFaceDetection: true,
          autoSubmitOnViolation: true,
          maxViolations: 5,
        },
        autoScore: 8,
        finalScore: 8,
        originalScore: 8,
        maxPossibleScore: 8,
        metrics: {
          totalQuestions: 4,
          attemptedCount: 4,
          correctCount: 4,
          wrongCount: 0,
          accuracyPct: 100,
          avgTimePerQuestionSec: 20,
          batchPercentile: 100,
        } as Prisma.InputJsonValue,
      },
    });
  }

  // Pending Round 1 Writing EvaluationTask for Faculty Queue demo
  const r1WriteQ = createdQuestions.find((q) => q.questionGroupId === 'seed-r1-writing-1');
  const writeRubric = await prisma.rubric.findFirst({
    where: { subType: 'WRITING', isActive: true },
  });
  if (r1WriteQ && writeRubric) {
    const existingR1Attempt = await prisma.roundAttempt.findFirst({
      where: {
        studentId: studentDocs[0].id,
        roundType: RoundType.COMMUNICATION,
      },
    });
    if (!existingR1Attempt) {
      const textAnswer =
        'Dear Client, We are delaying our production deployment by 24 hours to complete final regression checks. Staging remains available for verification.';
      const r1Attempt = await prisma.roundAttempt.create({
        data: {
          studentId: studentDocs[0].id,
          batchId: batchA.id,
          roundType: RoundType.COMMUNICATION,
          attemptNumber: 1,
          status: AttemptStatus.PENDING_EVAL,
          startedAt: new Date(Date.now() - 900_000),
          expiresAt: new Date(Date.now() + 900_000),
          submittedAt: new Date(),
          questionIds: [r1WriteQ.id],
          answers: [
            {
              questionId: r1WriteQ.id,
              textAnswer,
              audioPlayCount: 0,
              markedForReview: false,
              timeSpentSec: 120,
              visited: true,
            },
          ],
          proctoringPolicy: {
            roundType: RoundType.COMMUNICATION,
            fullscreenRequired: true,
            tabSwitchLimit: 3,
            blockCopyPaste: true,
            webcamSnapshotIntervalSec: 30,
            multiFaceDetection: true,
            autoSubmitOnViolation: true,
            maxViolations: 5,
          },
          autoScore: 0,
          finalScore: 0,
          maxPossibleScore: 25,
        },
      });

      await prisma.evaluationTask.create({
        data: {
          attemptId: r1Attempt.id,
          studentId: studentDocs[0].id,
          batchId: batchA.id,
          questionId: r1WriteQ.id,
          subType: 'WRITING',
          writingText: textAnswer,
          wordCount: 22,
          rubricId: writeRubric.id,
          doubleEvaluation: true,
          assignedEvaluators: [facultyDocs[0].id, facultyDocs[1].id],
          status: EvaluationStatus.PENDING,
          maxScore: 25,
        },
      });
    }
  }

  // Scheduled GD Session
  const gdTopic = createdQuestions.find((q) => q.questionGroupId === 'seed-r2-gd-1');
  if (
    gdTopic &&
    !(await prisma.gDSession.findFirst({ where: { title: 'Seeded Placement GD #1' } }))
  ) {
    const batchAStudents = studentDocs.filter((s) => s.batchId === batchA.id);
    if (batchAStudents.length >= 4) {
      await prisma.gDSession.create({
        data: {
          title: 'Seeded Placement GD #1',
          batchId: batchA.id,
          topicId: gdTopic.id,
          roomName: 'gd-seed-room-1',
          sessionCode: 'GD-SEED01',
          status: GDSessionStatus.SCHEDULED,
          prepSeconds: 120,
          discussSeconds: 600,
          recordingEnabled: false,
          peerFeedbackEnabled: true,
          facultyIds: [facultyDocs[0].id],
          participantIds: batchAStudents.slice(0, 6).map((s) => s.id),
          participantMetrics: batchAStudents.slice(0, 6).map((s) => ({
            studentId: s.id,
            speakingTimeSec: 0,
            joinLeaveLogs: [],
          })),
        },
      });
    }
  }

  return {
    orgCode: org.code,
    batchesCount: batches.length,
    studentsCount: studentDocs.length,
    questionsCount: createdQuestions.length,
  };
}

if (require.main === module) {
  connectDatabase()
    .then(async () => {
      const summary = await runSeed();
      logger.info('Database seeded successfully', summary);
      await disconnectDatabase();
      process.exit(0);
    })
    .catch((err) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2031'
      ) {
        logger.error(
          'Seed failed (P2031): MongoDB must run as a replica set for Prisma writes. Configure a 1-node replica set (rs0) in mongod.cfg and run rs.initiate() — see README.md.'
        );
        process.exit(1);
      }
      logger.error('Seed failed', {
        error: err instanceof Error ? err.message : String(err),
      });
      process.exit(1);
    });
}
