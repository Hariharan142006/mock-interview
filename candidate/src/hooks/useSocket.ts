'use client';

import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { getStoredTokens } from '@/services/apiClient';

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000';

export function useSocket(
  roomEvent?: { joinEvent: string; leaveEvent: string; roomId: string },
  listeners?: Record<string, (payload: unknown) => void>
) {
  const socketRef = useRef<Socket | null>(null);
  const listenersRef = useRef(listeners);
  listenersRef.current = listeners;

  useEffect(() => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) return;

    const socket = io(SOCKET_URL, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    const joinRoom = () => {
      if (roomEvent?.roomId) {
        socket.emit(roomEvent.joinEvent, roomEvent.roomId);
      }
    };

    const handleConnectError = () => {
      const latestToken = getStoredTokens().accessToken;
      if (latestToken) {
        socket.auth = { token: latestToken };
      }
    };

    if (socket.connected) {
      joinRoom();
    }
    socket.on('connect', joinRoom);
    socket.on('connect_error', handleConnectError);

    const entries = Object.entries(listenersRef.current ?? {});
    entries.forEach(([eventName, handler]) => {
      socket.on(eventName, handler);
    });

    return () => {
      socket.off('connect', joinRoom);
      socket.off('connect_error', handleConnectError);
      if (roomEvent?.roomId) {
        socket.emit(roomEvent.leaveEvent, roomEvent.roomId);
      }
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomEvent?.joinEvent, roomEvent?.leaveEvent, roomEvent?.roomId]);

  return socketRef;
}
