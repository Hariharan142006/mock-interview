import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { JwtAccessPayload, UserRole } from '@mock/types';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { isValidObjectId, prisma } from '../config/prisma';

interface GDPresenceData {
  sessionId: string;
  userName?: string;
  isObserver: boolean;
  audioEnabled: boolean;
  videoEnabled: boolean;
  speaking: boolean;
}

let ioInstance: SocketIOServer | null = null;

async function resolveGdSocketAccess(
  sessionId: string,
  user?: JwtAccessPayload
): Promise<{ allowed: boolean; isObserver: boolean }> {
  if (!user?.sub || !isValidObjectId(sessionId)) {
    return { allowed: false, isObserver: false };
  }
  const session = await prisma.gDSession.findUnique({
    where: { id: sessionId },
    select: { batchId: true, facultyIds: true, participantIds: true },
  });
  if (!session) return { allowed: false, isObserver: false };

  if (user.role === UserRole.SUPER_ADMIN) {
    return { allowed: true, isObserver: true };
  }

  if (user.role === UserRole.FACULTY) {
    let isAssigned = session.facultyIds.includes(user.sub);
    if (!isAssigned && session.batchId) {
      const batch = await prisma.batch.findUnique({
        where: { id: session.batchId },
        select: { facultyIds: true, evaluatorIds: true },
      });
      isAssigned = Boolean(
        batch && (batch.facultyIds.includes(user.sub) || batch.evaluatorIds.includes(user.sub))
      );
    }
    return { allowed: isAssigned, isObserver: isAssigned };
  }

  if (user.role === UserRole.STUDENT) {
    return { allowed: session.participantIds.includes(user.sub), isObserver: false };
  }

  return { allowed: false, isObserver: false };
}

async function canJoinAttemptRoom(
  attemptId: string,
  user?: JwtAccessPayload
): Promise<boolean> {
  if (!user?.sub || !isValidObjectId(attemptId)) return false;
  if (user.role === UserRole.SUPER_ADMIN) return true;

  const attempt = await prisma.roundAttempt.findUnique({
    where: { id: attemptId },
    select: { studentId: true, batchId: true },
  });
  if (!attempt) return false;
  if (attempt.studentId === user.sub) return true;

  if (user.role === UserRole.FACULTY && attempt.batchId) {
    const batch = await prisma.batch.findUnique({
      where: { id: attempt.batchId },
      select: { facultyIds: true, evaluatorIds: true },
    });
    return Boolean(
      batch && (batch.facultyIds.includes(user.sub) || batch.evaluatorIds.includes(user.sub))
    );
  }
  return false;
}

async function emitPeerLeftIfOffline(
  roomName: string,
  leavingSocketId: string,
  userId?: string
) {
  if (!ioInstance || !userId) return;
  const socketsInRoom = await ioInstance.in(roomName).fetchSockets().catch(() => []);
  const stillConnected = socketsInRoom.some(
    (s) =>
      s.id !== leavingSocketId &&
      Boolean((s.data as { gdPresence?: GDPresenceData }).gdPresence) &&
      (s.data as { user?: JwtAccessPayload }).user?.sub === userId
  );

  ioInstance.to(roomName).emit('gd:rtc-peer-left', {
    socketId: leavingSocketId,
    userId,
    stillConnected,
  });
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  ioInstance = new SocketIOServer(httpServer, {
    cors: {
      origin: [env.CANDIDATE_ORIGIN, env.ADMIN_ORIGIN],
      credentials: true,
    },
  });

  ioInstance.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ||
      socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

    if (!token) {
      next(new Error('Unauthorized'));
      return;
    }

    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtAccessPayload;
      (socket.data as { user?: JwtAccessPayload }).user = decoded;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  ioInstance.on('connection', (socket: Socket) => {
    const user = (socket.data as { user?: JwtAccessPayload }).user;
    if (user) {
      socket.join(`user:${user.sub}`);
    }

    socket.on('gd:join', async (sessionId: string) => {
      if (typeof sessionId !== 'string' || !sessionId) return;
      const access = await resolveGdSocketAccess(sessionId, user).catch(() => ({
        allowed: false,
        isObserver: false,
      }));
      if (!access.allowed) {
        socket.emit('gd:error', {
          code: 'GD_FORBIDDEN',
          message: 'Access denied to GD room',
        });
        return;
      }
      socket.join(`gd:${sessionId}`);
    });

    socket.on('gd:leave', async (sessionId: string) => {
      if (typeof sessionId === 'string' && sessionId) {
        const roomName = `gd:${sessionId}`;
        socket.leave(roomName);
        (socket.data as { gdPresence?: GDPresenceData }).gdPresence = undefined;
        await emitPeerLeftIfOffline(roomName, socket.id, user?.sub);
      }
    });

    // WebRTC mesh signaling & live presence for Meet-style GD rooms
    socket.on(
      'gd:rtc-announce',
      async (payload: {
        sessionId: string;
        userName?: string;
        isObserver?: boolean;
        audioEnabled?: boolean;
        videoEnabled?: boolean;
        speaking?: boolean;
      }) => {
        if (!payload?.sessionId) return;
        const access = await resolveGdSocketAccess(payload.sessionId, user).catch(() => ({
          allowed: false,
          isObserver: false,
        }));
        if (!access.allowed) {
          socket.emit('gd:error', {
            code: 'GD_FORBIDDEN',
            message: 'Access denied to GD room',
          });
          return;
        }

        const roomName = `gd:${payload.sessionId}`;
        // Derive observer privilege strictly from server-verified role (never client payload)
        const presence: GDPresenceData = {
          sessionId: payload.sessionId,
          userName: payload.userName,
          isObserver: access.isObserver,
          audioEnabled: access.isObserver ? false : Boolean(payload.audioEnabled),
          videoEnabled: access.isObserver ? false : Boolean(payload.videoEnabled),
          speaking: access.isObserver ? false : Boolean(payload.speaking),
        };
        (socket.data as { gdPresence?: GDPresenceData }).gdPresence = presence;
        socket.join(roomName);

        // Send active roster already connected in the live room back to the caller
        if (ioInstance) {
          const socketsInRoom = await ioInstance.in(roomName).fetchSockets().catch(() => []);
          const existingPeers = socketsInRoom
            .filter((s) => s.id !== socket.id)
            .map((s) => {
              const peerUser = (s.data as { user?: JwtAccessPayload }).user;
              const peerPres = (s.data as { gdPresence?: GDPresenceData }).gdPresence;
              if (!peerPres) return null;
              return {
                socketId: s.id,
                userId: peerUser?.sub ?? s.id,
                userName: peerPres.userName,
                isObserver: peerPres.isObserver,
                audioEnabled: peerPres.audioEnabled,
                videoEnabled: peerPres.videoEnabled,
                speaking: peerPres.speaking,
              };
            })
            .filter((p): p is NonNullable<typeof p> => Boolean(p));

          socket.emit('gd:rtc-roster', existingPeers);
        }

        socket.to(roomName).emit('gd:rtc-peer-joined', {
          socketId: socket.id,
          userId: user?.sub ?? socket.id,
          userName: presence.userName,
          isObserver: presence.isObserver,
          audioEnabled: presence.audioEnabled,
          videoEnabled: presence.videoEnabled,
          speaking: presence.speaking,
        });
      }
    );

    socket.on(
      'gd:rtc-signal',
      async (payload: { toSocketId: string; sessionId: string; signal: unknown }) => {
        if (!payload?.toSocketId || !payload?.sessionId || !payload?.signal) return;
        const roomName = `gd:${payload.sessionId}`;
        if (!socket.rooms.has(roomName)) return;

        // Relay only to sockets verified in the same GD room
        const socketsInRoom = await ioInstance?.in(roomName).fetchSockets().catch(() => []);
        const targetInRoom = socketsInRoom?.some((s) => s.id === payload.toSocketId);
        if (!targetInRoom) return;

        ioInstance?.to(payload.toSocketId).emit('gd:rtc-signal', {
          fromSocketId: socket.id,
          fromUserId: user?.sub ?? socket.id,
          sessionId: payload.sessionId,
          signal: payload.signal,
        });
      }
    );

    socket.on(
      'gd:rtc-media-state',
      (payload: { sessionId: string; audioEnabled: boolean; videoEnabled: boolean }) => {
        if (!payload?.sessionId || !socket.rooms.has(`gd:${payload.sessionId}`)) return;
        const current = (socket.data as { gdPresence?: GDPresenceData }).gdPresence;
        if (current) {
          current.audioEnabled = payload.audioEnabled;
          current.videoEnabled = payload.videoEnabled;
          if (!payload.audioEnabled) current.speaking = false;
        }
        socket.to(`gd:${payload.sessionId}`).emit('gd:rtc-media-state', {
          userId: user?.sub ?? socket.id,
          audioEnabled: payload.audioEnabled,
          videoEnabled: payload.videoEnabled,
        });
      }
    );

    socket.on(
      'gd:rtc-speaking',
      (payload: { sessionId: string; speaking: boolean }) => {
        if (!payload?.sessionId || !socket.rooms.has(`gd:${payload.sessionId}`)) return;
        const current = (socket.data as { gdPresence?: GDPresenceData }).gdPresence;
        const nextSpeaking = Boolean(payload.speaking);
        if (current) {
          current.speaking = nextSpeaking;
        }
        socket.to(`gd:${payload.sessionId}`).emit('gd:rtc-speaking', {
          userId: user?.sub ?? socket.id,
          speaking: nextSpeaking,
        });
      }
    );

    socket.on('attempt:join', async (attemptId: string) => {
      if (typeof attemptId !== 'string' || !attemptId) return;
      const allowed = await canJoinAttemptRoom(attemptId, user).catch(() => false);
      if (!allowed) return;
      socket.join(`attempt:${attemptId}`);
    });

    socket.on('disconnecting', () => {
      const pres = (socket.data as { gdPresence?: GDPresenceData }).gdPresence;
      for (const room of socket.rooms) {
        if (room.startsWith('gd:') && pres) {
          emitPeerLeftIfOffline(room, socket.id, user?.sub).catch(() => undefined);
        }
      }
    });

    socket.on('disconnect', () => {
      logger.info('Socket disconnected', { socketId: socket.id });
    });
  });

  return ioInstance;
}

export function getSocketServer(): SocketIOServer | null {
  return ioInstance;
}
