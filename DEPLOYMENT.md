# Production Deployment Guide — PlacePrep

Designed for **1,000+ registered users** and **300+ concurrent test takers**.

---

## 1. Production Topology

```text
Internet / Campus Network
  ├── candidate.yourdomain.com ──▶ Next.js Candidate Portal (port 3000)
  ├── admin.yourdomain.com     ──▶ Next.js Super Admin Portal (port 3001)
  └── api.yourdomain.com       ──▶ Node.js Backend Cluster (port 4000, sticky WebSockets)
                                     ├── MongoDB Atlas / 3-Node Replica Set
                                     ├── Object Storage (S3 / MinIO) or Persistent Volume (/uploads)
                                     ├── LiveKit SFU Server (wss://livekit.yourdomain.com)
                                     └── Isolated Docker Compiler Host (mock-runner-*:latest)
```

> **Note on Docker**: Docker is required **only** on the backend/compiler host to run the 3 isolated code-execution sandbox images (`mock-runner-java`, `mock-runner-python`, `mock-runner-csharp`), or set `COMPILER_MODE=auto` for hybrid local runner fallback. Do not run Judge0.

---

## 2. Environment Variables

### Backend (`backend/.env`)
| Variable | Purpose | Production Notes |
| :--- | :--- | :--- |
| `PORT` | Backend HTTP + Socket.IO port | `4000` behind TLS reverse proxy |
| `NODE_ENV` | Runtime mode | `production` |
| `DATABASE_URL` | Prisma MongoDB connection string | Replica set URI (e.g. Atlas or `rs0` with `?replicaSet=rs0`) |
| `MONGODB_URI` | Fallback MongoDB URI | Used when `DATABASE_URL` is omitted |
| `COMPILER_MODE` | Code execution mode | `auto` (default), `docker`, or `local` |
| `JWT_ACCESS_SECRET` | Signs 15m access JWTs | Min 32-byte random CSPRNG secret |
| `JWT_REFRESH_SECRET` | Refresh token secret | Distinct 32-byte random secret |
| `AI_ENCRYPTION_SECRET` | AES-256-GCM key for Round 5 LLM API keys | Required in production; rotate via KMS |
| `CANDIDATE_ORIGIN` | CORS allowlist | `https://candidate.yourdomain.com` |
| `ADMIN_ORIGIN` | CORS allowlist | `https://admin.yourdomain.com` |
| `LIVEKIT_URL` | LiveKit WebSocket URL | `wss://livekit.yourdomain.com` |
| `LIVEKIT_API_KEY` | LiveKit API key | From LiveKit server config |
| `LIVEKIT_API_SECRET` | LiveKit API secret | Min 32-char secret |
| `MAX_CONCURRENT_CONTAINERS` | Docker compiler queue cap | Tune to `floor(CPU_CORES * 2)` (e.g. `16`) |

### Frontends (`candidate/.env.local` & `admin/.env.local`)
- `NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1`
- `NEXT_PUBLIC_SOCKET_URL=https://api.yourdomain.com`

---

## 3. Scaling for 300+ Concurrent Test Takers

1. **Reverse Proxy & Sticky Sessions**:
   - Configure Nginx / Caddy / ALB in front of `backend` with WebSocket upgrade headers (`Upgrade`, `Connection`) and **sticky sessions** (IP hash or cookie) if scaling `backend` across multiple Node processes via PM2 (`instances > 1`).
2. **Code Execution Isolation & Concurrency**:
   - Pre-build all 5 `mock-runner-*` images on the compiler host via `./compiler/build-images.sh`.
   - `CompilerQueue` bounds concurrent `docker run` processes via `MAX_CONCURRENT_CONTAINERS` (default `16`). For 300 concurrent coding test takers (~1 submission every 15–20s = ~15–20 runs/sec peak), provision at least **8 vCPU / 16 GB RAM** on the backend/compiler host.
   - Each container runs with `--network=none --read-only --memory=256m --cpus=0.5 --pids-limit=64 --cap-drop=ALL --security-opt=no-new-privileges`.
3. **Prisma MongoDB Indexes & Replica Set Requirement**:
   - Prisma schema ([backend/prisma/schema.prisma](file:///c:/antigravity/mock%20interview/backend/prisma/schema.prisma)) defines compound indexes on `RoundAttempt`, `Question`, `EvaluationTask`, `GDSession`, `User`, and unique keys across collections.
   - MongoDB **must** run as a replica set (`rs0` single-node locally or multi-node / Atlas in production) for Prisma transactions/writes (`P2031` otherwise). Push indexes via `npm run db:push --workspace=backend`.
4. **Media Storage**:
   - Persist `backend/uploads/` on a dedicated SSD volume (or swap `storage.service.ts` to an S3-compatible bucket) for Round 1 Listening clips, Student Speaking recordings, and Proctoring snapshots.

---

## 4. Build & Startup Commands (Production)

```bash
# 1. Install dependencies & build shared packages + backend + both Next.js portals
npm ci
npm run build

# 2. Push Prisma schema & indexes to MongoDB replica set
npm run db:push --workspace=backend

# 3. Build compiler sandbox images (optional if COMPILER_MODE=auto uses local compilers)
bash ./compiler/build-images.sh

# 4. Seed initial Super Admin & default configs (optional / first-time)
npm run seed

# 5. Start services (e.g. via PM2 or systemd)
npm run start --workspace=backend
npm run start --workspace=candidate
npm run start --workspace=admin
```

---

## 5. Pre-Launch Security Checklist

- [ ] Replace all development JWT and `AI_ENCRYPTION_SECRET` values with 256-bit random secrets.
- [ ] Enforce HTTPS everywhere (`CANDIDATE_ORIGIN`, `ADMIN_ORIGIN`, `wss://` for Socket.IO & LiveKit).
- [ ] Confirm `admin` portal is restricted behind campus VPN / IP allowlist if desired, in addition to `SUPER_ADMIN` JWT + portal RBAC.
- [ ] Verify `docker info` on the backend host and test all 5 `mock-runner-*` images have zero outbound network (`--network=none`).
- [ ] Change seeded default passwords (`admin123`, `Faculty@1234`, `Student@1234`) immediately after initial login.
