import { createMultiDeck, findCardIndex, cardMatches } from './cards.js';
import { getCardAction, isAutoUseCard, neighborPlayer, normalizeCups } from './rules.js';
import { MIN_PLAYERS, MIN_DECKS, MAX_DECKS } from '../config.js';

/**
 * @typedef {{ suit: string, rank: string, value: string }} Card
 * @typedef {{
 *   id: string, username: string, isReady: boolean, cards: Card[], isAdmin: boolean
 * }} Player
 */

/** 与旧版完全一致的玩家初始字段。 */
function createPlayer(id, username) {
  return {
    id,
    username: username || `玩家${id.substring(0, 6)}`,
    isReady: false,
    cards: [],
    isAdmin: false,
  };
}

/**
 * 一个房间的全部玩法状态。
 * 不依赖 socket.io：校验、状态变更、返回结果/事件数据；
 * 由 net 适配层负责广播与定时器。
 *
 * 返回约定：
 * - { ok: true, ... } 操作完成，适配层负责广播；
 * - { ok: false } 权限或前置条件不满足，按旧版静默忽略；
 * - { ok: false, error } 需要发回给操作者的提示文案（与旧版一致）。
 */
export class Room {
  constructor(code, hostId, hostName) {
    /** 该对象原样作为 roomUpdate/room 快照广播，字段顺序与旧版一致。 */
    this.state = {
      code,
      host: hostId,
      players: [createPlayer(hostId, hostName)],
      deck: [],
      usedCards: [],
      numDecks: 1,
      gameState: 'waiting',
      currentPlayerIndex: 0,
      xiaojie: null,
      adminOverride: null,
      adminActive: false,
    };
  }

  get code() {
    return this.state.code;
  }

  get host() {
    return this.state.host;
  }

  /** 直接返回状态对象（每次广播时再序列化），形状与旧版 room 相同。 */
  getSnapshot() {
    return this.state;
  }

  findPlayer(playerId) {
    return this.state.players.find((player) => player.id === playerId);
  }

  /** 加入房间；同一 socket id 重复加入不会新增玩家。 */
  addPlayer(playerId, username) {
    const existing = this.findPlayer(playerId);
    if (existing) return existing;
    const player = createPlayer(playerId, username);
    this.state.players.push(player);
    return player;
  }

  toggleReady(playerId) {
    const player = this.findPlayer(playerId);
    if (!player) return false;
    player.isReady = !player.isReady;
    return true;
  }

  setNumDecks(actorId, numDecks) {
    if (actorId !== this.state.host) return { ok: false };
    this.state.numDecks = numDecks;
    return { ok: true };
  }

  startDealing(actorId) {
    const state = this.state;
    if (actorId !== state.host) return { ok: false };
    if (state.players.length < MIN_PLAYERS) {
      return { ok: false, error: '至少需要2人才能开始游戏' };
    }
    if (!state.players.every((player) => player.isReady)) {
      return { ok: false, error: '所有人必须准备就绪' };
    }

    state.deck = createMultiDeck(state.numDecks);
    state.usedCards = [];
    state.gameState = 'playing';
    state.currentPlayerIndex = 0;
    state.xiaojie = null;
    state.adminOverride = null;
    // 保留旧版行为：startDealing 不复位 kingCount，也不改 adminActive。
    state.players.forEach((player) => {
      player.cards = [];
    });
    return { ok: true };
  }

  /**
   * 给当前玩家发一张牌。
   * 结果中带 dealt（广播内容）、autoUse（是否需要安排自动使用）、
   * player/card（自动使用回调的闭包参数）。
   */
  dealCard(actorId) {
    const state = this.state;
    if (actorId !== state.host || state.gameState !== 'playing') return { ok: false };
    if (state.deck.length === 0) return { ok: false, deckEmpty: true };

    const currentPlayer = state.players[state.currentPlayerIndex];
    if (!currentPlayer) return { ok: false };

    let card;
    if (state.adminOverride && state.adminActive) {
      card = state.adminOverride;
      state.adminOverride = null;
      const cardIndex = findCardIndex(state.deck, card);
      if (cardIndex !== -1) {
        state.deck.splice(cardIndex, 1);
      } else {
        // 指定牌已被其他途径消耗：回退到牌堆顶。
        card = state.deck.pop();
      }
    } else {
      card = state.deck.pop();
    }

    currentPlayer.cards.push(card);

    const dealt = {
      playerId: currentPlayer.id,
      playerName: currentPlayer.username,
      card,
      playerIndex: state.currentPlayerIndex,
    };
    const autoUse = isAutoUseCard(card.rank);

    state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;

    return { ok: true, dealt, autoUse, player: currentPlayer, card };
  }

  /**
   * 玩家手动使用手牌。
   * A 需要合法目标（不能是当前小姐）；其他牌忽略目标参数。
   */
  useCard(playerId, cardIndex, { targetPlayerId, extraData } = {}) {
    const state = this.state;
    if (state.gameState !== 'playing') return { ok: false };

    const player = this.findPlayer(playerId);
    if (!player || !player.cards[cardIndex]) return { ok: false };
    const card = player.cards[cardIndex];

    let targetPlayer;
    if (card.rank === 'A') {
      if (!targetPlayerId) return { ok: false, error: '请选择目标玩家' };
      targetPlayer = this.findPlayer(targetPlayerId);
      if (!targetPlayer || targetPlayer.id === state.xiaojie) {
        return { ok: false, error: '不能选择小姐或无效目标' };
      }
    }

    const cardData = this.applyCardUse(player, card, { targetPlayer, extraData });

    player.cards.splice(cardIndex, 1);
    state.usedCards.push(card);
    return { ok: true, cardData };
  }

  /** 管理员登录成功后的状态变更；密码校验在适配层。 */
  grantAdmin(playerId) {
    const player = this.findPlayer(playerId);
    if (!player) return false;
    player.isAdmin = true;
    this.state.adminActive = true;
    return true;
  }

  logoutAdmin(playerId) {
    const player = this.findPlayer(playerId);
    if (!player || !player.isAdmin) return false;
    player.isAdmin = false;
    this.state.adminActive = false;
    this.state.adminOverride = null;
    return true;
  }

  setAdminCard(actorId, card) {
    const player = this.findPlayer(actorId);
    if (!player || !player.isAdmin) return { ok: false };
    if (card) {
      const exists = this.state.deck.some((candidate) => cardMatches(candidate, card));
      if (!exists) return { ok: false, error: '指定的牌不在剩余牌堆中' };
    }
    this.state.adminOverride = card;
    return { ok: true, card, adminName: player.username };
  }

  transferHost(actorId, targetPlayerId) {
    const state = this.state;
    if (state.host !== actorId) return { ok: false };
    const targetPlayer = this.findPlayer(targetPlayerId);
    const fromPlayer = this.findPlayer(actorId);
    if (!targetPlayer || !fromPlayer) return { ok: false };
    state.host = targetPlayer.id;
    return { ok: true, from: fromPlayer.username, to: targetPlayer.username };
  }

  startNextRound(actorId, numDecks) {
    const state = this.state;
    if (actorId !== state.host) return { ok: false };

    const decks = Math.min(
      MAX_DECKS,
      Math.max(MIN_DECKS, parseInt(numDecks) || state.numDecks || 1),
    );
    state.numDecks = decks;

    state.deck = createMultiDeck(state.numDecks);
    state.usedCards = [];
    state.gameState = 'playing';
    state.currentPlayerIndex = 0;
    state.xiaojie = null;
    state.adminOverride = null;
    state.kingCount = 0;
    state.players.forEach((player) => {
      player.cards = [];
    });
    return { ok: true };
  }

  /** 断线/离开：移除玩家，房主离开则交给剩余第一位玩家。 */
  removePlayer(playerId) {
    const state = this.state;
    const playerIndex = state.players.findIndex((player) => player.id === playerId);
    if (playerIndex === -1) return { ok: false };

    state.players.splice(playerIndex, 1);
    if (state.host === playerId && state.players.length > 0) {
      state.host = state.players[0].id;
    }
    return { ok: true, empty: state.players.length === 0 };
  }

  /**
   * 发牌 2 秒后的自动使用。
   * 与旧版一致：先触发牌的效果（2 更新小姐、K 累计等），
   * 然后才尝试把牌从手牌移除并放入 usedCards。
   */
  applyAutoUse(player, card) {
    const cardData = this.applyCardUse(player, card, {});
    const cardInHand = player.cards.findIndex(
      (candidate) => candidate.rank === card.rank && candidate.suit === card.suit,
    );
    let roomUpdated = false;
    if (cardInHand !== -1) {
      player.cards.splice(cardInHand, 1);
      this.state.usedCards.push(card);
      roomUpdated = true;
    }
    return { cardData, roomUpdated };
  }

  /**
   * 牌的核心效果与 cardUsed 广播数据（旧版 handleCardUse）。
   * 仅负责状态效果与数据组装，不负责移除手牌/广播。
   */
  applyCardUse(player, card, options = {}) {
    const state = this.state;
    const cardData = {
      playerId: player.id,
      playerName: player.username,
      card,
      action: getCardAction(card.rank),
    };

    if (card.rank === '2') {
      state.xiaojie = player.id;
      cardData.xiaojiePlayer = player.username;
    }

    if (card.rank === 'J') {
      const leftPlayer = neighborPlayer(state.players, player.id, -1);
      cardData.targetPlayer = leftPlayer.username;
    }

    if (card.rank === 'Q') {
      const rightPlayer = neighborPlayer(state.players, player.id, 1);
      cardData.targetPlayer = rightPlayer.username;
    }

    if (card.rank === 'A' && options.targetPlayer) {
      cardData.targetPlayer = options.targetPlayer.username;
    }

    if (card.rank === 'K') {
      if (!state.kingCount) {
        state.kingCount = 1;
        cardData.isFirstKing = true;
      } else {
        state.kingCount += 1;
        cardData.isFirstKing = false;
        if (options.extraData && options.extraData.cups) {
          cardData.cups = normalizeCups(options.extraData.cups);
        }
      }
    }

    return cardData;
  }
}
