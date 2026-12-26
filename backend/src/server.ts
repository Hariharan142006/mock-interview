import http from 'http';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { logger } from './config/logger';
import { startAttemptExpiryJob, stopAttemptExpiryJob } from './jobs/attempt-expiry.job';
import { startKeepAliveJob, stopKeepAliveJob } from './jobs/keepalive.job';
import { authService } from './modules/auth/auth.service';
import { livekitService } from './services/livekit.service';
import { initSocketServer } from './sockets';

async function bootstrap() {
  await connectDatabase();
  await authService.ensureDefaultAdmin();

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(env.PORT, async () => {
    startAttemptExpiryJob();
    startKeepAliveJob();
    const livekitReady = await livekitService.checkReachable().catch(() => false);
    logger.info(`Backend server listening on port ${env.PORT}`, {
      env: env.NODE_ENV,
      livekitUrl: env.LIVEKIT_URL,
      livekitReachable: livekitReady,
      gdTransport: livekitReady ? 'livekit-sfu' : 'webrtc-mesh-fallback',
    });
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully`);
    stopAttemptExpiryJob();
    stopKeepAliveJob();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start backend server', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
