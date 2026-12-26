# Monorepo & Atomic Folder Structure — Mock Interview Platform

This repository uses a **pnpm workspace monorepo** separating the two Next.js frontends (`candidate/`, `admin/`), the shared Node.js backend (`backend/`), shared workspace packages (`packages/`), and Docker compiler sandboxes (`compiler/`).

> **Docker Policy**: Docker is used **exclusively** in `compiler/` for isolated multi-language code execution containers (C, C++, Java, Python, JavaScript) — **no Judge0**, and no Docker required for MongoDB, Node.js, or Next.js.

---

## 1. Root Monorepo Layout

```text
mock-interview-platform/
├── package.json                  # Root workspace scripts (dev, build, lint, test, compiler:build)
├── pnpm-workspace.yaml           # Workspaces: candidate, admin, backend, packages/*
├── tsconfig.base.json            # Shared strict TypeScript compiler options
├── .env.example                  # Root reference env template
├── ARCHITECTURE.md               # System design, data model, and round specifications
├── FOLDER_STRUCTURE.md           # This file
├── IMPLEMENTATION_PLAN.md        # 9-phase delivery roadmap with verification gates
│
├── compiler/                     # Dockerfiles & sandbox scripts ONLY for code execution
│   ├── build-images.ps1          # Windows PowerShell script to build all 5 runner images
│   ├── build-images.sh           # POSIX shell script to build all 5 runner images
│   ├── c/
│   │   ├── Dockerfile            # Alpine + gcc + non-root sandbox user
│   │   └── run.sh                # Compile & batch-execute test cases
│   ├── cpp/
│   │   ├── Dockerfile            # Alpine + g++ + non-root sandbox user
│   │   └── run.sh
│   ├── java/
│   │   ├── Dockerfile            # eclipse-temurin:21-jdk-alpine + non-root user
│   │   └── run.sh
│   ├── python/
│   │   ├── Dockerfile            # python:3.12-alpine + non-root user
│   │   └── run.sh
│   └── js/
│       ├── Dockerfile            # node:20-alpine + non-root user
│       └── run.sh
│
├── packages/                     # Shared internal packages
│   ├── types/                    # @mock/types — Roles, DTOs, Round enums, API contracts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── auth.types.ts
│   │       ├── user.types.ts
│   │       ├── question.types.ts
│   │       ├── round.types.ts
│   │       ├── evaluation.types.ts
│   │       ├── gd.types.ts
│   │       ├── ai-round5.types.ts
│   │       └── proctoring.types.ts
│   │
│   ├── utils/                    # @mock/utils — Shared validators, scoring helpers, time formatters
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── scoring.ts
│   │       ├── plagiarism.ts     # Token normalization & SimHash helpers
│   │       └── time.ts
│   │
│   └── ui/                       # @mock/ui — Shared Tailwind design system & Atomic primitives
│       ├── package.json
│       ├── tailwind.preset.ts    # Shared theme tokens (light/dark mode, colors, typography)
│       └── src/
│           ├── index.ts
│           ├── atoms/            # Button, Badge, Input, Select, Spinner, Avatar, TimerChip, StatusDot
│           ├── molecules/        # FormField, StatCard, SearchBar, ConfirmModal, Toast, EmptyState
│           └── organisms/        # DataTable, ThemeToggle, ProctoringBanner, ErrorBoundary
│
├── backend/                      # Shared Node.js + Express + Socket.IO API & MongoDB layer
├── candidate/                    # Next.js Candidate Portal (Student & Faculty)
└── admin/                        # Next.js Super Admin Portal (Super Admin)
```

---

## 2. Backend Folder Structure (`backend/`)

The backend follows a **modular domain-driven layout** (`modules/<domain>/`) backed by cross-cutting `middleware/`, shared infrastructure `services/`, real-time `sockets/`, and background `jobs/`.

```text
backend/
├── package.json
├── tsconfig.json
├── .env.example
└── src/
    ├── server.ts                 # HTTP + Socket.IO bootstrap, graceful shutdown
    ├── app.ts                    # Express app setup, CORS, Helmet, Morgan, route mounting
    │
    ├── config/                   # Environment & infrastructure configuration
    │   ├── env.ts                # Zod-validated environment variables
    │   ├── db.ts                 # MongoDB Mongoose connection & retry logic
    │   ├── cors.ts               # Portal origin allowlist (candidate + admin)
    │   └── logger.ts             # Structured Pino/Winston logger
    │
    ├── middleware/               # Express & Socket middleware
    │   ├── auth.middleware.ts    # JWT verification & active-user check
    │   ├── rbac.middleware.ts    # authorizeRoles(), authorizePortal(), authorizeBatchScope()
    │   ├── validate.middleware.ts# Zod request body/query/params validator
    │   ├── rateLimit.middleware.ts # Route & code-execution rate limiters
    │   ├── upload.middleware.ts  # Multer validation (CSV, audio, snapshots)
    │   ├── audit.middleware.ts   # Automatic audit log capture on mutating admin/faculty routes
    │   └── error.middleware.ts   # Centralized AppError & Mongoose error handler
    │
    ├── services/                 # Shared infrastructure services
    │   ├── compiler.service.ts   # Custom Docker sandbox executor + bounded concurrency queue
    │   ├── storage.service.ts    # Media asset storage (local disk / S3-compatible) + signed URLs
    │   ├── crypto.service.ts     # AES-256-GCM encryption for Round 5 AI API keys & SHA-256 hashing
    │   ├── ai-round5.service.ts  # Round 5 ONLY LLM streaming client, token meter & collab scorer
    │   ├── livekit.service.ts    # LiveKit room token minting, egress recording & webhook verify
    │   ├── pdf.service.ts        # Student scorecard & faculty/admin PDF report generator
    │   └── excel.service.ts      # XLSX / CSV export & bulk CSV parser
    │
    ├── sockets/                  # Real-time Socket.IO namespaces & handlers
    │   ├── index.ts              # Socket auth middleware & namespace registration
    │   ├── proctoring.socket.ts  # Violation pushes & server-triggered auto-submit
    │   ├── gd.socket.ts          # Round 2 phase timers (Prep -> Discuss -> Peer) & speaking-time sync
    │   └── ai-round5.socket.ts   # Streaming AI assistant responses & session timeline events
    │
    ├── jobs/                     # Background timers & sweeps (no Redis needed)
    │   ├── attempt-expiry.job.ts # Auto-submits expired IN_PROGRESS attempts every 30s
    │   └── gd-scheduler.job.ts   # Activates/closes scheduled GD room windows
    │
    ├── utils/                    # Backend helpers
    │   ├── AppError.ts
    │   ├── asyncHandler.ts
    │   └── pagination.ts
    │
    ├── seeds/                    # Idempotent database seeding scripts (Phase 9)
    │   └── seed.ts
    │
    └── modules/                  # Feature modules (each owns routes, controller, service, model, validation)
        ├── auth/
        │   ├── auth.routes.ts
        │   ├── auth.controller.ts
        │   ├── auth.service.ts
        │   ├── auth.model.ts     # RefreshToken schema
        │   └── auth.validation.ts
        │
        ├── users/
        │   ├── users.routes.ts
        │   ├── users.controller.ts
        │   ├── users.service.ts
        │   ├── users.model.ts    # User schema (STUDENT, FACULTY, SUPER_ADMIN)
        │   └── users.validation.ts
        │
        ├── orgs/
        │   ├── orgs.routes.ts
        │   ├── orgs.controller.ts
        │   ├── orgs.service.ts
        │   ├── orgs.model.ts     # Organization, Department, Batch schemas
        │   └── orgs.validation.ts
        │
        ├── questions/
        │   ├── questions.routes.ts
        │   ├── questions.controller.ts
        │   ├── questions.service.ts
        │   ├── questions.model.ts # Versioned Question schema (all 6 rounds)
        │   └── questions.validation.ts
        │
        ├── configs/
        │   ├── configs.routes.ts
        │   ├── configs.controller.ts
        │   ├── configs.service.ts
        │   ├── configs.model.ts  # RoundConfig, FullMockConfig, Rubric, AIConfig (R5), ProctoringPolicy
        │   └── configs.validation.ts
        │
        ├── assignments/
        │   ├── assignments.routes.ts
        │   ├── assignments.controller.ts
        │   ├── assignments.service.ts
        │   ├── assignments.model.ts # TestAssignment schema
        │   └── assignments.validation.ts
        │
        ├── attempts/
        │   ├── attempts.routes.ts
        │   ├── attempts.controller.ts
        │   ├── attempts.service.ts # Start, autosave, resume, submit, full-mock progression
        │   ├── attempts.model.ts   # MockSession & RoundAttempt schemas
        │   └── attempts.validation.ts
        │
        ├── evaluations/          # Round 1 S/W manual queue, double-eval, faculty overrides
        │   ├── evaluations.routes.ts
        │   ├── evaluations.controller.ts
        │   ├── evaluations.service.ts
        │   ├── evaluations.model.ts # EvaluationTask schema
        │   └── evaluations.validation.ts
        │
        ├── gd/                   # Round 2 LiveKit GD sessions, peer feedback, non-AI metrics
        │   ├── gd.routes.ts
        │   ├── gd.controller.ts
        │   ├── gd.service.ts
        │   ├── gd.model.ts       # GDSession schema
        │   └── gd.validation.ts
        │
        ├── ai-coding/            # Round 5 AI chat, session log, replay & collaboration scoring
        │   ├── ai-coding.routes.ts
        │   ├── ai-coding.controller.ts
        │   ├── ai-coding.service.ts
        │   ├── ai-coding.model.ts # AISessionLog & AIUsageLog schemas
        │   └── ai-coding.validation.ts
        │
        ├── proctoring/           # Violation logging, webcam snapshots, threshold enforcement
        │   ├── proctoring.routes.ts
        │   ├── proctoring.controller.ts
        │   ├── proctoring.service.ts
        │   ├── proctoring.model.ts
        │   └── proctoring.validation.ts
        │
        ├── analytics/            # Student dashboard, leaderboards, faculty batch analytics, admin metrics
        │   ├── analytics.routes.ts
        │   ├── analytics.controller.ts
        │   └── analytics.service.ts
        │
        ├── media/                # Audio upload/streaming & snapshot retrieval
        │   ├── media.routes.ts
        │   ├── media.controller.ts
        │   └── media.model.ts
        │
        └── audit/                # Super Admin audit log query API
            ├── audit.routes.ts
            ├── audit.controller.ts
            ├── audit.service.ts
            └── audit.model.ts
```

---

## 3. Candidate Portal Structure (`candidate/`) — Atomic Design

```text
candidate/
├── package.json
├── next.config.ts
├── tailwind.config.ts            # Extends @mock/ui/tailwind.preset
└── src/
    ├── middleware.ts             # Next.js Edge/Server RBAC route guard (STUDENT vs FACULTY paths)
    ├── app/                      # Next.js App Router
    │   ├── layout.tsx            # ThemeProvider, AuthProvider, ToastContainer
    │   ├── (auth)/
    │   │   ├── login/page.tsx
    │   │   └── register/page.tsx
    │   │
    │   ├── (student)/student/
    │   │   ├── dashboard/page.tsx       # Readiness score, skill radar, upcoming tests
    │   │   ├── profile/page.tsx         # Edit profile & skills
    │   │   ├── history/page.tsx         # Attempt history & score trend line chart
    │   │   ├── leaderboard/page.tsx     # Batch / Department / College leaderboard
    │   │   ├── results/[attemptId]/page.tsx # Round result, Monaco diff (R4), replay (R5), PDF export
    │   │   ├── mock/[sessionId]/page.tsx    # Full Mock Interview runner & break lobby
    │   │   └── exam/
    │   │       ├── precheck/[assignmentId]/page.tsx # Mic, cam, network, fullscreen check
    │   │       ├── round1/[attemptId]/page.tsx      # LSRW workspace
    │   │       ├── round2/[sessionId]/page.tsx      # LiveKit GD room
    │   │       ├── round3/[attemptId]/page.tsx      # Tech MCQ + Monaco Coding
    │   │       ├── round4/[attemptId]/page.tsx      # Debugging + Hints
    │   │       ├── round5/[attemptId]/page.tsx      # AI-Assisted Coding + Chat
    │   │       └── round6/[attemptId]/page.tsx      # Aptitude + Palette
    │   │
    │   └── (faculty)/faculty/
    │       ├── dashboard/page.tsx       # Batch overview, pending evaluations, quick stats
    │       ├── batches/page.tsx         # Batch CRUD & CSV student import
    │       ├── assignments/page.tsx     # Assign rounds / full mocks with windows & limits
    │       ├── evaluations/page.tsx     # Round 1 S/W review queue (audio player + rubric)
    │       ├── gd/
    │       │   ├── page.tsx             # Create GD sessions, topic & group allocation
    │       │   └── [sessionId]/page.tsx # Live GD silent observer + live rubric scoring
    │       ├── submissions/page.tsx     # Review attempts, add comments, override scores
    │       └── analytics/page.tsx       # Batch charts, weak topics, PDF/Excel reports
    │
    ├── components/               # Atomic Design Hierarchy
    │   ├── atoms/                # Portal-specific small UI elements (AudioPlayCounter, WordCountPill, HintBadge)
    │   ├── molecules/            # QuestionPaletteCell, RubricSliderRow, ViolationBadge, AudioRecorderBar
    │   ├── organisms/
    │   │   ├── exam/             # ExamShell, ServerTimerBar, QuestionPalette, ProctoringMonitor
    │   │   ├── coding/           # MonacoCodeWorkspace, TestCasePanel, MonacoDiffViewer, AIChatAssistantPanel
    │   │   ├── communication/    # ListeningPlayer, ReadingPassagePane, SpeakingRecorder, WritingEditor
    │   │   ├── gd/               # LiveKitRoomGrid, SpeakingTimeMeter, PeerFeedbackModal, LiveFacultyScorer
    │   │   └── charts/           # SkillRadarChart, ScoreTrendChart, BatchComparisonBarChart
    │   └── templates/            # PortalShellLayout, FullscreenExamLayout, SplitWorkspaceLayout
    │
    ├── hooks/                    # Custom React hooks
    │   ├── useAuth.ts
    │   ├── useServerTimer.ts     # Drift-corrected server countdown
    │   ├── useAutosave.ts        # Debounced 5s + beacon autosave
    │   ├── useProctoring.ts      # Fullscreen, visibility, clipboard, webcam face-count
    │   ├── useAudioRecorder.ts   # MediaRecorder wrapper for Round 1 Speaking
    │   ├── useSocket.ts          # Typed Socket.IO client hook
    │   └── useAISession.ts       # Round 5 chat streaming & edit tracking
    │
    ├── services/                 # Typed API client layer (Axios/Fetch + automatic JWT refresh)
    │   ├── apiClient.ts
    │   ├── auth.service.ts
    │   ├── attempt.service.ts
    │   ├── evaluation.service.ts
    │   ├── gd.service.ts
    │   ├── analytics.service.ts
    │   └── proctoring.service.ts
    │
    └── stores/                   # Lightweight client state (Zustand/Context)
        ├── auth.store.ts
        └── exam.store.ts
```

---

## 4. Super Admin Portal Structure (`admin/`) — Atomic Design

```text
admin/
├── package.json
├── next.config.ts
├── tailwind.config.ts            # Extends @mock/ui/tailwind.preset
└── src/
    ├── middleware.ts             # Strictly enforces SUPER_ADMIN role
    ├── app/
    │   ├── layout.tsx
    │   ├── login/page.tsx
    │   └── (dashboard)/
    │       ├── page.tsx                 # Platform KPIs, usage, dept comparison, AI cost summary
    │       ├── organizations/page.tsx   # Colleges, departments, batches
    │       ├── users/page.tsx           # Users CRUD, CSV bulk import, role & active toggles
    │       ├── questions/page.tsx       # Question Bank Manager (all 6 rounds, versioning, CSV/JSON import)
    │       ├── rounds/page.tsx          # Round 1–6 config & Full Mock weightage matrix
    │       ├── rubrics/page.tsx         # Rubric Manager (Round 1 S/W & Round 2 GD)
    │       ├── evaluators/page.tsx      # Faculty evaluator assignment & double-eval rules
    │       ├── gd-management/page.tsx   # GD topic bank, group allocation, peer/recording toggles
    │       ├── ai-settings/page.tsx     # Round 5 ONLY: Provider, model, encrypted keys, prompts, cost dashboard
    │       ├── proctoring/page.tsx      # Per-round proctoring thresholds & snapshot intervals
    │       ├── analytics/page.tsx       # Question difficulty accuracy, dept benchmarks, AI cost trends
    │       ├── reports/page.tsx         # Export center (PDF / Excel / CSV)
    │       └── audit-logs/page.tsx      # Immutable audit trail viewer with diff inspection
    │
    ├── components/               # Atomic Design Hierarchy
    │   ├── atoms/                # EncryptionStatusChip, VersionTag, WeightBadge
    │   ├── molecules/            # RubricCriterionRow, TestCaseEditorRow, QuestionVersionSelector
    │   ├── organisms/
    │   │   ├── QuestionBankEditor.tsx   # Polymorphic form for all 9 question subtypes
    │   │   ├── BulkImportWizard.tsx     # CSV/JSON preview, schema validate & import
    │   │   ├── RoundConfigMatrix.tsx    # Duration, negative marking, attempt limits
    │   │   ├── FullMockWeightBuilder.tsx# Live 100% weightage & round-order builder
    │   │   ├── RubricBuilder.tsx
    │   │   ├── Round5AISettingsForm.tsx
    │   │   └── AuditDiffDrawer.tsx
    │   └── templates/            # AdminSidebarLayout
    │
    ├── hooks/                    # useAdminAuth, useBulkImport, useAuditFilters, useDebouncedSearch
    └── services/                 # Typed Admin API services (orgs, users, questions, configs, ai, audit, reports)
```
