import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../src/game/room.js';
import { createRoomStore, generateRoomCode } from '../../src/game/room-store.js';
import { createDeck } from '../../src/game/cards.js';

const CARD = (rank, suit, value = `${rank}${suit}`) => ({ rank, suit, value });

function createTestRoom(names = ['甲', '乙', '丙']) {
  const ids = ['host', 'b', 'c'];
  const room = new Room('1234', ids[0], names[0] || '甲');
  names.slice(1).forEach((name, index) => room.addPlayer(ids[index + 1], name));
  return { room, ids };
}

function createPlayingRoom(names = ['甲', '乙', '丙']) {
  const context = createTestRoom(names);
  context.room.state.players.forEach((player) => {
    player.isReady = true;
  });
  const result = context.room.startDealing('host');
  assert.equal(result.ok, true);
  return context;
}

test('初始房间快照与旧版字段一致', () => {
  const { room } = createTestRoom(['甲']);
  assert.deepEqual(room.getSnapshot(), {
    code: '1234',
    host: 'host',
    players: [{ id: 'host', username: '甲', isReady: false, cards: [], isAdmin: false }],
    deck: [],
    usedCards: [],
    numDecks: 1,
    gameState: 'waiting',
    currentPlayerIndex: 0,
    xiaojie: null,
    adminOverride: null,
    adminActive: false,
  });
  assert.equal(room.code, '1234');
  assert.equal(room.host, 'host');
  assert.equal(Object.hasOwn(room.getSnapshot(), 'kingCount'), false);
  assert.equal(room.addPlayer('host', '别名'), room.findPlayer('host'));
  assert.equal(room.state.players.length, 1);
  assert.equal(room.addPlayer('new', '').username, '玩家new');
});

test('toggleReady / setNumDecks 权限', () => {
  const { room } = createTestRoom(['甲', '乙']);
  assert.equal(room.toggleReady('host'), true);
  assert.equal(room.findPlayer('host').isReady, true);
  assert.equal(room.toggleReady('host'), true);
  assert.equal(room.findPlayer('host').isReady, false);
  assert.equal(room.toggleReady('missing'), false);

  assert.deepEqual(room.setNumDecks('b', 3), { ok: false });
  assert.equal(room.state.numDecks, 1);
  assert.deepEqual(room.setNumDecks('host', 3), { ok: true });
  assert.equal(room.state.numDecks, 3);
  // 保持旧版：setNumDecks 不做范围校验。
  room.setNumDecks('host', 99);
  assert.equal(room.state.numDecks, 99);
});

test('startDealing：人数、准备校验与重置范围', () => {
  const solo = new Room('1234', 'host', '甲');
  assert.deepEqual(solo.startDealing('b'), { ok: false });
  assert.deepEqual(solo.startDealing('host'), { ok: false, error: '至少需要2人才能开始游戏' });

  const notReady = createTestRoom(['甲', '乙']);
  assert.deepEqual(notReady.room.startDealing('host'), {
    ok: false,
    error: '所有人必须准备就绪',
  });

  const { room } = createTestRoom(['甲', '乙']);
  room.state.players.forEach((player) => {
    player.isReady = true;
  });
  room.state.usedCards = [CARD('3', '♠')];
  room.state.xiaojie = 'b';
  room.state.adminOverride = CARD('A', '♠');
  room.state.players[0].cards = [CARD('4', '♠')];
  room.state.kingCount = 3;
  room.state.adminActive = true;
  room.state.currentPlayerIndex = 1;

  assert.deepEqual(room.startDealing('host'), { ok: true });
  const snapshot = room.getSnapshot();
  assert.equal(snapshot.gameState, 'playing');
  assert.equal(snapshot.deck.length, 54);
  assert.deepEqual(snapshot.usedCards, []);
  assert.equal(snapshot.currentPlayerIndex, 0);
  assert.equal(snapshot.xiaojie, null);
  assert.equal(snapshot.adminOverride, null);
  assert.equal(snapshot.players.every((player) => player.cards.length === 0), true);
  // 锁定旧版怪癖：startDealing 不复位 kingCount 与 adminActive。
  assert.equal(snapshot.kingCount, 3);
  assert.equal(snapshot.adminActive, true);
});

test('dealCard：轮转、管理员指定牌、回退与牌堆用尽', () => {
  const { room } = createPlayingRoom();
  room.state.deck = [CARD('3', '♣'), CARD('A', '♠')]; // pop 取末尾

  const dealt = room.dealCard('host');
  assert.equal(dealt.ok, true);
  assert.equal(dealt.autoUse, false);
  assert.deepEqual(dealt.dealt, {
    playerId: 'host',
    playerName: '甲',
    card: CARD('A', '♠'),
    playerIndex: 0,
  });
  assert.equal(dealt.player, room.findPlayer('host'));
  assert.equal(dealt.card.value, 'A♠');
  assert.deepEqual(room.findPlayer('host').cards, [CARD('A', '♠')]);
  assert.equal(room.state.deck.length, 1);
  assert.equal(room.state.currentPlayerIndex, 1);

  // 非房主、非 playing 状态静默。
  assert.deepEqual(room.dealCard('b'), { ok: false });
  const waiting = createTestRoom(['甲', '乙']);
  assert.deepEqual(waiting.room.dealCard('host'), { ok: false });

  // 指定牌：使用并移除指定牌，清空 adminOverride，返回 autoUse。
  room.state.deck = [CARD('3', '♣'), CARD('J', '♥'), CARD('4', '♦')];
  room.state.adminActive = true;
  room.state.adminOverride = CARD('J', '♥');
  const overridden = room.dealCard('host');
  assert.equal(overridden.dealt.card.value, 'J♥');
  assert.equal(overridden.autoUse, true);
  assert.equal(room.state.adminOverride, null);
  assert.equal(room.state.deck.some((card) => card.value === 'J♥'), false);
  assert.equal(room.state.deck.length, 2);

  // 指定牌不在牌堆：回退到 pop，并清空 adminOverride。
  room.state.deck = [CARD('3', '♣'), CARD('4', '♦')];
  room.state.adminActive = true;
  room.state.adminOverride = CARD('5', '♥');
  const fallback = room.dealCard('host');
  assert.equal(fallback.dealt.card.value, '4♦');
  assert.equal(room.state.adminOverride, null);

  // 牌堆空：只向发牌者发 deckEmpty；非房主仍静默。
  room.state.deck = [];
  assert.deepEqual(room.dealCard('host'), { ok: false, deckEmpty: true });
  assert.deepEqual(room.dealCard('b'), { ok: false });

  // 保持旧版：adminActive=false 时忽略 adminOverride 且不清空它。
  room.state.deck = [CARD('6', '♣')];
  room.state.gameState = 'playing';
  room.state.adminActive = false;
  room.state.adminOverride = CARD('5', '♥');
  const ignoredOverride = room.dealCard('host');
  assert.equal(ignoredOverride.dealt.card.value, '6♣');
  assert.equal(room.state.adminOverride.value, '5♥');
});

test('useCard：A 的目标校验与手牌移除', () => {
  const { room } = createPlayingRoom();
  const host = room.findPlayer('host');
  const second = room.findPlayer('b');
  const third = room.findPlayer('c');

  assert.deepEqual(room.useCard('host', 99), { ok: false });
  assert.deepEqual(room.useCard('missing', 0), { ok: false });

  // 2 先让 host 成为小姐。
  host.cards = [CARD('2', '♠')];
  const two = room.useCard('host', 0);
  assert.equal(two.ok, true);
  assert.equal(two.cardData.xiaojiePlayer, '甲');
  assert.equal(room.state.xiaojie, 'host');
  assert.deepEqual(host.cards, []);
  assert.deepEqual(room.state.usedCards, [CARD('2', '♠')]);

  third.cards = [CARD('A', '♠')];
  assert.deepEqual(room.useCard('c', 0), { ok: false, error: '请选择目标玩家' });
  assert.deepEqual(room.useCard('c', 0, { targetPlayerId: 'host' }), {
    ok: false,
    error: '不能选择小姐或无效目标',
  });
  assert.deepEqual(room.useCard('c', 0, { targetPlayerId: 'ghost' }), {
    ok: false,
    error: '不能选择小姐或无效目标',
  });
  assert.deepEqual(third.cards, [CARD('A', '♠')]);

  const used = room.useCard('c', 0, { targetPlayerId: 'b' });
  assert.equal(used.ok, true);
  assert.equal(used.cardData.targetPlayer, '乙');
  assert.equal(used.cardData.action, '命令牌：可以指定任意一人（除小姐以外）代替自己喝酒');
  assert.deepEqual(third.cards, []);
  assert.equal(room.state.usedCards.length, 2);
  assert.equal(room.state.usedCards[1].value, 'A♠');

  // 非 playing 状态静默。
  host.cards = [CARD('3', '♣')];
  room.state.gameState = 'waiting';
  assert.deepEqual(room.useCard('host', 0), { ok: false });
});

test('useCard：J/Q 左右喝、大小王与 K 手动杯数', () => {
  const { room } = createPlayingRoom();
  const host = room.findPlayer('host');
  const second = room.findPlayer('b');
  const third = room.findPlayer('c');

  second.cards = [CARD('J', '♠')];
  const j = room.useCard('b', 0);
  assert.equal(j.cardData.targetPlayer, '甲');
  assert.equal(j.cardData.action, '左边喝：左边的人喝一杯');

  third.cards = [CARD('Q', '♠')];
  const q = room.useCard('c', 0);
  assert.equal(q.cardData.targetPlayer, '甲');
  assert.equal(q.cardData.action, '右边喝：右边的人喝一杯');

  host.cards = [CARD('J', '♦')];
  assert.equal(room.useCard('host', 0).cardData.targetPlayer, '丙');

  host.cards = [CARD('大王', 'JOKER', '大王')];
  const joker = room.useCard('host', 0);
  assert.equal(joker.cardData.action, '功能待定');

  // K 手动路径（自动牌 2 秒内也可被直接 useCard）：首张忽略杯数。
  host.cards = [CARD('K', '♠')];
  const k1 = room.useCard('host', 0, { extraData: { cups: 2 } });
  assert.equal(k1.cardData.isFirstKing, true);
  assert.equal(k1.cardData.cups, undefined);
  assert.equal(room.state.kingCount, 1);

  second.cards = [CARD('K', '♥')];
  const k2 = room.useCard('b', 0, { extraData: { cups: 5 } });
  assert.equal(k2.cardData.isFirstKing, false);
  assert.equal(k2.cardData.cups, 3);
  assert.equal(room.state.kingCount, 2);

  third.cards = [CARD('K', '♦')];
  const k3 = room.useCard('c', 0, { extraData: { cups: '2' } });
  assert.equal(k3.cardData.cups, 2);
  assert.equal(room.state.kingCount, 3);

  third.cards = [CARD('K', '♣')];
  const k4 = room.useCard('c', 0, { extraData: { cups: 'abc' } });
  assert.equal(k4.cardData.cups, 1);
});

test('applyAutoUse：先触发效果再尝试移牌，牌不在手牌仍触发效果', () => {
  const { room } = createPlayingRoom();
  const host = room.findPlayer('host');
  const second = room.findPlayer('b');

  host.cards = [CARD('2', '♠')];
  const first = room.applyAutoUse(host, CARD('2', '♠'));
  assert.equal(first.cardData.xiaojiePlayer, '甲');
  assert.equal(first.roomUpdated, true);
  assert.equal(room.state.xiaojie, 'host');
  assert.deepEqual(host.cards, []);
  assert.deepEqual(room.state.usedCards, [CARD('2', '♠')]);

  second.cards = [];
  const secondUse = room.applyAutoUse(second, CARD('2', '♥'));
  assert.equal(secondUse.roomUpdated, false);
  assert.equal(secondUse.cardData.xiaojiePlayer, '乙');
  assert.equal(room.state.xiaojie, 'b');
  assert.equal(room.state.usedCards.length, 1);

  // K 自动路径：只累计次数，不带杯数；firstKing 判定按旧版真值语义。
  host.cards = [CARD('K', '♠')];
  const k = room.applyAutoUse(host, CARD('K', '♠'));
  assert.equal(k.cardData.isFirstKing, true);
  assert.equal(room.state.kingCount, 1);
  second.cards = [CARD('K', '♥')];
  const k2 = room.applyAutoUse(second, CARD('K', '♥'));
  assert.equal(k2.cardData.isFirstKing, false);
  assert.equal(k2.cardData.cups, undefined);
  assert.equal(room.state.kingCount, 2);
});

test('管理员：权限、指定牌校验、退出与旧版全局 adminActive', () => {
  const { room } = createPlayingRoom();
  assert.equal(room.grantAdmin('ghost'), false);
  assert.equal(room.grantAdmin('host'), true);
  assert.equal(room.state.adminActive, true);
  assert.equal(room.findPlayer('host').isAdmin, true);

  // 非管理员不能设牌，也不能退出别人。
  assert.deepEqual(room.setAdminCard('b', CARD('A', '♠')), { ok: false });
  assert.equal(room.logoutAdmin('b'), false);

  let result = room.setAdminCard('host', CARD('A', '♠'));
  assert.deepEqual(result, { ok: true, card: CARD('A', '♠'), adminName: '甲' });
  assert.equal(room.state.adminOverride.value, 'A♠');

  result = room.setAdminCard('host', CARD('15', '★'));
  assert.deepEqual(result, { ok: false, error: '指定的牌不在剩余牌堆中' });
  assert.equal(room.state.adminOverride.value, 'A♠');

  result = room.setAdminCard('host', null);
  assert.equal(result.ok, true);
  assert.equal(room.state.adminOverride, null);

  // 两名管理员：一人退出会关闭全局 adminActive 并清 override，另一人 isAdmin 保留。
  assert.equal(room.grantAdmin('b'), true);
  room.setAdminCard('host', CARD('A', '♠'));
  assert.equal(room.logoutAdmin('host'), true);
  assert.equal(room.findPlayer('host').isAdmin, false);
  assert.equal(room.state.adminActive, false);
  assert.equal(room.state.adminOverride, null);
  assert.equal(room.findPlayer('b').isAdmin, true);
  // 旧版语义：退出后另一名管理员仍可设牌（isAdmin 为准），但 adminActive 为 false。
  result = room.setAdminCard('b', CARD('A', '♠'));
  assert.equal(result.ok, true);
  assert.equal(room.state.adminActive, false);
});

test('transferHost / startNextRound / removePlayer', () => {
  const { room } = createTestRoom();
  assert.deepEqual(room.transferHost('b', 'c'), { ok: false });
  assert.deepEqual(room.transferHost('host', 'ghost'), { ok: false });
  assert.deepEqual(room.transferHost('host', 'b'), { ok: true, from: '甲', to: '乙' });
  assert.equal(room.host, 'b');

  const playing = createPlayingRoom();
  const state = playing.room.state;
  state.usedCards = [CARD('3', '♠')];
  state.xiaojie = 'b';
  state.adminOverride = CARD('A', '♠');
  state.kingCount = 4;
  state.adminActive = true;
  state.currentPlayerIndex = 2;
  state.players[0].cards = [CARD('4', '♠')];

  assert.deepEqual(playing.room.startNextRound('b', 2), { ok: false });
  assert.equal(playing.room.state.deck.length, 54);

  assert.deepEqual(playing.room.startNextRound('host', 9), { ok: true });
  assert.equal(state.numDecks, 3);
  assert.equal(state.deck.length, 162);
  assert.deepEqual(state.usedCards, []);
  assert.equal(state.gameState, 'playing');
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(state.xiaojie, null);
  assert.equal(state.adminOverride, null);
  assert.equal(state.kingCount, 0);
  assert.equal(state.players.every((player) => player.cards.length === 0), true);
  assert.equal(state.adminActive, true);

  // 副数下限与兜底：非法值回退到当前副数。
  playing.room.startNextRound('host', 0);
  assert.equal(state.numDecks, 3);
  playing.room.startNextRound('host', 'abc');
  assert.equal(state.numDecks, 3);
  playing.room.startNextRound('host', 1);
  assert.equal(state.numDecks, 1);

  // removePlayer：房主离开交给剩余第一位，移除到空标记 empty。
  assert.deepEqual(room.removePlayer('ghost'), { ok: false });
  assert.deepEqual(room.removePlayer('b'), { ok: true, empty: false });
  assert.equal(room.host, 'host');
  assert.deepEqual(room.state.players.map((player) => player.username), ['甲', '丙']);
  assert.deepEqual(room.removePlayer('c'), { ok: true, empty: false });
  assert.equal(room.host, 'host');
  assert.deepEqual(room.removePlayer('host'), { ok: true, empty: true });
});

test('RoomStore：房间码唯一、断线只处理第一个命中的房间', () => {
  assert.match(generateRoomCode(), /^[1-9]\d{3}$/);

  const store = createRoomStore();
  const codes = new Set();
  for (let i = 0; i < 60; i += 1) {
    const room = store.createRoom(`socket-${i}`, `玩家${i}`);
    assert.match(room.code, /^\d{4}$/);
    assert.equal(store.has(room.code), true);
    assert.equal(store.get(room.code), room);
    assert.equal(codes.has(room.code), false, `房间码重复：${room.code}`);
    codes.add(room.code);
  }

  assert.equal(store.removePlayerFromFirstRoom('nobody'), null);

  const room = store.createRoom('host-socket', '甲');
  room.addPlayer('guest-socket', '乙');
  let removed = store.removePlayerFromFirstRoom('guest-socket');
  assert.equal(removed.roomCode, room.code);
  assert.equal(removed.room, room);
  assert.equal(removed.deleted, false);

  removed = store.removePlayerFromFirstRoom('host-socket');
  assert.equal(removed.deleted, true);
  assert.equal(room.state.players.length, 0);
  assert.equal(store.get(room.code), undefined);

  // 同一 socket 创建多个房间（旧版允许）：只从第一个命中的房间移除。
  const first = store.createRoom('dup', '甲');
  const second = store.createRoom('dup', '甲');
  removed = store.removePlayerFromFirstRoom('dup');
  assert.equal(removed.room, first);
  assert.equal(first.state.players.length, 0);
  assert.equal(second.state.players.length, 1);
  assert.equal(store.has(first.code), false);
  assert.equal(store.has(second.code), true);
});

test('牌组工具与房间：标准牌集合随机抽空后每张都在 usedCards 或手牌中', () => {
  const { room } = createPlayingRoom();
  const seen = new Set();
  const order = [...createDeck()].map((card) => `${card.rank}|${card.suit}`).sort();
  assert.equal(order.length, 54);

  // 把整副牌按顺序塞回牌堆，确保只验证数量与流转。
  room.state.deck = [...createDeck()];
  for (let i = 0; i < 54; i += 1) {
    const result = room.dealCard('host');
    assert.equal(result.ok, true);
    assert.equal(result.dealt.card.suit === 'JOKER' || Boolean(result.dealt.card.value), true);
  }
  assert.equal(room.state.deck.length, 0);
  assert.deepEqual(room.dealCard('host'), { ok: false, deckEmpty: true });
  const inHands = room.state.players.flatMap((player) => player.cards);
  assert.equal(inHands.length, 54);
  for (const card of inHands) seen.add(`${card.rank}|${card.suit}`);
  assert.equal(seen.size, 54);
});
