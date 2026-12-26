# System Architecture — Mock Interview Platform

## 1. Architectural Overview & Design Principles

The **Mock Interview Platform** is a full-stack, multi-portal assessment system designed for college placement preparation across **6 structured interview rounds**, supporting **1,000+ registered users** and **300+ concurrent test takers**.

### Core Architecture Topology
- **Monorepo (`pnpm` workspaces)**:
  - `candidate/` — Next.js (App Router, TypeScript, Tailwind CSS) portal for **Students** and **Faculty**.
  - `admin/` — Next.js (App Router, TypeScript, Tailwind CSS) portal for **Super Admins**.
  - `backend/` — Node.js + Express + TypeScript REST API & Socket.IO real-time server.
  - `packages/` — Shared TypeScript contracts (`@mock/types`), atomic UI primitives & design tokens (`@mock/ui`), and shared validation/scoring utilities (`@mock/utils`).
  - `compiler/` — **Dockerfiles and sandbox runner scripts ONLY for multi-language code compilation & execution** (Java, Python, C# / .NET).
- **Database**: Single **MongoDB** cluster (local `mongod` replica set in development / MongoDB Atlas in production) accessed exclusively by `backend/`.
- **Strict Scope Boundaries (Requirement Reconciliation)**:
  1. **No Judge0**: Rounds 3 and 4 execute code exclusively via our custom Docker-based sandbox engine (`compiler/` + `backend/src/services/compiler.service.ts`). Docker is used **only** for the compiler/execution sandbox — Node.js, Next.js, and MongoDB run natively.
  2. **AI Scope (Round 5 Only)**: AI provider configuration, encrypted API keys, prompt templates, and token/cost tracking apply **strictly to Round 5 (AI-Assisted Coding)**.
  3. **Round 1 (Communication) — No AI / No Whisper**: Listening and Reading are auto-graded via answer keys. Speaking (browser audio recording) and Writing (auto-saved text) are queued for **manual Faculty evaluation** (with rubric scoring, evaluator assignment, and optional double-evaluation).
  4. **Round 2 (Group Discussion) — No AI Bots / No Transcription**: Live audio/video rooms powered by **LiveKit** for 4–8 students + silent Faculty observer(s). Tracks only non-AI telemetry (speaking duration via client audio-activity detection + join/leave timestamps).

```mermaid
flowchart TB
    subgraph Clients["Frontend Applications (Next.js + Tailwind + Recharts + Monaco)"]
        CP["Candidate Portal\n(Student & Faculty)\nPort 3000"]
        AP["Super Admin Portal\n(Super Admin)\nPort 3001"]
    end

    subgraph Shared["Shared Monorepo Packages"]
        UI["@mock/ui (Design System + Atomic Components)"]
        TYPES["@mock/types (DTOs, Roles, Schemas)"]
    end

    subgraph Backend["Shared Backend (Node.js + Express + Socket.IO) - Port 4000"]
        API["REST API (/api/v1/*)"]
        WS["Socket.IO Gateway\n(Proctoring, GD Sync, R5 AI Stream)"]
        QUEUE["Bounded Execution Queue\n(In-Memory + MongoDB Job State)"]
        SERVICES["Core Services\n(Auth, Storage, Compiler, AI-R5, LiveKit, PDF/Excel)"]
    end

    subgraph Infra["Data, Media & Sandbox"]
        MONGO[("MongoDB\n(Single Source of Truth)")]
        FS[("Media Storage\n(Local / S3-Compatible)")]
        LK["LiveKit SFU\n(GD Audio/Video Rooms)"]
        DOCKER["Docker Compiler Sandboxes\n(Java, Python, C# / .NET)\n--network=none"]
        LLM["External LLM Provider\n(Round 5 Only)"]
    end

    CP --> API
    CP --> WS
    CP --> LK
    AP --> API
    CP -.-> UI
    AP -.-> UI
    CP -.-> TYPES
    AP -.-> TYPES
    Backend -.-> TYPES

    API --> SERVICES
    WS --> SERVICES
    SERVICES --> MONGO
    SERVICES --> FS
    SERVICES --> LK
    SERVICES --> QUEUE
    QUEUE --> DOCKER
    SERVICES --> LLM
```

---

## 2. Authentication, Authorization & Portal Isolation

### Token Strategy
- **Access Token (JWT, HS256/RS256)**: Short-lived (**15 minutes**), carries `{ sub: userId, role, orgId, batchId, portal }`. Sent via `Authorization: Bearer <token>` (and mirrored in a lightweight session cookie for Next.js SSR middleware checks).
- **Refresh Token**: Cryptographically random opaque token (64 bytes), **7-day TTL**, stored as a **SHA-256 hash** in MongoDB (`RefreshToken` collection) with `familyId` for **token rotation and reuse detection**. If a previously rotated refresh token is replayed, the entire token family is revoked immediately.

### Role-Based Access Control (RBAC)
| Role | Allowed Portal | Core Capabilities |
| :--- | :--- | :--- |
| `STUDENT` | Candidate Portal | Profile management, system check, assigned tests, full mock & single rounds, results, leaderboards, PDF scorecard |
| `FACULTY` | Candidate Portal | Batch creation & CSV import, test assignment, Round 1 evaluation queue, Round 2 live GD observation & scoring, score overrides, batch analytics, PDF/Excel exports |
| `SUPER_ADMIN` | Super Admin Portal | Orgs/Depts/Batches/Users, Question Bank CRUD & versioning, Round & Full-Mock configs, Rubric Manager, Evaluator rules, Round 5 AI config & cost ledger, Proctoring rules, Audit Logs |

### Portal & Resource Isolation Middleware
- `authenticate`: Verifies JWT signature & expiration; checks user `isActive === true`.
- `authorizeRoles(...roles)`: Enforces role whitelist per endpoint.
- `authorizePortal('CANDIDATE' | 'ADMIN')`: Prevents `STUDENT`/`FACULTY` tokens from accessing `/api/v1/admin/*` and ensures portal login endpoints validate role eligibility.
- `authorizeBatchScope`: Ensures `FACULTY` can only manage/score students and sessions within their assigned batches/departments, and `STUDENT` can only read/write their own attempts.

---

## 3. Database Architecture (MongoDB)

All collections live in a single MongoDB database with Mongoose schemas, strict validation, and compound indexes tuned for 300+ concurrent test takers.

### Entity Relationship Diagram

```mermaid
erDiagram
    Organization ||--o{ Department : has
    Department ||--o{ Batch : contains
    Batch ||--o{ User : enrolls
    User ||--o{ RefreshToken : owns
    User ||--o{ AuditLog : triggers

    Question ||--o{ Question : versions
    Rubric ||--o{ RoundConfig : configures
    RoundConfig ||--o{ TestAssignment : schedules
    Batch ||--o{ TestAssignment : receives

    User ||--o{ MockSession : takes
    MockSession ||--o{ RoundAttempt : contains
    TestAssignment ||--o{ RoundAttempt : spawns
    RoundAttempt ||--o{ ProctoringEvent : logs
    RoundAttempt ||--o| EvaluationTask : queues
    RoundAttempt ||--o| AISessionLog : records

    GDSession ||--o{ RoundAttempt : evaluates
    AIConfig ||--o{ AIUsageLog : meters
```

### Key Collections & Indexing Strategy

1. **Identity & Organization**:
   - `organizations`: `{ name, code, domain, isActive, settings }`
   - `departments`: `{ orgId, name, code }` — index `{ orgId: 1, code: 1 }` (unique)
   - `batches`: `{ orgId, departmentId, name, academicYear, facultyIds[], evaluatorIds[] }`
   - `users`: `{ orgId, departmentId, batchId, email, passwordHash, role, name, rollNumber, year, skills[], isActive, lastLoginAt }` — unique index `{ email: 1 }`, index `{ batchId: 1, role: 1 }`
   - `refreshtokens`: `{ userId, tokenHash, familyId, expiresAt, revokedAt }` — TTL index on `expiresAt`
   - `auditlogs`: `{ actorId, actorRole, action, resourceType, resourceId, before, after, ip, userAgent, createdAt }` — index `{ createdAt: -1 }`, `{ resourceType: 1, resourceId: 1 }`

2. **Question Bank & Versioning**:
   - `questions`:
     - Common: `{ questionGroupId, version, isLatest, roundType (1..6), subType, title, prompt, difficulty, topics[], tags[], marks, negativeMarks, isActive, createdBy }`
     - Round-specific payloads:
       - `listening`: `{ audioAssetId, maxPlays, subQuestions[] }`
       - `reading`: `{ passage, subQuestions[] }`
       - `speaking` / `writing`: `{ prepSeconds, durationSeconds, wordLimitMin, wordLimitMax, imageAssetId }`
       - `gdTopic`: `{ category, promptContext }`
       - `mcq` / `aptitude`: `{ section (QUANT|LOGICAL|VERBAL|DI|TECH), options[], correctOptionIndex, explanation }`
       - `coding`: `{ constraints, starterCodeByLang, sampleCases[], hiddenCases[], timeLimitMs, memoryLimitMb, complexityNotes }`
       - `debugging`: `{ language, buggyCode, fixedReferenceCode, knownBugsCount, hints[{ text, penalty }], sampleCases[], hiddenCases[] }`
       - `aiCoding`: `{ starterCodeByLang, specText, hasDeliberateTrap, trapDescription, sampleCases[], hiddenCases[] }`
     - Indexes: `{ roundType: 1, isLatest: 1, isActive: 1, difficulty: 1 }`, `{ questionGroupId: 1, version: -1 }`

3. **Configurations, Rubrics & Assignments**:
   - `rubrics`: `{ name, roundType (1|2), subType (SPEAKING|WRITING|GD), criteria[{ key, label, description, maxMarks, weightage }], isActive }`
   - `roundconfigs`: `{ roundType, enabled, durationSeconds, sectionalTimers, questionCount, passMarks, attemptLimit, negativeMarking, adaptiveDifficulty, maxAudioPlays, proctoringPolicy }`
   - `fullmockconfigs`: `{ orgId, roundOrder[1..6], breakSecondsBetweenRounds, weights{ r1..r6 }, passThreshold, readinessBands[] }`
   - `testassignments`: `{ title, mode (SINGLE|FULL_MOCK), roundType, batchId, studentIds[], startWindow, endWindow, attemptLimit, doubleEvaluation, evaluatorIds[], createdBy }` — index `{ batchId: 1, startWindow: 1, endWindow: 1 }`

4. **Attempts, Scoring & Overrides**:
   - `mocksessions`: `{ studentId, assignmentId, fullMockConfigId, roundOrder[], currentRoundIndex, status, roundAttemptIds[], finalWeightedScore, readinessRating, startedAt, completedAt }`
   - `roundattempts`:
     - `{ mockSessionId, assignmentId, studentId, batchId, roundType, attemptNumber, status (IN_PROGRESS|SUBMITTED|PENDING_EVAL|EVALUATED|AUTO_SUBMITTED), startedAt, expiresAt, submittedAt }`
     - `{ questionIds[], answers[], codeSubmissions[], runCount, hintsUsed[], plagiarismHashes[] }`
     - `{ autoScore, manualScore, finalScore, originalScore, overriddenScore, overrideBy, overrideReason, overriddenAt, sectionBreakdown, metrics }`
     - Indexes: `{ studentId: 1, roundType: 1, createdAt: -1 }`, `{ batchId: 1, roundType: 1, status: 1 }`, `{ assignmentId: 1, studentId: 1 }`

5. **Round-Specific Operational Collections**:
   - `evaluationtasks` (Round 1 S & W): `{ attemptId, studentId, batchId, subType (SPEAKING|WRITING), audioAssetId, writingText, rubricId, doubleEvaluation, assignedEvaluators[], reviews[{ evaluatorId, scoresByCriterion, totalScore, comment, submittedAt }], status (PENDING|IN_REVIEW|COMPLETED), finalAveragedScore }` — index `{ assignedEvaluators: 1, status: 1 }`
   - `gdsessions` (Round 2): `{ assignmentId, batchId, topicId, roomName, status (SCHEDULED|PREP|DISCUSSION|PEER_FEEDBACK|COMPLETED), prepSeconds, discussSeconds, recordingEnabled, peerFeedbackEnabled, recordingAssetId, facultyIds[], participantIds[], participantMetrics[{ studentId, speakingTimeSec, joinLeaveLogs[] }], facultyEvaluations[{ evaluatorId, scoresByStudent[] }], peerEvaluations[{ fromStudentId, toStudentId, scores }] }`
   - `aiconfigs` (Round 5 only): `{ provider, model, encryptedApiKey, systemPromptTemplate, evaluationRubricPrompt, temperature, maxTokensPerSession, costPer1kInput, costPer1kOutput, isActive }`
   - `aisessionlogs` (Round 5 only): `{ attemptId, studentId, events[{ seq, type (PROMPT|AI_RESPONSE|CODE_ACCEPT|CODE_EDIT|RUN), content, codeSnapshot, runPassedCount, timestamp }], collaborationMetrics{ promptClarity, iterativeRefinement, verificationRate, caughtTrap, overReliancePenalty }, outcomeScore, collabScore }`
   - `aiusagelogs` (Round 5 only): `{ attemptId, studentId, provider, model, promptTokens, completionTokens, estimatedCostUsd, createdAt }`
   - `proctoringevents`: `{ attemptId, studentId, type (TAB_SWITCH|WINDOW_BLUR|FULLSCREEN_EXIT|COPY_PASTE|MULTI_FACE|NO_FACE|SNAPSHOT), severity, metadata, snapshotAssetId, createdAt }` — index `{ attemptId: 1, createdAt: 1 }`

---

## 4. Detailed Round Architectures

### Round 1: Communication (LSRW)
- **Listening**: Audio streamed via authenticated range-request endpoint; client & server both enforce `playCount <= config.maxAudioPlays` (recorded on `RoundAttempt`). MCQ / fill-in-the-blank auto-graded immediately against answer keys.
- **Reading**: Passage + MCQ / True-False / Fill-in-the-blank auto-graded immediately.
- **Speaking**: Prompt + optional image displayed; prep countdown timer -> MediaRecorder API captures WebM/Opus audio in browser -> uploaded via multipart to `MediaAsset` storage -> creates `EvaluationTask` (`SPEAKING`). **Zero transcription, zero AI scoring.**
- **Writing**: Email/essay/letter editor with live word counter, min/max word constraints, and 5-second autosave -> creates `EvaluationTask` (`WRITING`). **Zero AI scoring.**
- **Faculty Evaluation Queue**:
  - Assigned faculty see pending tasks filtered by batch.
  - Double-evaluation mode requires 2 distinct faculty reviews; score is averaged automatically once both complete.
  - L & R scores appear immediately; S & W show `"Pending Evaluation"` until `EvaluationTask.status === COMPLETED`.

### Round 2: Group Discussion (LiveKit)
- **Room Lifecycle**: Faculty schedules `GDSession` with 4–8 students (manual or random batch allocation) and assigns a `GDTopic`.
- **LiveKit Integration**: Backend mints scoped LiveKit JWTs (`canPublish: true` for students during discussion, `canPublish: false, hidden/observer` metadata for Faculty; optional LiveKit Egress recording if `recordingEnabled`).
- **State Machine (Server-Driven via Socket.IO)**:
  `SCHEDULED` -> `PREP` (countdown, mics muted) -> `DISCUSSION` (timer running, LiveKit audio active) -> `PEER_FEEDBACK` (if enabled, anonymous quick rating modal) -> `COMPLETED`.
- **Non-AI Telemetry**: Browser WebAudio / LiveKit active-speaker events emit periodic speaking-duration deltas (`speakingTimeSec`) and socket/LiveKit webhooks log `join`/`leave` timestamps. **Zero AI bots, zero transcription, zero AI analysis.**
- **Live Scoring**: Faculty score each student live in the side panel using Super Admin's GD Rubric + comments.

### Round 3: Technical Module (MCQ + Coding)
- **Part A (MCQ)**: Topic-tagged (`DSA`, `DBMS`, `OS`, `CN`, `OOP`, `Languages`), randomized order, optional adaptive difficulty (next question difficulty shifts +/-1 based on rolling accuracy), configurable negative marking.
- **Part B (Coding)**:
  - Monaco Editor supporting **Java, Python, and C# (.NET)**.
  - **Run** executes sample test cases; **Submit** executes sample + hidden test cases (hidden test inputs/outputs never leave the backend).
  - Partial scoring: `(passedCases / totalCases) * maxMarks`.
  - **Plagiarism Hash Check**: AST/token-normalized Rabin-Karp / SimHash fingerprint stored per submission; flags high-similarity pairs within the same batch/assignment for faculty review.

### Round 4: Debugging
- Student receives buggy code + problem statement + failing sample output in Monaco.
- Hints are unlocked sequentially (`hintsUsed[]`), deducting configured hint penalties from the final score.
- Scoring combines: test cases passed, bugs fixed, run efficiency, time taken, and hint penalties.
- Results page renders a side-by-side **Monaco Diff** between the original buggy code and the student's final fixed code.

### Round 5: AI-Assisted Coding (Exclusive AI Module)
- Split workspace: Monaco Editor + Test Runner on the left, **Built-in AI Assistant Chat Panel** on the right.
- Every interaction is appended chronologically to `AISessionLog`:
  - `PROMPT` (user message)
  - `AI_RESPONSE` (streamed from Super Admin-configured LLM using decrypted key; token usage logged to `AIUsageLog`)
  - `CODE_ACCEPT` / `CODE_EDIT` (tracks whether student blindly copy-pasted AI code or edited/verified it)
  - `RUN` (tracks test execution immediately after AI suggestions)
- **Evaluation Engine**:
  - **Outcome Score**: Automated pass rate on sample + hidden test cases via Docker sandbox.
  - **AI-Collaboration Score**: Evaluated using Super Admin's Round 5 prompt template + heuristic telemetry (edit-distance after paste to detect over-reliance, test-run frequency after AI output, prompt specificity, and whether the student caught any deliberate spec trap).
  - **Timeline Replay**: Interactive scrubber in the result view showing prompt -> AI reply -> code diff -> test run over time.

### Round 6: Aptitude
- Four sections: Quantitative, Logical Reasoning, Verbal Ability, Data Interpretation.
- Supports sectional timers or single global timer, interactive Question Palette (`Answered`, `Not Answered`, `Marked for Review`, `Not Visited`), negative marking, and question shuffling.
- Computes section-wise accuracy, avg time per question (tracked via question focus timestamps), and **batch percentile** via MongoDB aggregation.

### Full Mock Interview Mode
- Runs enabled rounds in Super Admin's configured sequence with timed break intervals between rounds.
- Aggregates `RoundAttempt` scores using `FullMockConfig.weights` into `finalWeightedScore` and maps to an **Overall Readiness Rating** (e.g., *Placement Ready*, *Strong*, *Developing*, *Needs Practice*). If Round 1 S/W or Round 2 GD is pending evaluation, the Full Mock status shows *Provisional* until manual evaluations finish.

---

## 5. Custom Docker Code Execution Engine (No Judge0)

To isolate untrusted student code across 300+ concurrent test takers without Judge0:
1. **Pre-built Minimal Images (`compiler/`)**:
   - `mock-runner-java`: `eclipse-temurin:21-jdk-alpine`
   - `mock-runner-python`: `python:3.12-alpine`
   - `mock-runner-csharp`: `mcr.microsoft.com/dotnet/sdk:8.0`
2. **Container Hardening Flags**:
   - `--network=none` (zero outbound/inbound network)
   - `--read-only` rootfs with size-capped `--tmpfs /tmp:rw,noexec,nosuid,size=64m` (or writable `/sandbox` mounted per job, cleaned immediately)
   - `--memory=256m --memory-swap=256m`
   - `--cpus=0.5 --pids-limit=64`
   - `--cap-drop=ALL --security-opt=no-new-privileges`
   - Non-root UID inside container + hard `SIGKILL` wall-clock timeout wrapper in Node.js.
3. **Bounded Concurrency Queue**:
   - `CompilerQueueService` caps simultaneous Docker containers (configurable, e.g. `MAX_CONCURRENT_CONTAINERS=16`) with FIFO queuing and per-student rate limits (e.g., max 1 run every 3 seconds) to protect host CPU/RAM under peak 300-user load.
   - Batch-runs all test cases in a single container invocation per submission using a lightweight stdin/stdout delimiter harness inside the container, reducing container startup overhead by 5–10x.

---

## 6. Proctoring, Timers & High-Concurrency Resilience

- **Server-Authoritative Timers**:
  - Client countdowns are purely visual (`expiresAt - serverNowOffset`).
  - Backend rejects submissions/saves after `expiresAt + 5s` grace period and runs a background sweep job every 30s to auto-submit expired `IN_PROGRESS` attempts.
- **Autosave & Reconnect**:
  - Frontend autosaves answers/code every **5 seconds** (debounced) + on question switch + `beforeunload` beacon.
  - On page refresh or network drop, fetching the active attempt restores exact remaining time, saved answers, code, audio play counts, and violation counts.
- **Proctoring Pipeline**:
  - Client listeners: `visibilitychange`, `window.blur`, `fullscreenchange`, `copy/paste/contextmenu` blockers (driven by per-round `ProctoringPolicy`).
  - Webcam Snapshots: Periodic frame capture + lightweight client-side face-count detection (MediaPipe FaceDetector / BlazeFace) flagging `0` faces or `>1` faces -> uploaded & logged as `ProctoringEvent`.
  - Auto-Submit Threshold: Server increments violation count atomically (`$inc`); upon reaching `maxViolations`, backend transitions attempt to `AUTO_SUBMITTED` and emits a Socket.IO force-submit event to the client.
