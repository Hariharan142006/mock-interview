import net from 'net';
import { AccessToken } from 'livekit-server-sdk';
import { env } from '../config/env';

async function isLiveKitServerReachable(livekitUrl: string): Promise<boolean> {
  if (!livekitUrl) return false;
  try {
    const normalized = livekitUrl.replace(/^ws(s?):\/\//i, 'http$1://');
    const parsed = new URL(normalized);
    const host = parsed.hostname;
    const port = Number(parsed.port) || (parsed.protocol === 'https:' ? 443 : 80);

    return await new Promise<boolean>((resolve) => {
      const socket = net.createConnection({ host, port });
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve(ok);
      };
      socket.setTimeout(600);
      socket.once('connect', () => done(true));
      socket.once('timeout', () => done(false));
      socket.once('error', () => done(false));
    });
  } catch {
    return false;
  }
}

export const livekitService = {
  async checkReachable(): Promise<boolean> {
    return isLiveKitServerReachable(env.LIVEKIT_URL);
  },

  async mintRoomToken(params: {
    roomName: string;
    identity: string;
    name: string;
    isObserver: boolean;
  }): Promise<{
    token: string;
    livekitUrl: string;
    roomName: string;
    isObserver: boolean;
    transport: 'livekit' | 'webrtc';
  }> {
    const at = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
      identity: params.identity,
      name: params.name,
      ttl: '2h',
    });

    at.addGrant({
      roomJoin: true,
      room: params.roomName,
      canPublish: !params.isObserver,
      canPublishData: !params.isObserver,
      canSubscribe: true,
      hidden: params.isObserver,
    });

    const [token, reachable] = await Promise.all([
      at.toJwt(),
      isLiveKitServerReachable(env.LIVEKIT_URL),
    ]);

    return {
      token,
      livekitUrl: env.LIVEKIT_PUBLIC_URL || env.LIVEKIT_URL,
      roomName: params.roomName,
      isObserver: params.isObserver,
      transport: reachable ? 'livekit' : 'webrtc',
    };
  },
};
