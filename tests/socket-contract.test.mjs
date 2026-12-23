// 玩法与协议契约测试：黑盒驱动真实 server.js。
// 基线阶段用于锁定原实现，重构后不改断言继续通过。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, connectClient, CARD, sleep } from './helpers/server.mjs';

const ACTION = {
  A: '命令牌：可以指定任意一人（除小姐以外）代替自己喝酒',
  '2': '陪酒员/小姐：成为陪酒员，直到下一个人抽到2为止',
  J: '左边喝：左边的人喝一杯',
  Q: '右边喝：右边的人喝一杯',
  K: '国王牌/定规矩：第一个抽中K的人自罚一杯，然后指定下一个抽中K的人喝的杯数（≤3）',
};

let server;
let url;

before(async () => {
  server = await startServer();
  url = server.url;
});

after(async () => {
  await server?.stop();
});

async function openRoom(names) {
  const clients = [];
  for (let i = 0; i < names.length; i += 1) {
    clients.push(await connectClient(url));
  }
  const host = clients[0];

  host.emit('createRoom', { username: names[0] });
  const [created] = await host.waitFor('roomCreated', (d) => d.isHost === true);
  const roomCode = created.roomCode;
  await host.waitFor('roomUpdate', (r) => r.code === roomCode);

  for (let i = 1; i < clients.length; i += 1) {
    const guest = clients[i];
    guest.emit('joinRoom', { roomCode, username: names[i] });
    const [joined] = await guest.waitFor('roomJoined', (d) => d.roomCode === roomCode);
    assert.equal(joined.isHost, false);
    await host.waitFor('roomUpdate', (r) => r.code === roomCode && r.players.length === i + 1);
    await guest.waitFor('roomUpdate', (r) => r.code === roomCode && r.players.length === i + 1);
  }

  for (const client of clients) client.clear();
  return { clients, roomCode };
}

async function readyAndStart(clients, roomCode) {
  const host = clients[0];
  for (const client of clients) client.emit('toggleReady', { roomCode });
  await host.waitFor('roomUpdate', (r) => r.code === roomCode && r.players.every((p) => p.isReady));
  for (const client of clients) client.clear();

  host.emit('startDealing', { roomCode });
  for (const client of clients) {
    await client.waitFor('gameStarted', (r) => r.code === roomCode);
    await client.waitFor('roomUpdate', (r) => r.code === roomCode && r.gameState === 'playing');
  }
  for (const client of clients) client.clear();
}

async function specifyCard(admin, roomCode, card, clients) {
  admin.emit('adminSetCard', { roomCode, card });
  await admin.waitFor(
    'adminCardSet',
    (d) => d.card && d.card.value === card.value,
  );
  for (const client of clients) client.clear();
}

test('房间流程、准备条件与权限', { timeout: 20000 }, async () => {
  const host = await connectClient(url);
  const guest = await connectClient(url);
  try {
    host.emit('createRoom', { username: '甲' });
    const [created] = await host.waitFor('roomCreated', (d) => d.isHost === true);
    const roomCode = created.roomCode;
    assert.match(roomCode, /^\d{4}$/);

    let [room] = await host.waitFor('roomUpdate', (r) => r.code === roomCode);
    assert.equal(room.gameState, 'waiting');
    assert.equal(room.host, host.socket.id);
    assert.equal(room.players.length, 1);
    assert.deepEqual(room.players[0], {
      id: host.socket.id,
      username: '甲',
      isReady: false,
      cards: [],
      isAdmin: false,
    });
    assert.equal(room.numDecks, 1);
    assert.deepEqual(room.deck, []);
    assert.deepEqual(room.usedCards, []);
    assert.equal(room.currentPlayerIndex, 0);
    assert.equal(room.xiaojie, null);
    assert.equal(room.adminOverride, null);
    assert.equal(room.adminActive, false);

    // 1 人不能开始
    host.emit('startDealing', { roomCode });
    await host.waitFor('error', (e) => e.message === '至少需要2人才能开始游戏');

    // 不存在的房间
    const fakeCode = roomCode === '0000' ? '0001' : '0000';
    guest.emit('joinRoom', { roomCode: fakeCode, username: '乙' });
    await guest.waitFor('error', (e) => e.message === '房间不存在');

    // 加入房间
    guest.emit('joinRoom', { roomCode, username: '乙' });
    const [joined] = await guest.waitFor('roomJoined');
    assert.equal(joined.roomCode, roomCode);
    assert.equal(joined.isHost, false);
    [room] = await host.waitFor(
      'roomUpdate',
      (r) => r.code === roomCode && r.players.length === 2,
    );
    assert.deepEqual(room.players.map((p) => p.username), ['甲', '乙']);
    await guest.waitFor('roomUpdate', (r) => r.code === roomCode && r.players.length === 2);

    // 未全员准备不能开始
    host.emit('startDealing', { roomCode });
    await host.waitFor('error', (e) => e.message === '所有人必须准备就绪');

    // 非房主操作被忽略
    host.clear();
    guest.clear();
    guest.emit('setNumDecks', { roomCode, numDecks: 3 });
    guest.emit('startDealing', { roomCode });
    guest.emit('dealCard', { roomCode });
    await host.expectNoEvent('roomUpdate', 250);

    // 全员准备
    for (const client of [host, guest]) client.emit('toggleReady', { roomCode });
    [room] = await host.waitFor(
      'roomUpdate',
      (r) => r.code === roomCode && r.players.every((p) => p.isReady),
    );
    assert.equal(room.players.every((p) => p.isReady), true);
    await guest.waitFor(
      'roomUpdate',
      (r) => r.code === roomCode && r.players.every((p) => p.isReady),
    );

    // 房主改牌数
    host.clear();
    host.emit('setNumDecks', { roomCode, numDecks: 2 });
    [room] = await host.waitFor('roomUpdate', (r) => r.numDecks === 2);
    assert.equal(room.numDecks, 2);
    host.emit('setNumDecks', { roomCode, numDecks: 1 });
    [room] = await host.waitFor('roomUpdate', (r) => r.numDecks === 1);

    // 开始发牌（1 副）
    host.clear();
    guest.clear();
    host.emit('startDealing', { roomCode });
    const [started] = await host.waitFor('gameStarted', (r) => r.code === roomCode);
    assert.equal(started.gameState, 'playing');
    assert.equal(started.deck.length, 54);
    assert.equal(started.players.every((p) => p.cards.length === 0), true);
    await host.waitFor('roomUpdate', (r) => r.gameState === 'playing');
    await guest.waitFor('gameStarted', (r) => r.gameState === 'playing');
    await guest.waitFor('roomUpdate', (r) => r.gameState === 'playing');
  } finally {
    host.close();
    guest.close();
  }
});

test('管理员与 A/2/J/Q/K 牌规则', { timeout: 30000 }, async () => {
  const { clients, roomCode } = await openRoom(['甲', '乙', '丙']);
  const [host, second, third] = clients;
  try {
    await readyAndStart(clients, roomCode);

    host.emit('adminLogin', { roomCode, password: 'admin123' });
    await host.waitFor('adminLoggedIn', (d) => d.success === true);
    let [room] = await host.waitFor('roomUpdate', (r) => r.adminActive === true);
    assert.equal(room.players[0].isAdmin, true);
    for (const client of clients) client.clear();

    // ---- 2：发牌 2 秒后自动成为小姐 ----
    await specifyCard(host, roomCode, CARD('2', '♠'), clients);
    const dealtAt = Date.now();
    host.emit('dealCard', { roomCode });
    let [dealt] = await host.waitFor('cardDealt', () => true);
    assert.equal(dealt.playerName, '甲');
    assert.equal(dealt.playerIndex, 0);
    assert.equal(dealt.card.value, '2♠');

    [room] = await host.waitFor('roomUpdate', (r) => r.currentPlayerIndex === 1);
    assert.equal(room.players[0].cards.some((c) => c.value === '2♠'), true);
    assert.equal(room.deck.some((c) => c.value === '2♠'), false);
    assert.equal(room.adminOverride, null);
    assert.equal(room.deck.length, 53);

    await host.expectNoEvent('cardUsed', 500);
    const [used2] = await host.waitFor('cardUsed', (d) => d.card.value === '2♠', 3500);
    const delay = Date.now() - dealtAt;
    assert.ok(delay >= 1500, `2 应在约 2 秒后自动使用，实际 ${delay}ms`);
    assert.equal(used2.playerName, '甲');
    assert.equal(used2.xiaojiePlayer, '甲');
    assert.equal(used2.action, ACTION['2']);
    [room] = await host.waitFor(
      'roomUpdate',
      (r) => r.xiaojie === host.socket.id && r.players[0].cards.length === 0,
    );
    assert.equal(room.usedCards.some((c) => c.value === '2♠'), true);

    // ---- J：手动使用，左边喝 ----
    await specifyCard(host, roomCode, CARD('J', '♠'), clients);
    host.emit('dealCard', { roomCode });
    [dealt] = await host.waitFor('cardDealt', () => true);
    assert.equal(dealt.playerName, '乙');
    assert.equal(dealt.playerIndex, 1);
    assert.equal(dealt.card.value, 'J♠');
    [room] = await host.waitFor('roomUpdate', (r) => r.currentPlayerIndex === 2);
    assert.equal(room.players[1].cards.some((c) => c.value === 'J♠'), true);

    for (const client of clients) client.clear();
    second.emit('useCard', { roomCode, cardIndex: 0 });
    const [usedJ] = await second.waitFor('cardUsed', (d) => d.card.value === 'J♠');
    assert.equal(usedJ.targetPlayer, '甲');
    assert.equal(usedJ.action, ACTION.J);
    [room] = await second.waitFor('roomUpdate', (r) => r.usedCards.some((c) => c.value === 'J♠'));
    assert.equal(room.players[1].cards.length, 0);

    // ---- Q：手动使用，右边喝 ----
    await specifyCard(host, roomCode, CARD('Q', '♠'), clients);
    host.emit('dealCard', { roomCode });
    [dealt] = await host.waitFor('cardDealt', () => true);
    assert.equal(dealt.playerName, '丙');
    assert.equal(dealt.playerIndex, 2);
    assert.equal(dealt.card.value, 'Q♠');
    [room] = await host.waitFor('roomUpdate', (r) => r.currentPlayerIndex === 0);
    assert.equal(room.players[2].cards.some((c) => c.value === 'Q♠'), true);

    for (const client of clients) client.clear();
    third.emit('useCard', { roomCode, cardIndex: 0 });
    const [usedQ] = await third.waitFor('cardUsed', (d) => d.card.value === 'Q♠');
    assert.equal(usedQ.targetPlayer, '甲');
    assert.equal(usedQ.action, ACTION.Q);
    [room] = await third.waitFor('roomUpdate', (r) => r.usedCards.some((c) => c.value === 'Q♠'));

    // ---- K：自动使用，第一张自罚、之后累计计数（自动路径不带杯数） ----
    await specifyCard(host, roomCode, CARD('K', '♠'), clients);
    host.emit('dealCard', { roomCode });
    [dealt] = await host.waitFor('cardDealt', () => true);
    assert.equal(dealt.playerName, '甲');
    assert.equal(dealt.playerIndex, 0);
    assert.equal(dealt.card.value, 'K♠');
    [room] = await host.waitFor('roomUpdate', (r) => r.currentPlayerIndex === 1);
    const [usedK1] = await host.waitFor('cardUsed', (d) => d.card.value === 'K♠', 3500);
    assert.equal(usedK1.isFirstKing, true);
    assert.equal(usedK1.cups, undefined);
    assert.equal(usedK1.action, ACTION.K);
    [room] = await host.waitFor(
      'roomUpdate',
      (r) => r.kingCount === 1 && r.players[0].cards.length === 0,
    );
    assert.equal(room.usedCards.some((c) => c.value === 'K♠'), true);

    await specifyCard(host, roomCode, CARD('K', '♥'), clients);
    host.emit('dealCard', { roomCode });
    [dealt] = await host.waitFor('cardDealt', () => true);
    assert.equal(dealt.playerName, '乙');
    assert.equal(dealt.playerIndex, 1);
    assert.equal(dealt.card.value, 'K♥');
    [room] = await host.waitFor('roomUpdate', (r) => r.currentPlayerIndex === 2);
    const [usedK2] = await host.waitFor('cardUsed', (d) => d.card.value === 'K♥', 3500);
    assert.equal(usedK2.isFirstKing, false);
    assert.equal(usedK2.cups, undefined);
    [room] = await host.waitFor(
      'roomUpdate',
      (r) => r.kingCount === 2 && r.players[1].cards.length === 0,
    );
    assert.equal(room.usedCards.some((c) => c.value === 'K♥'), true);

    // ---- A：不能选小姐；未选目标报错；正常指定目标 ----
    await specifyCard(host, roomCode, CARD('A', '♠'), clients);
    host.emit('dealCard', { roomCode });
    [dealt] = await host.waitFor('cardDealt', () => true);
    assert.equal(dealt.playerName, '丙');
    assert.equal(dealt.playerIndex, 2);
    assert.equal(dealt.card.value, 'A♠');
    [room] = await host.waitFor('roomUpdate', (r) => r.currentPlayerIndex === 0);
    assert.equal(room.players[2].cards.some((c) => c.value === 'A♠'), true);

    for (const client of clients) client.clear();
    third.emit('useCard', { roomCode, cardIndex: 0, targetPlayerId: host.socket.id });
    await third.waitFor('error', (e) => e.message === '不能选择小姐或无效目标');
    third.emit('useCard', { roomCode, cardIndex: 0 });
    await third.waitFor('error', (e) => e.message === '请选择目标玩家');
    third.emit('useCard', { roomCode, cardIndex: 0, targetPlayerId: second.socket.id });
    const [usedA] = await third.waitFor('cardUsed', (d) => d.card.value === 'A♠');
    assert.equal(usedA.targetPlayer, '乙');
    assert.equal(usedA.action, ACTION.A);
    [room] = await third.waitFor('roomUpdate', (r) => r.usedCards.some((c) => c.value === 'A♠'));
    assert.equal(room.players[2].cards.length, 0);

    // ---- 管理员指定不在剩余牌堆中的牌 ----
    host.emit('adminSetCard', { roomCode, card: CARD('2', '♠') });
    await host.waitFor('error', (e) => e.message === '指定的牌不在剩余牌堆中');

    // ---- 退出管理员：清 adminOverride / adminActive，非管理员不能设牌 ----
    host.emit('adminLogout', { roomCode });
    await host.waitFor('adminLoggedOut', (d) => d.success === true);
    [room] = await host.waitFor(
      'roomUpdate',
      (r) => r.adminActive === false && r.players[0].isAdmin === false,
    );
    assert.equal(room.adminOverride, null);
    host.clear();
    host.emit('adminSetCard', { roomCode, card: CARD('A', '♦') });
    await host.expectNoEvent('adminCardSet', 250);
  } finally {
    for (const client of clients) client.close();
  }
});

test('断线移除、房主转移与空房删除', { timeout: 20000 }, async () => {
  // 主动转让房主
  {
    const { clients, roomCode } = await openRoom(['甲', '乙']);
    const [host, guest] = clients;
    const guestId = guest.socket.id;
    host.emit('transferHost', { roomCode, targetPlayerId: guestId });
    const [notice] = await guest.waitFor(
      'hostTransferred',
      (d) => d.from === '甲' && d.to === '乙',
    );
    assert.ok(notice);
    const [room] = await host.waitFor('roomUpdate', (r) => r.host === guestId);
    assert.equal(room.host, guestId);
    host.close();
    guest.close();
  }

  // 房主断线后转移给剩余玩家；最后一人离开后房间删除
  {
    const { clients, roomCode } = await openRoom(['甲', '乙']);
    const [host, guest] = clients;
    const guestId = guest.socket.id;
    host.close();

    const [room] = await guest.waitFor(
      'roomUpdate',
      (r) => r.players.length === 1 && r.host === guestId,
      3000,
    );
    assert.equal(room.players[0].username, '乙');

    guest.close();
    await sleep(300);

    const late = await connectClient(url);
    try {
      late.emit('joinRoom', { roomCode, username: '丙' });
      await late.waitFor('error', (e) => e.message === '房间不存在');
    } finally {
      late.close();
    }
  }
});

test('牌堆耗尽、下一轮重置与副数夹取', { timeout: 20000 }, async () => {
  const { clients, roomCode } = await openRoom(['甲', '乙']);
  const [host, guest] = clients;
  try {
    await readyAndStart(clients, roomCode);

    host.clear();
    guest.clear();
    for (let i = 0; i < 54; i += 1) {
      host.emit('dealCard', { roomCode });
      const [dealt] = await host.waitFor('cardDealt', (d) => d.playerIndex === (i % 2));
      assert.equal(dealt.playerIndex, i % 2);
    }

    host.clear();
    guest.clear();
    host.emit('dealCard', { roomCode });
    const [empty] = await host.waitFor('deckEmpty');
    assert.equal(empty.roomCode, roomCode);
    await guest.expectNoEvent('deckEmpty', 150);

    // 非房主不能开下一轮
    guest.emit('startNextRound', { roomCode, numDecks: 2 });
    await host.expectNoEvent('nextRoundStarted', 200);

    // 房主开下一轮，副数夹取到 1–3
    host.clear();
    guest.clear();
    host.emit('startNextRound', { roomCode, numDecks: 9 });
    const [started] = await host.waitFor('nextRoundStarted', (r) => r.code === roomCode);
    assert.equal(started.numDecks, 3);
    assert.equal(started.deck.length, 162);
    assert.equal(started.gameState, 'playing');
    assert.equal(started.currentPlayerIndex, 0);
    assert.equal(started.xiaojie, null);
    assert.equal(started.adminOverride, null);
    assert.equal(started.kingCount, 0);
    assert.deepEqual(started.usedCards, []);
    assert.equal(started.players.every((p) => p.cards.length === 0), true);

    const [room] = await host.waitFor(
      'roomUpdate',
      (r) => r.gameState === 'playing' && r.deck.length === 162,
    );
    assert.equal(room.numDecks, 3);
    await guest.waitFor('nextRoundStarted', (r) => r.numDecks === 3);
  } finally {
    for (const client of clients) client.close();
  }
});
