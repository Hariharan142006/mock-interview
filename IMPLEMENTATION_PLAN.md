# Phased Implementation Plan — Mock Interview Platform

This plan executes the **Mock Interview Platform** strictly phase-by-phase. Each phase includes concrete engineering deliverables across `packages/`, `backend/`, `candidate/`, `admin/`, and `compiler/`, followed by a mandatory **Verification Gate** before advancing to the next phase.

> **Specification Reconciliation Notes**:
> - **Phase 4 (Coding & Debugging)**: Uses our **custom Docker sandbox compiler** (`compiler/` + `CompilerService`) instead of Judge0, per the explicit stack constraint (`donot use judge 0`, `use docker only for compiler`).
> - **Phase 5 (Communication — Round 1 LSRW)**: Listening & Reading are auto-graded; Speaking (browser MediaRecorder audio) & Writing (auto-saved text) go to the **Faculty Evaluation Queue** with Super Admin rubrics and **double-evaluation** support. **No Whisper, no transcription, and no AI scoring** in Round 1.
> - **Phase 6 (AI-Assisted Coding — Round 5)**: AI provider, encrypted API keys, prompt templates, and token/cost tracking apply **exclusively** to Round 5.
> - **Phase 7 (Group Discussion — Round 2)**: LiveKit audio/video rooms with silent Faculty observation, live rubric scoring, optional anonymous peer feedback, optional recording, and non-AI telemetry (speaking duration + join/leave logs) only.

---

## Phase 1: Monorepo Setup, DB Schema, Auth + RBAC & Base Portal Layouts

### Objectives
Establish the `pnpm` workspace monorepo, shared packages, MongoDB connection, JWT + Refresh Token rotation auth, RBAC middleware, and responsive dark/light base layouts for both portals.

### Deliverables
1. **Workspace & Shared Packages**:
   - `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.env.example`
   - `packages/types`: Core enums (`Role`, `Portal`, `RoundType`, `AttemptStatus`), auth DTOs, API response envelopes
   - `packages/utils`: Date/time helpers, Zod helpers
   - `packages/ui`: Shared Tailwind preset (`light`/`dark` CSS variables), `ThemeToggle`, `Button`, `Input`, `Badge`, `Spinner`, `Modal`, `DataTable`, `Toast`
2. **Backend Foundation (`backend/`)**:
   - `config/env.ts`, `config/db.ts` (MongoDB connection), `config/cors.ts`, `config/logger.ts`
   - `middleware/auth.middleware.ts`, `middleware/rbac.middleware.ts`, `middleware/validate.middleware.ts`, `middleware/error.middleware.ts`, `middleware/rateLimit.middleware.ts`
   - `modules/auth/` (`login`, `register`, `refresh` with token family rotation, `logout`, `me`)
   - `modules/users/` (`User` schema with profile fields: `departmentId`, `year`, `batchId`, `skills[]`)
   - `modules/audit/` (`AuditLog` schema & `audit.middleware.ts`)
3. **Candidate Portal (`candidate/`) & Admin Portal (`admin/`)**:
   - Next.js App Router + Tailwind + `@mock/ui` integration + `next-themes` (dark/light mode)
   - `middleware.ts` route protection (`STUDENT`/`FACULTY` in `candidate/`, `SUPER_ADMIN` in `admin/`)
   - Auth pages (`/login`, `/register` in `candidate/`; `/login` in `admin/`)
   - Atomic `PortalShellLayout` (Candidate) & `AdminSidebarLayout` (Admin) + Student Profile update page (`/student/profile`)

### Verification Gate 1
- `pnpm install` and `pnpm -r typecheck` pass with zero errors.
- `backend` connects to MongoDB; `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh` (verifying old refresh token invalidation), and `GET /auth/me` pass automated integration tests.
- Cross-portal RBAC check: `STUDENT` token is rejected (`403`) on `admin` endpoints; `SUPER_ADMIN` routes require `SUPER_ADMIN`.
- Both `candidate` (`:3000`) and `admin` (`:3001`) render cleanly in dark and light modes.

---

## Phase 2: Super Admin — Organization, Question Bank, Rubrics & Round Config

### Objectives
Enable Super Admins to manage colleges/departments/batches/users, author versioned questions for all 6 rounds, define rubrics for manual rounds, and configure rounds, full-mock weights, and proctoring policies.

### Deliverables
1. **Backend Modules**:
   - `modules/orgs/`: CRUD for `Organization`, `Department`, `Batch` + evaluator assignment per batch (`evaluatorIds[]`)
   - `modules/users/`: Admin user management, activate/deactivate, role assignment, CSV bulk user import (`excel.service.ts`)
   - `modules/questions/`: Versioned `Question` model (`questionGroupId`, `version`, `isLatest`) supporting all 9 subtypes (`listening`, `reading`, `speaking`, `writing`, `gdTopic`, `mcq`, `coding`, `debugging`, `aiCoding`, `aptitude`) + CSV/JSON bulk import + audio file upload (`media` module)
   - `modules/configs/`:
     - `RoundConfig` (duration, question count, section weights, negative marking, pass marks, attempt limits, enable/disable, `maxAudioPlays`)
     - `FullMockConfig` (round sequence, break durations, weighted percentages summing to 100%, readiness bands)
     - `Rubric` manager (Round 1 Speaking, Round 1 Writing, Round 2 GD criteria, max marks, weightage)
     - `ProctoringPolicy` per round (fullscreen, tab-switch limit, copy/paste block, snapshot interval, multi-face detection, auto-submit threshold)
     - Double-evaluation rule configuration
2. **Super Admin Portal (`admin/`)**:
   - Pages: `/organizations`, `/users`, `/questions`, `/rounds`, `/rubrics`, `/evaluators`, `/proctoring`, `/audit-logs`
   - Organisms: `QuestionBankEditor` (polymorphic per round/subtype + version history drawer), `BulkImportWizard`, `RoundConfigMatrix`, `FullMockWeightBuilder`, `RubricBuilder`, `AuditDiffDrawer`
3. **Candidate Portal (`candidate/` — Faculty Batch Setup)**:
   - `/faculty/batches`: Faculty batch creation & CSV student import

### Verification Gate 2
- Super Admin creates an Org -> Department -> Batch, imports 20 students via CSV, and assigns Faculty evaluators.
- Editing a published question creates `version: 2` (`isLatest: true`) while preserving `version: 1` for historical attempts.
- Attempting to save `FullMockConfig` weights that do not total 100% returns `400` validation error.
- Every admin mutation writes an `AuditLog` record visible in `/audit-logs`.

---

## Phase 3: Aptitude (Round 6) & Technical MCQ (Round 3A) End-to-End

### Objectives
Build the core high-concurrency exam engine (server-authoritative timers, 5s autosave, reconnect resume, question palette, mark-for-review, negative marking, adaptive difficulty) and deliver Round 6 and Round 3 Part A end-to-end.

### Deliverables
1. **Backend Modules**:
   - `modules/assignments/`: Faculty test assignment (`batchId`, `startWindow`, `endWindow`, `attemptLimit`)
   - `modules/attempts/`:
     - `startAttempt` (validates window & attempt limits, selects randomized/adaptive questions, strips answer keys, sets server `expiresAt`)
     - `autosave` (`PUT /attempts/:id/autosave` — stores answers & per-question time spent)
     - `submitAttempt` & `attempt-expiry.job.ts` (server-side auto-submit sweep every 30s)
     - Auto-grader for Round 6 (Quantitative, Logical, Verbal, DI) & Round 3A (topic-wise MCQ + optional adaptive difficulty + negative marking)
     - Batch percentile & accuracy calculation
2. **Candidate Portal (`candidate/`)**:
   - `/faculty/assignments`: Faculty assignment creation UI
   - `/student/exam/precheck/[assignmentId]`: System check (mic, camera, internet latency, fullscreen verification)
   - `useServerTimer`, `useAutosave`, `ExamShell`, `QuestionPalette`
   - `/student/exam/round6/[attemptId]` & `/student/exam/round3/[attemptId]` (Part A MCQ flow)
   - `/student/results/[attemptId]`: Section breakdown, accuracy, time per question, batch percentile

### Verification Gate 3
- Server timer test: Refreshing browser mid-test restores exact remaining seconds and saved answers; submitting after `expiresAt` is rejected or auto-graded from last autosaved state.
- Negative marking & sectional accuracy match unit test fixtures to 2 decimal places.
- Load test (k6/Autocannon): 300 concurrent autosave + answer fetch requests sustain p95 < 250ms against MongoDB.

---

## Phase 4: Custom Docker Compiler + Coding (Round 3B) & Debugging (Round 4)

### Objectives
Build the isolated Docker code execution engine (**no Judge0**) and complete Round 3 Part B (Coding) and Round 4 (Debugging).

### Deliverables
1. **Docker Compiler Sandboxes (`compiler/`)**:
   - Dockerfiles + batch runner scripts for **C (`gcc`)**, **C++ (`g++`)**, **Java (`temurin-21`)**, **Python (`3.12`)**, and **JavaScript (`node-20`)**
   - `compiler/build-images.ps1` & `.sh`
2. **Backend Execution & Plagiarism Services (`backend/`)**:
   - `services/compiler.service.ts`: Spawns hardened `docker run` (`--network=none --read-only --memory=256m --cpus=0.5 --pids-limit=64 --cap-drop=ALL`) through a bounded concurrency queue (`MAX_CONCURRENT_CONTAINERS`), enforcing strict wall-clock timeouts and returning compile errors, runtime errors, stdout, time, and memory stats
   - `packages/utils/src/plagiarism.ts`: Token-normalized SimHash fingerprint stored on every coding submission; cross-attempt similarity flagger
   - Round 3B endpoints: `POST /attempts/:id/code/run` (sample cases only), `POST /attempts/:id/code/submit` (sample + hidden cases, partial scoring)
   - Round 4 endpoints: `POST /attempts/:id/debug/hint` (progressive hint unlock with penalty), scoring formula combining bugs fixed, cases passed, runs, time taken, and hint penalties
3. **Candidate Portal (`candidate/`)**:
   - `MonacoCodeWorkspace` + `TestCasePanel` + language selector (C, C++, Java, Python, JS)
   - `/student/exam/round3/[attemptId]` (combined Part A MCQ + Part B Coding workspace)
   - `/student/exam/round4/[attemptId]` (buggy code loader, sequential hint drawer with penalty warning, run/submit)
   - `/student/results/[attemptId]` enhanced with **Monaco Diff Viewer** (original buggy vs student fixed code in Round 4) and complexity notes (Round 3)

### Verification Gate 4
- All 5 Docker images build cleanly and execute sample programs while blocking network access (`ping`/`curl` fails), fork bombs (`pids-limit`), and infinite loops (timeout kill).
- Hidden test cases never appear in network responses to the student client.
- Round 4 Diff Viewer accurately highlights changes between original buggy code and final submission, and hint penalties deduct deterministically.

---

## Phase 5: Round 1 — Communication (LSRW) & Faculty Evaluation Queue

### Objectives
Implement all 4 sections of Round 1 (Listening, Reading, Speaking, Writing) with browser audio recording, Faculty evaluation queue, customizable rubrics, and double-evaluation — strictly with **no Whisper and no AI scoring**.

### Deliverables
1. **Backend Modules**:
   - `modules/media/`: Authenticated audio streaming (range requests) for Listening prompts and upload storage for Speaking WebM/Opus recordings (`storage.service.ts`)
   - Round 1 submission logic:
     - Listening (server-enforced `maxPlays` counter) & Reading auto-graded immediately
     - Speaking (audio asset ref) & Writing (auto-saved text + word count) create `EvaluationTask` records
   - `modules/evaluations/`:
     - Queue API for Faculty (`PENDING`, `IN_REVIEW`, `COMPLETED`) filtered by assigned batches
     - Double-evaluation state machine: requires 2 distinct faculty evaluations when enabled; automatically averages criterion scores upon 2nd completion
     - Faculty score override support (`originalScore` + `overriddenScore` + `overrideReason`)
2. **Candidate Portal (`candidate/`)**:
   - `ListeningPlayer` (strict play-count lock), `ReadingPassagePane`, `SpeakingRecorder` (`useAudioRecorder` with prep timer + live waveform + upload), `WritingEditor` (live word counter + 5s autosave)
   - `/student/exam/round1/[attemptId]` & `/student/results/[attemptId]` (instant L & R scores; `"Pending Evaluation"` badge for S & W until graded)
   - `/faculty/evaluations`: Review queue with audio playback, writing text view, Super Admin rubric sliders (0–5 per criterion), comments, and status transitions

### Verification Gate 5
- Student cannot replay Listening audio beyond `maxAudioPlays` even after page reload (play count persisted in DB).
- Speaking audio records in browser, uploads to `media/`, and plays back cleanly in Faculty review queue.
- Double-evaluation workflow: Task stays `IN_REVIEW` after 1st faculty submission and transitions to `COMPLETED` with exact averaged S & W scores after 2nd faculty submission.
- Zero Whisper/AI calls exist in Round 1 code paths.

---

## Phase 6: Round 5 — AI-Assisted Coding (Exclusive AI Module)

### Objectives
Deliver the AI-Assisted Coding round with Super Admin AI configuration (encrypted keys, prompt templates, token/cost dashboard), real-time AI chat panel, full event logging, timeline replay, and outcome + collaboration scoring.

### Deliverables
1. **Backend Services & Modules**:
   - `services/crypto.service.ts`: AES-256-GCM encryption/decryption for Round 5 LLM API keys
   - `modules/configs/` (AI endpoints): CRUD for `AIConfig` (Round 5 only) + `AIUsageLog` cost aggregation
   - `services/ai-round5.service.ts` & `sockets/ai-round5.socket.ts`:
     - Streaming AI assistant responses scoped strictly to Round 5 attempts
     - Token counting & USD cost logging per prompt
     - `AISessionLog` timeline recorder (`PROMPT`, `AI_RESPONSE`, `CODE_ACCEPT`, `CODE_EDIT`, `RUN`)
     - Collaboration evaluator: computes outcome score (Docker test cases) + collaboration score (prompt clarity, iterative refinement, verification runs after AI output, trap detection, over-reliance copy-paste penalty) using Super Admin's Round 5 evaluation prompt template + telemetry metrics
2. **Super Admin Portal (`admin/`)**:
   - `/ai-settings`: Provider/model selector, masked encrypted API key input, editable Round 5 prompt & evaluation templates, token usage & cost Recharts dashboard
3. **Candidate Portal (`candidate/`)**:
   - `/student/exam/round5/[attemptId]`: Split Monaco Editor + `AIChatAssistantPanel` (tracks accept-vs-edit diffs & test runs)
   - `/student/results/[attemptId]`: Outcome + Collaboration scorecards + interactive **Timeline Replay** scrubber

### Verification Gate 6
- API key stored in MongoDB is AES-256-GCM encrypted ciphertext; API responses return only masked suffix (e.g., `sk-...4a9f`).
- Every prompt, AI response, code accept/edit, and test run appears in chronological order in the Timeline Replay.
- Attempting to invoke AI services outside Round 5 is blocked at service/route level.

---

## Phase 7: Round 2 — Live Group Discussion (LiveKit)

### Objectives
Build live 4–8 participant Group Discussion rooms using LiveKit with silent Faculty observation, live rubric scoring, optional anonymous peer feedback, optional recording, and non-AI speaking/attendance metrics.

### Deliverables
1. **Backend Modules (`modules/gd/` & `services/livekit.service.ts` & `sockets/gd.socket.ts`)**:
   - Session creation, GD topic assignment, manual or random 4–8 student group formation from a batch
   - LiveKit token minting (student publisher during `DISCUSSION`; hidden silent Faculty observer) + optional LiveKit Egress recording
   - Socket.IO GD state machine (`SCHEDULED` -> `PREP` -> `DISCUSSION` -> `PEER_FEEDBACK` -> `COMPLETED`)
   - Non-AI telemetry: `speakingTimeSec` deltas + join/leave timestamps (no AI bots, no transcription, no AI analysis)
   - Faculty live rubric scoring + optional anonymous peer feedback submission
2. **Super Admin Portal (`admin/`)**:
   - `/gd-management`: Topic bank, peer-feedback global/default toggles, recording toggle, GD Rubric integration
3. **Candidate Portal (`candidate/`)**:
   - `/faculty/gd` & `/faculty/gd/[sessionId]`: Session scheduler, random/manual group builder, silent observer LiveKit grid + live rubric scoring panel + speaking time distribution bar
   - `/student/exam/round2/[sessionId]`: LiveKit participant room, prep timer, discussion timer, active-speaker duration tracker, optional anonymous `PeerFeedbackModal`

### Verification Gate 7
- 4–8 simulated participants join a LiveKit room; Prep phase locks mics; Discussion phase enables audio and tracks per-student `speakingTimeSec` and join/leave logs.
- Faculty observer receives media streams without appearing as an active speaker and submits live rubric scores.
- Anonymous peer feedback hides evaluator identity from student scorecards and aggregates cleanly when toggled ON (and skips phase when OFF).

---

## Phase 8: Full Mock Flow, Proctoring Enforcement, Analytics, Leaderboards & PDF/Excel Reports

### Objectives
Tie all 6 rounds together into the configurable Full Mock Interview flow, enforce full proctoring rules, and deliver Student/Faculty/Admin analytics, leaderboards, score overrides, and PDF/Excel exports.

### Deliverables
1. **Full Mock Orchestration**:
   - `MockSession` state machine driving configurable round order + timed break lobby between rounds
   - Weighted final score & overall readiness rating engine (`FullMockConfig`)
2. **Proctoring & Integrity (`modules/proctoring/`, `useProctoring`)**:
   - Fullscreen enforcement, tab-switch (`visibilitychange`), window blur, clipboard/context-menu blocking
   - Interval webcam snapshot upload + client-side face-count check (`0` or `>1` face alerts)
   - Atomic violation counter with automatic server-forced submission at threshold
3. **Analytics, Leaderboards & Exports (`modules/analytics/`, `pdf.service.ts`, `excel.service.ts`)**:
   - Student Dashboard (`/student/dashboard`): Readiness score, round-wise progress, Recharts Skill Radar, Score Trend line chart, upcoming tests, downloadable **PDF Scorecard**
   - Leaderboards (`/student/leaderboard`): Batch, Department, and College scopes
   - Faculty Analytics & Submissions (`/faculty/analytics`, `/faculty/submissions`): Average scores, weak topics, non-attempters, top performers, batch comparison bar charts, manual score override (retaining `originalScore` + `overriddenScore`), **PDF/Excel report export**
   - Super Admin Analytics & Reports (`/analytics`, `/reports`): Platform usage, department comparisons, per-question difficulty accuracy, Round 5 AI cost analytics, PDF/Excel/CSV export center

### Verification Gate 8
- Full Mock Interview runs all 6 rounds in Super Admin's configured order with break timers and computes the exact weighted readiness score.
- Exceeding configured proctoring violations triggers server-side `AUTO_SUBMITTED` and notifies the client via Socket.IO.
- Student PDF scorecard, Faculty Excel batch report, and Admin question-accuracy analytics generate and download without error.

---

## Phase 9: Testing, Seed Data, Documentation & Deployment Guide

### Objectives
Harden reliability, add realistic seed data across all roles and rounds, complete automated test suites, and write operational & deployment documentation.

### Deliverables
1. **Automated Testing**:
   - Backend unit & integration tests (Vitest/Jest + Supertest + `mongodb-memory-server`) covering auth/RBAC, autosave/timers, compiler sandbox, Round 1 double-eval, Round 5 logging, and Full Mock scoring
   - Frontend component & E2E smoke tests (Playwright) covering Student exam flow, Faculty evaluation, and Super Admin configuration
2. **Comprehensive Seed Script (`backend/src/seeds/seed.ts`)**:
   - Sample Org, 2 Departments, 3 Batches, 1 Super Admin, 4 Faculty, 30 Students
   - Realistic question bank across all 6 rounds (including listening audio placeholder, coding/debugging test cases, deliberate-trap Round 5 task, GD topics, aptitude sections)
   - Sample completed attempts, double-evaluation tasks, and audit logs for immediate dashboard demoing
3. **Documentation & Deployment Guide (`README.md`, `DEPLOYMENT.md`)**:
   - Local setup instructions (Node.js, MongoDB, LiveKit, building `compiler/` Docker images)
   - Production deployment topology (PM2/Node cluster, MongoDB Atlas, S3 media, LiveKit Cloud/self-hosted, Docker compiler host sizing for 300+ concurrent users)
   - Environment variable reference & security checklist

### Verification Gate 9
- Fresh database + `pnpm seed` populates all entities idempotently.
- Full test suite (`pnpm test`) and production builds (`pnpm build` for `backend`, `candidate`, `admin`) pass with zero warnings/errors.
- Deployment guide verified end-to-end on a clean environment.
