import http from 'http';
import net from 'net';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { io as ioClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  DifficultyLevel,
  GDSessionStatus,
  PortalType,
  QuestionSubType,
  RoundType,
  UserRole,
} from '@mock/types';
import { createApp } from '../src/app';
import { env, withDatabaseName } from '../src/config/env';
import { prisma } from '../src/config/prisma';
import { livekitService } from '../src/services/livekit.service';
import { initSocketServer } from '../src/sockets';
import { clearTestDb, startTestDb, TestDbContext } from './test-db';

describe('Phase 7: Live Group Discussion (LiveKit, Silent Observer, Non-AI Metrics & Peer Feedback)', () => {
  let dbCtx: TestDbContext;
  const app = createApp();
  let adminToken = '';
  let facultyToken = '';
  let facultyId = '';
  let studentTokens: string[] = [];
  let studentIds: string[] = [];
  let batchId = '';
  let topicId = '';

  beforeAll(async () => {
    dbCtx = await startTestDb();
  });

  afterAll(async () => {
    await dbCtx.stop();
  });

  beforeEach(async () => {
    await clearTestDb();

    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    const org = await prisma.organization.create({
      data: { name: 'GD College', code: 'GDC' },
    });
    const dept = await prisma.department.create({
      data: { orgId: org.id, name: 'IT', code: 'IT' },
    });
    await prisma.user.create({
      data: {
        name: 'GD Admin',
        email: 'gdadmin@gdc.edu',
        passwordHash,
        role: UserRole.SUPER_ADMIN,
        orgId: org.id,
      },
    });
    const faculty = await prisma.user.create({
      data: {
        name: 'GD Faculty',
        email: 'gdfac@gdc.edu',
        passwordHash,
        role: UserRole.FACULTY,
        orgId: org.id,
        departmentId: dept.id,
      },
    });
    facultyId = faculty.id;

    const batch = await prisma.batch.create({
      data: {
        orgId: org.id,
        departmentId: dept.id,
        name: 'IT-2026',
        academicYear: '2026',
        facultyIds: [faculty.id],
        evaluatorIds: [faculty.id],
      },
    });
    batchId = batch.id;

    const students = await Promise.all(
      Array.from({ length: 8 }).map((_, idx) =>
        prisma.user.create({
          data: {
            name: `Student ${idx + 1}`,
            email: `s${idx + 1}@gdc.edu`,
            passwordHash,
            role: UserRole.STUDENT,
            orgId: org.id,
            departmentId: dept.id,
            batchId: batch.id,
          },
        })
      )
    );
    studentIds = students.map((s) => s.id);

    const aLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'gdadmin@gdc.edu',
      password: 'TestPass123!',
      portal: PortalType.ADMIN,
    });
    adminToken = aLogin.body.data.tokens.accessToken;

    const fLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'gdfac@gdc.edu',
      password: 'TestPass123!',
      portal: PortalType.CANDIDATE,
    });
    facultyToken = fLogin.body.data.tokens.accessToken;

    studentTokens = [];
    for (let i = 0; i < 8; i++) {
      const sLog = await request(app).post('/api/v1/auth/login').send({
        email: `s${i + 1}@gdc.edu`,
        password: 'TestPass123!',
        portal: PortalType.CANDIDATE,
      });
      studentTokens.push(sLog.body.data.tokens.accessToken);
    }

    const topic = await prisma.question.create({
      data: {
        questionGroupId: 'gd-topic-1',
        version: 1,
        isLatest: true,
        roundType: RoundType.GROUP_DISCUSSION,
        subType: QuestionSubType.GD_TOPIC,
        title: 'Remote Work vs Hybrid Offices',
        prompt: 'Discuss productivity, collaboration, and career growth.',
        difficulty: DifficultyLevel.MEDIUM,
        gdCategory: 'Workplace',
      },
    });
    topicId = topic.id;
  });

  it('allocates batch into 4-8 student GD rooms, issues observer/participant tokens, tracks non-AI metrics & anonymous peer feedback', async () => {
    const allocRes = await request(app)
      .post('/api/v1/gd/sessions/batch-allocate')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        titlePrefix: 'Placement GD',
        batchId,
        topicId,
        groupSize: 4,
        peerFeedbackEnabled: true,
        recordingEnabled: false,
      });
    expect(allocRes.status).toBe(201);
    expect(allocRes.body.data).toHaveLength(2);

    const session = allocRes.body.data[0];
    expect(session.participantIds).toHaveLength(4);

    // Find a student in session 1 and one not in session 1
    const firstMemberId = session.participantIds[0] as string;
    const secondMemberId = session.participantIds[1] as string;
    const firstIdx = studentIds.indexOf(firstMemberId);
    const secondIdx = studentIds.indexOf(secondMemberId);

    // Mint LiveKit tokens for student & silent faculty observer
    const studentLkRes = await request(app)
      .post(`/api/v1/gd/sessions/${session.id}/token`)
      .set('Authorization', `Bearer ${studentTokens[firstIdx]}`);
    expect(studentLkRes.status).toBe(200);
    expect(studentLkRes.body.data.isObserver).toBe(false);
    const decodedStudent = jwt.decode(studentLkRes.body.data.token) as {
      video?: { canPublish?: boolean; hidden?: boolean };
    };
    expect(decodedStudent.video?.canPublish).toBe(true);
    expect(decodedStudent.video?.hidden).toBeFalsy();

    const facultyLkRes = await request(app)
      .post(`/api/v1/gd/sessions/${session.id}/token`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(facultyLkRes.status).toBe(200);
    expect(facultyLkRes.body.data.isObserver).toBe(true);
    const decodedFaculty = jwt.decode(facultyLkRes.body.data.token) as {
      video?: { canPublish?: boolean; hidden?: boolean };
    };
    expect(decodedFaculty.video?.canPublish).toBe(false);
    expect(decodedFaculty.video?.hidden).toBe(true);

    // Advance phases: PREP -> DISCUSSION
    const prepRes = await request(app)
      .patch(`/api/v1/gd/sessions/${session.id}/phase`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ status: GDSessionStatus.PREP });
    expect(prepRes.status).toBe(200);
    expect(prepRes.body.data.status).toBe(GDSessionStatus.PREP);

    const discRes = await request(app)
      .patch(`/api/v1/gd/sessions/${session.id}/phase`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ status: GDSessionStatus.DISCUSSION });
    expect(discRes.status).toBe(200);
    expect(discRes.body.data.phaseEndsAt).toBeDefined();

    // Non-AI audio-activity speaking-time pulse + leave log
    const pulseRes = await request(app)
      .post(`/api/v1/gd/sessions/${session.id}/telemetry`)
      .set('Authorization', `Bearer ${studentTokens[firstIdx]}`)
      .send({ action: 'SPEAKING_PULSE', secondsDelta: 15 });
    expect(pulseRes.status).toBe(200);
    expect(pulseRes.body.data.speakingTimeSec).toBe(15);
    expect(pulseRes.body.data.joinLeaveLogs).toHaveLength(1);

    // Faculty live rubric scoring for participant 1
    const evalRes = await request(app)
      .post(`/api/v1/gd/sessions/${session.id}/evaluate`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        studentId: firstMemberId,
        scoresByCriterion: {
          content: 4,
          communication: 5,
          initiative: 4,
          leadership: 4,
          listening: 5,
          teamwork: 5,
        },
        comment: 'Strong facilitation and active listening',
      });
    expect(evalRes.status).toBe(200);
    expect(evalRes.body.data.facultyEvaluations[0].totalScore).toBe(27);

    // Unified RoundAttempt persisted for Round 2
    const attemptCount = await prisma.roundAttempt.count({
      where: {
        studentId: firstMemberId,
        roundType: RoundType.GROUP_DISCUSSION,
      },
    });
    expect(attemptCount).toBe(1);

    // Move to PEER_FEEDBACK and submit anonymous peer rating
    await request(app)
      .patch(`/api/v1/gd/sessions/${session.id}/phase`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ status: GDSessionStatus.PEER_FEEDBACK });

    const peerRes = await request(app)
      .post(`/api/v1/gd/sessions/${session.id}/peer-feedback`)
      .set('Authorization', `Bearer ${studentTokens[secondIdx]}`)
      .send({ toStudentId: firstMemberId, clarity: 5, teamwork: 4, listening: 5 });
    expect(peerRes.status).toBe(200);

    // Fetch session & verify anonymity (fromStudentId is never exposed)
    const fetchRes = await request(app)
      .get(`/api/v1/gd/sessions/${session.id}`)
      .set('Authorization', `Bearer ${studentTokens[firstIdx]}`);
    expect(fetchRes.status).toBe(200);
    expect(fetchRes.body.data.peerEvaluations).toBeUndefined();
    expect(fetchRes.body.data.peerAverages[firstMemberId].count).toBe(1);
    expect(fetchRes.body.data.peerAverages[firstMemberId].avgScore).toBe(4.67);
  });

  it('rejects peer feedback when peerFeedbackEnabled is false', async () => {
    const createRes = await request(app)
      .post('/api/v1/gd/sessions')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        title: 'No Peer Feedback GD',
        batchId,
        topicId,
        participantIds: studentIds.slice(0, 4),
        peerFeedbackEnabled: false,
      });
    expect(createRes.status).toBe(201);
    const session = createRes.body.data;

    const peerRes = await request(app)
      .post(`/api/v1/gd/sessions/${session.id}/peer-feedback`)
      .set('Authorization', `Bearer ${studentTokens[0]}`)
      .send({ toStudentId: studentIds[1], clarity: 4, teamwork: 4, listening: 4 });
    expect(peerRes.status).toBe(403);
    expect(peerRes.body.code).toBe('PEER_FEEDBACK_DISABLED');
  });

  it('generates a sessionCode on GD creation and lets students join via sessionCode', async () => {
    const createRes = await request(app)
      .post('/api/v1/gd/sessions')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        title: 'Open Code-Joinable GD',
        batchId,
        topicId,
        openJoinByCode: true,
      });
    expect(createRes.status).toBe(201);
    const created = createRes.body.data;
    expect(created.sessionCode).toMatch(/^GD-[A-Z0-9]{6,}$/);
    expect(created.participantIds).toHaveLength(0);

    const joinRes = await request(app)
      .post('/api/v1/gd/sessions/join-by-code')
      .set('Authorization', `Bearer ${studentTokens[0]}`)
      .send({ sessionCode: created.sessionCode.toLowerCase() });
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.data.id).toBe(created.id);
    expect(joinRes.body.data.participantIds).toContain(studentIds[0]);

    // Student without matching batchId is rejected from joining via code
    const outsiderHash = await bcrypt.hash('TestPass123!', 10);
    await prisma.user.create({
      data: {
        name: 'Outsider Student',
        email: 'outsider@other.edu',
        passwordHash: outsiderHash,
        role: UserRole.STUDENT,
      },
    });
    const outLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'outsider@other.edu',
      password: 'TestPass123!',
      portal: PortalType.CANDIDATE,
    });
    const outsiderJoin = await request(app)
      .post('/api/v1/gd/sessions/join-by-code')
      .set('Authorization', `Bearer ${outLogin.body.data.tokens.accessToken}`)
      .send({ sessionCode: created.sessionCode });
    expect(outsiderJoin.status).toBe(403);
    expect(outsiderJoin.body.code).toBe('GD_BATCH_MISMATCH');

    const tokenRes = await request(app)
      .post(`/api/v1/gd/sessions/${created.id}/token`)
      .set('Authorization', `Bearer ${studentTokens[0]}`);
    expect(tokenRes.status).toBe(200);
    expect(tokenRes.body.data.isObserver).toBe(false);
  });

  it('edits and deletes GD sessions via PATCH and DELETE endpoints', async () => {
    const createRes = await request(app)
      .post('/api/v1/gd/sessions')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        title: 'Initial GD Title',
        batchId,
        topicId,
        sessionCode: 'EDG101',
        openJoinByCode: true,
        peerFeedbackEnabled: true,
        recordingEnabled: false,
      });
    expect(createRes.status).toBe(201);
    const id = createRes.body.data.id;

    const patchRes = await request(app)
      .patch(`/api/v1/gd/sessions/${id}`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        title: 'Updated GD Title',
        sessionCode: 'EDG202',
        prepSeconds: 90,
        discussSeconds: 480,
        peerFeedbackEnabled: false,
        recordingEnabled: true,
        status: GDSessionStatus.PREP,
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.title).toBe('Updated GD Title');
    expect(patchRes.body.data.sessionCode).toBe('EDG202');
    expect(patchRes.body.data.prepSeconds).toBe(90);
    expect(patchRes.body.data.peerFeedbackEnabled).toBe(false);
    expect(patchRes.body.data.recordingEnabled).toBe(true);
    expect(patchRes.body.data.status).toBe(GDSessionStatus.PREP);

    const delRes = await request(app)
      .delete(`/api/v1/gd/sessions/${id}`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deleted).toBe(true);

    const getAfter = await request(app)
      .get(`/api/v1/gd/sessions/${id}`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(getAfter.status).toBe(404);
  });

  it('lets Admin assign faculty monitors, student attendees, GD size, and keeps faculty private notes visible to Admin only', async () => {
    const facOptsRes = await request(app)
      .get('/api/v1/gd/admin/faculty')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(facOptsRes.status).toBe(200);
    expect(facOptsRes.body.data.some((f: { id: string }) => f.id === facultyId)).toBe(true);

    const batchStudentsRes = await request(app)
      .get(`/api/v1/gd/batches/${batchId}/students`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(batchStudentsRes.status).toBe(200);
    expect(batchStudentsRes.body.data).toHaveLength(8);

    // Admin creates GD with maxParticipants=2, assigned faculty monitor, and 2 assigned students
    const createRes = await request(app)
      .post('/api/v1/gd/sessions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Custom Capacity GD',
        batchId,
        topicId,
        sessionCode: 'CAP002',
        maxParticipants: 2,
        facultyIds: [facultyId],
        participantIds: [studentIds[0], studentIds[1]],
        openJoinByCode: false,
      });
    expect(createRes.status).toBe(201);
    const session = createRes.body.data;
    expect(session.maxParticipants).toBe(2);
    expect(session.facultyIds).toEqual([facultyId]);
    expect(session.participantIds).toHaveLength(2);

    // 3rd student joining via code must be blocked by maxParticipants=2
    const overflowJoin = await request(app)
      .post('/api/v1/gd/sessions/join-by-code')
      .set('Authorization', `Bearer ${studentTokens[2]}`)
      .send({ sessionCode: 'CAP002' });
    expect(overflowJoin.status).toBe(400);
    expect(overflowJoin.body.code).toBe('GD_ROOM_FULL');

    // Assigned faculty scores Student 1 individually and writes a private note
    const scoreRes = await request(app)
      .post(`/api/v1/gd/sessions/${session.id}/evaluate`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        studentId: studentIds[0],
        scoresByCriterion: {
          content: 5,
          communication: 4,
          initiative: 4,
          leadership: 4,
          listening: 5,
          teamwork: 5,
        },
        comment: 'Clear articulation',
      });
    expect(scoreRes.status).toBe(200);

    const noteRes = await request(app)
      .post(`/api/v1/gd/sessions/${session.id}/private-notes`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        studentId: studentIds[0],
        content: 'Strong candidate — recommended for panel #1',
      });
    expect(noteRes.status).toBe(201);
    expect(noteRes.body.data.privateNotes).toHaveLength(1);

    // Admin sees private notes & evaluations; Student MUST NOT see privateNotes
    const adminListRes = await request(app)
      .get('/api/v1/gd/admin/sessions')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminListRes.status).toBe(200);
    const adminSession = adminListRes.body.data.find((s: { id: string }) => s.id === session.id);
    expect(adminSession.privateNotes).toHaveLength(1);
    expect(adminSession.privateNotes[0].content).toContain('Strong candidate');
    expect(adminSession.facultyEvaluations[0].totalScore).toBe(27);

    const studentViewRes = await request(app)
      .get(`/api/v1/gd/sessions/${session.id}`)
      .set('Authorization', `Bearer ${studentTokens[0]}`);
    expect(studentViewRes.status).toBe(200);
    expect(studentViewRes.body.data.privateNotes).toBeUndefined();
  });

  it('supports real-time GD WebRTC signaling, speaking detection events, and phase broadcasts over Socket.IO', async () => {
    const createRes = await request(app)
      .post('/api/v1/gd/sessions')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        title: 'Realtime WebRTC GD',
        batchId,
        topicId,
        facultyIds: [facultyId],
        participantIds: [studentIds[0], studentIds[1]],
        openJoinByCode: false,
      });
    expect(createRes.status).toBe(201);
    const session = createRes.body.data;

    // Fast LiveKit reachability probe returns 'webrtc' when LiveKit server is not running
    const tokenRes = await request(app)
      .post(`/api/v1/gd/sessions/${session.id}/token`)
      .set('Authorization', `Bearer ${studentTokens[0]}`);
    expect(tokenRes.status).toBe(200);
    expect(tokenRes.body.data.transport).toBe('webrtc');

    const server = http.createServer(app);
    const ioServer = initSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    const s1 = ioClient(baseUrl, { auth: { token: studentTokens[0] }, transports: ['websocket'] });
    const fac = ioClient(baseUrl, { auth: { token: facultyToken }, transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise<void>((res, rej) => {
          s1.once('connect', () => res());
          s1.once('connect_error', rej);
        }),
        new Promise<void>((res, rej) => {
          fac.once('connect', () => res());
          fac.once('connect_error', rej);
        }),
      ]);

      // Wait for Faculty Observer to finish registering gdPresence in room first
      const facRosterPromise = new Promise<Array<unknown>>((resolve) =>
        fac.once('gd:rtc-roster', resolve)
      );
      fac.emit('gd:rtc-announce', {
        sessionId: session.id,
        userName: 'GD Faculty',
        isObserver: true,
        audioEnabled: false,
        videoEnabled: false,
      });
      await facRosterPromise;

      const facPeerJoined = new Promise<{
        socketId: string;
        userId: string;
        userName?: string;
        isObserver: boolean;
        audioEnabled: boolean;
        videoEnabled: boolean;
      }>((resolve) => fac.once('gd:rtc-peer-joined', resolve));

      const s1RosterPromise = new Promise<Array<{ userId: string; isObserver: boolean }>>((resolve) =>
        s1.once('gd:rtc-roster', resolve)
      );

      s1.emit('gd:rtc-announce', {
        sessionId: session.id,
        userName: 'Student 1',
        isObserver: false,
        audioEnabled: true,
        videoEnabled: true,
      });

      const [rosterForStudent, joinedForFaculty] = await Promise.all([
        s1RosterPromise,
        facPeerJoined,
      ]);

      expect(rosterForStudent.some((p) => p.userId === facultyId && p.isObserver)).toBe(true);
      expect(joinedForFaculty.userId).toBe(studentIds[0]);
      expect(joinedForFaculty.userName).toBe('Student 1');
      expect(joinedForFaculty.isObserver).toBe(false);
      expect(joinedForFaculty.audioEnabled).toBe(true);
      expect(joinedForFaculty.videoEnabled).toBe(true);

      // Signal SDP offer relay between faculty & student
      const signalToStudent = new Promise<{ fromUserId: string; signal: { type: string } }>(
        (resolve) => s1.once('gd:rtc-signal', resolve)
      );
      fac.emit('gd:rtc-signal', {
        toSocketId: joinedForFaculty.socketId,
        sessionId: session.id,
        signal: { type: 'sdp', sdp: { type: 'offer', sdp: 'v=0' } },
      });
      const sigPayload = await signalToStudent;
      expect(sigPayload.fromUserId).toBe(facultyId);
      expect(sigPayload.signal.type).toBe('sdp');

      // Speaking indicator relay
      const speakingForFaculty = new Promise<{ userId: string; speaking: boolean }>((resolve) =>
        fac.once('gd:rtc-speaking', resolve)
      );
      s1.emit('gd:rtc-speaking', { sessionId: session.id, speaking: true });
      const spk = await speakingForFaculty;
      expect(spk.userId).toBe(studentIds[0]);
      expect(spk.speaking).toBe(true);

      // Phase update broadcast via PATCH /sessions/:id
      const phaseUpdate = new Promise<{ status: GDSessionStatus }>((resolve) =>
        s1.once('gd:phase-changed', resolve)
      );
      const patchRes = await request(server)
        .patch(`/api/v1/gd/sessions/${session.id}`)
        .set('Authorization', `Bearer ${facultyToken}`)
        .send({ status: GDSessionStatus.DISCUSSION });
      expect(patchRes.status).toBe(200);
      const pushed = await phaseUpdate;
      expect(pushed.status).toBe(GDSessionStatus.DISCUSSION);
    } finally {
      s1.disconnect();
      fac.disconnect();
      await new Promise<void>((res) => ioServer.close(() => res()));
    }
  });

  it('tolerates orphaned topic/participant/faculty ObjectIds in GD listings without errors', async () => {
    await prisma.gDSession.create({
      data: {
        title: 'Legacy Group Discussion',
        batchId,
        topicId: '000000000000000000000001',
        roomName: 'legacy-room-slug',
        sessionCode: 'GD-LEGACY1',
        facultyIds: [facultyId, '000000000000000000000002'],
        participantIds: [studentIds[0], '000000000000000000000003'],
      },
    });

    const facRes = await request(app)
      .get('/api/v1/gd/faculty/sessions')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(facRes.status).toBe(200);
    expect(facRes.body.data).toHaveLength(1);
    expect(facRes.body.data[0].topicTitle).toBe('GD Topic');

    const adminRes = await request(app)
      .get('/api/v1/gd/admin/sessions')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data).toHaveLength(1);
  });

  it('normalizes Atlas URIs without a database name and switches LiveKit transport to livekit when self-hosted SFU is reachable', async () => {
    expect(withDatabaseName('mongodb+srv://u:p@cluster.example.net/?retryWrites=true')).toBe(
      'mongodb+srv://u:p@cluster.example.net/mock_interview_platform?retryWrites=true'
    );
    expect(withDatabaseName('mongodb+srv://u:p@cluster.example.net/custom_db?w=majority')).toBe(
      'mongodb+srv://u:p@cluster.example.net/custom_db?w=majority'
    );

    const mockLkServer = net.createServer();
    await new Promise<void>((resolve) => mockLkServer.listen(0, '127.0.0.1', resolve));
    const addr = mockLkServer.address();
    const lkPort = typeof addr === 'object' && addr ? addr.port : 0;

    const mutableEnv = env as { LIVEKIT_URL: string; LIVEKIT_PUBLIC_URL: string };
    const origUrl = mutableEnv.LIVEKIT_URL;
    const origPublicUrl = mutableEnv.LIVEKIT_PUBLIC_URL;
    try {
      mutableEnv.LIVEKIT_URL = `ws://127.0.0.1:${lkPort}`;
      mutableEnv.LIVEKIT_PUBLIC_URL = 'wss://livekit.campus.example.edu';

      const studentGrant = await livekitService.mintRoomToken({
        roomName: 'gd-room-selfhosted',
        identity: studentIds[0],
        name: 'Student 1',
        isObserver: false,
      });
      expect(studentGrant.transport).toBe('livekit');
      expect(studentGrant.livekitUrl).toBe('wss://livekit.campus.example.edu');
      const decodedStudent = jwt.verify(
        studentGrant.token,
        env.LIVEKIT_API_SECRET
      ) as jwt.JwtPayload & { video?: { room?: string; canPublish?: boolean; hidden?: boolean } };
      expect(decodedStudent.video?.room).toBe('gd-room-selfhosted');
      expect(decodedStudent.video?.canPublish).toBe(true);
      expect(decodedStudent.video?.hidden).toBe(false);

      const observerGrant = await livekitService.mintRoomToken({
        roomName: 'gd-room-selfhosted',
        identity: facultyId,
        name: 'Faculty 1',
        isObserver: true,
      });
      const decodedObserver = jwt.verify(
        observerGrant.token,
        env.LIVEKIT_API_SECRET
      ) as jwt.JwtPayload & { video?: { canPublish?: boolean; hidden?: boolean } };
      expect(decodedObserver.video?.canPublish).toBe(false);
      expect(decodedObserver.video?.hidden).toBe(true);
    } finally {
      mutableEnv.LIVEKIT_URL = origUrl;
      mutableEnv.LIVEKIT_PUBLIC_URL = origPublicUrl;
      await new Promise<void>((resolve) => mockLkServer.close(() => resolve()));
    }
  });
});
