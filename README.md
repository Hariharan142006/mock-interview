# PlacePrep — College Placement Mock Interview Platform

A complete 6-round Mock Interview Platform built as **two Next.js web applications** (`candidate/` and `admin/`) sharing **one Node.js backend** (`backend/`) and **one MongoDB database**.

- **Architecture**: [ARCHITECTURE.md](file:///c:/antigravity/mock%20interview/ARCHITECTURE.md)
- **Folder Structure**: [FOLDER_STRUCTURE.md](file:///c:/antigravity/mock%20interview/FOLDER_STRUCTURE.md)
- **Implementation Plan**: [IMPLEMENTATION_PLAN.md](file:///c:/antigravity/mock%20interview/IMPLEMENTATION_PLAN.md)
- **Deployment Guide**: [DEPLOYMENT.md](file:///c:/antigravity/mock%20interview/DEPLOYMENT.md)

---

## Applications & Ports

| App | Role Scope | URL |
| :--- | :--- | :--- |
| **Candidate Portal** (`candidate/`) | `STUDENT`, `FACULTY` | `http://localhost:3000` |
| **Super Admin Portal** (`admin/`) | `SUPER_ADMIN` | `http://localhost:3001` |
| **Shared Backend API** (`backend/`) | REST + Socket.IO | `http://localhost:4000` |

## The 6 Interview Rounds

1. **Round 1 — Communication (LSRW)**: Listening (server-enforced play limit, auto-graded), Reading (auto-graded), Speaking (browser audio recording queued for Faculty review), Writing (word-counter editor queued for Faculty review). Supports double-evaluation and Super Admin rubrics. **No Whisper / no AI scoring.**
2. **Round 2 — Group Discussion**: Live 4–8 student LiveKit rooms with Prep & Discussion timers, silent Faculty observers, live rubric scoring, optional anonymous peer feedback, optional recording, and non-AI speaking-time & join/leave logs.
3. **Round 3 — Technical Module**: Part A topic-wise MCQs (negative marking / adaptive option) + Part B Monaco Coding (Java, Python, C# / .NET) executed inside isolated Docker compiler sandboxes (**no Judge0**) with SimHash plagiarism detection.
4. **Round 4 — Debugging**: Buggy code in Monaco with sequential hint unlocking (hint penalty), test-case scoring, and side-by-side Monaco Diff on results.
5. **Round 5 — AI-Assisted Coding**: Split Monaco Editor + AI chat panel (AI configuration & usage strictly scoped to Round 5). Logs prompts, AI replies, code accepts/edits, and test runs for Outcome + Collaboration scoring and Timeline Replay.
6. **Round 6 — Aptitude**: Quant, Logical, Verbal, and DI sections with Question Palette, Mark for Review, negative marking, accuracy, time per question, and batch percentile.

---

## Local Setup

### Prerequisites
- **Node.js** `>= 20`
- **MongoDB** (`>= 7.0` local replica set `rs0` OR **MongoDB Atlas `mongodb+srv://...`** cluster — required by Prisma's MongoDB transactions)
- **Docker** *(optional; used strictly for running isolated code-execution sandboxes in `compiler/`)*
- **Self-Hosted Open-Source LiveKit Server** *(Apache-2.0 license, `$0` free — run natively via `npm run dev:livekit` or via `livekit/docker-compose.yml`; GD rooms also fall back gracefully to built-in WebRTC + Socket.IO signaling if LiveKit isn't started)*

### 1. Enable Single-Node MongoDB Replica Set (`rs0`) for Prisma
Prisma (`provider = "mongodb"`) requires MongoDB to run as a replica set before executing `seed` or API writes (`P2031` otherwise):

On **Windows** (Administrator PowerShell):
1. Locate your `mongod.cfg` (typically `C:\Program Files\MongoDB\Server\<ver>\bin\mongod.cfg`) and add:
   ```yaml
   replication:
     replSetName: "rs0"
   ```
2. Restart the MongoDB service and initialize the 1-node replica set:
   ```powershell
   Restart-Service MongoDB
   mongosh --eval 'rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] })'
   ```
Or launch a standalone terminal-scoped `mongod --replSet rs0 --port 27017 --dbpath <path>` and run the same `mongosh` `rs.initiate(...)` command once.

### 2. Install Dependencies, Configure Env & Push Prisma Schema
```bash
npm install
cp backend/.env.example backend/.env
npm run db:push --workspace=backend
```

### 3. Build Compiler Sandbox Images (Optional — Java, Python, C# / .NET)
On Windows PowerShell:
```powershell
.\compiler\build-images.ps1
```
On macOS / Linux:
```bash
bash ./compiler/build-images.sh
```

### 4. Seed Demo Data (Idempotent)
```bash
npm run seed
```
Seeded credentials:
- **Super Admin** (`http://localhost:3001/login`): `admin` / `admin123`
- **Faculty** (`http://localhost:3000/login`): `faculty1@ait.edu` / `Faculty@1234`
- **Student** (`http://localhost:3000/login`): `student1@ait.edu` / `Student@1234`

### 5. Start Open-Source LiveKit & Development Servers
In separate terminals:
```bash
npm run dev:livekit   # Optional for local dev; starts Apache-2.0 LiveKit SFU on ws://localhost:7880
npm run dev:backend
npm run dev:candidate
npm run dev:admin
```

### 6. Run Verification Commands
```bash
npm run typecheck
npm test
npm run build
```
