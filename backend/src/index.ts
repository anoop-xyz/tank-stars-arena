// Entry point: start the game server and shut down cleanly on SIGINT/SIGTERM.

import path from 'node:path';
import { createGameServer } from './server';
import { log } from './log';

// In production (Render, Docker, …) the platform hands us PORT. In dev, PORT may
// belong to the Vite client, so the game server uses SERVER_PORT or 3001.
const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.SERVER_PORT) || (IS_PROD ? Number(process.env.PORT) : 0) || 3001;
const STATIC_DIR = process.env.STATIC_DIR ?? path.resolve(__dirname, '../../frontend/dist');

const server = createGameServer({ clientOrigin: process.env.CLIENT_ORIGIN, staticDir: STATIC_DIR });

server.listen(PORT).then((port) => log.info(`Tank Stars Arena server listening on http://localhost:${port}`));

let closing = false;
const shutdown = (signal: string) => {
  if (closing) return;
  closing = true;
  log.info(`${signal} received, shutting down`);
  server.close().finally(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (e) => log.error('unhandledRejection', e));
process.on('uncaughtException', (e) => log.error('uncaughtException', e));
