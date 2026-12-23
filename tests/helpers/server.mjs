// 黑盒测试辅助：启动真实 server.js，并用 socket.io-client 连接。
// 这套辅助同时用于重构前基线测试与重构后回归测试。
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { io } from 'socket.io-client';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const CARD = (rank, suit) => ({ rank, suit, value: `${rank}${suit}` });
export const JOKER = (rank) => ({ rank, suit: 'JOKER', value: rank });

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function canConnect(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function waitForPort(port, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await canConnect(port)) return;
    await sleep(50);
  }
  throw new Error(`server.js 没有在 ${timeoutMs}ms 内监听端口 ${port}`);
}

export async function startServer() {
  const port = await getFreePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    stdout += chunk;
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });

  const exited = new Promise((resolve) => child.once('exit', resolve));

  try {
    await waitForPort(port);
  } catch (error) {
    child.kill();
    throw new Error(`${error.message}\nstdout: ${stdout}\nstderr: ${stderr}`);
  }

  return {
    port,
    url: `http://127.0.0.1:${port}`,
    get logs() {
      return { stdout, stderr };
    },
    async stop() {
      if (child.exitCode !== null) return;
      child.kill();
      await Promise.race([exited, sleep(2000)]);
      if (child.exitCode === null) child.kill('SIGKILL');
    },
  };
}

/**
 * 带事件记录器的 Socket.IO 客户端。
 * waitFor 会消费直到命中事件为止的队列，保证顺序断言不会重复拿到旧事件。
 */
export class Client {
  constructor(url) {
    this.socket = io(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      timeout: 3000,
    });
    this.events = [];
    this.waiters = new Set();
    this.socket.onAny((event, ...args) => {
      this.events.push({ event, args });
      for (const waiter of [...this.waiters]) waiter();
    });
  }

  async connect() {
    if (this.socket.connected) return this;
    await new Promise((resolve, reject) => {
      const onConnect = () => {
        this.socket.off('connect_error', onError);
        resolve();
      };
      const onError = (error) => {
        this.socket.off('connect', onConnect);
        reject(error instanceof Error ? error : new Error(String(error)));
      };
      this.socket.once('connect', onConnect);
      this.socket.once('connect_error', onError);
    });
    return this;
  }

  emit(event, payload) {
    this.socket.emit(event, payload);
  }

  waitFor(event, predicate = () => true, timeout = 3000) {
    const take = () => {
      const index = this.events.findIndex(
        (entry) => entry.event === event && predicate(...entry.args),
      );
      if (index === -1) return null;
      const found = this.events[index];
      this.events.splice(0, index + 1);
      return found.args;
    };

    const immediate = take();
    if (immediate) return Promise.resolve(immediate);

    return new Promise((resolve, reject) => {
      const waiter = () => {
        const taken = take();
        if (!taken) return;
        cleanup();
        resolve(taken);
      };
      const timer = setTimeout(() => {
        cleanup();
        const seen = this.events.map((entry) => entry.event).join(', ');
        reject(new Error(`等待事件 "${event}" 超时（${timeout}ms）。队列：${seen || '空'}`));
      }, timeout);
      const cleanup = () => {
        clearTimeout(timer);
        this.waiters.delete(waiter);
      };
      this.waiters.add(waiter);
    });
  }

  /** 断言 ms 内没有出现指定事件（会吞掉等待期间的其他事件检查点）。 */
  async expectNoEvent(event, ms = 200, predicate = () => true) {
    await sleep(ms);
    const hit = this.events.find(
      (entry) => entry.event === event && predicate(...entry.args),
    );
    if (hit) {
      throw new Error(`不应出现事件 "${event}"：${JSON.stringify(hit.args)}`);
    }
  }

  clear() {
    this.events.length = 0;
  }

  close() {
    this.socket.removeAllListeners();
    this.socket.close();
  }
}

export async function connectClient(url) {
  return new Client(url).connect();
}
