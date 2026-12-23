import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { createRoomStore } from './game/room-store.js';
import { registerRoomHandlers } from './net/room-handlers.js';
import { ADMIN_PASSWORD, AUTO_USE_DELAY_MS } from './config.js';

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(APP_DIR, '..', 'public');

/**
 * 组装 HTTP + Socket.IO 服务（不主动 listen，便于测试）。
 * options.autoUseDelayMs 默认 2000ms；options.adminPassword 默认 admin123。
 */
export function createGameServer(options = {}) {
  const autoUseDelayMs = options.autoUseDelayMs ?? AUTO_USE_DELAY_MS;
  const adminPassword = options.adminPassword ?? ADMIN_PASSWORD;

  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  app.use(cors());
  app.use(express.json());
  app.use(express.static(PUBLIC_DIR));

  const store = createRoomStore();

  io.on('connection', (socket) => {
    console.log('用户连接:', socket.id);
    registerRoomHandlers(io, socket, { store, autoUseDelayMs, adminPassword });
  });

  return { app, server, io, store };
}
