/**
 * 牌组：54 张/副（52 张普通牌 + 大小王）。
 * 字段与原实现一致：{ suit, rank, value }。
 */
export const SUITS = ['♠', '♥', '♣', '♦'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const JOKER_SUIT = 'JOKER';

/** 创建一副标准牌（未洗牌，顺序固定）。 */
export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank, value: `${rank}${suit}` });
    }
  }
  deck.push({ suit: JOKER_SUIT, rank: '小王', value: '小王' });
  deck.push({ suit: JOKER_SUIT, rank: '大王', value: '大王' });
  return deck;
}

/** Fisher–Yates 洗牌，不修改入参。 */
export function shuffleDeck(deck, random = Math.random) {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/** 多副牌合并后洗牌。 */
export function createMultiDeck(numDecks, random = Math.random) {
  let allCards = [];
  for (let i = 0; i < numDecks; i += 1) {
    allCards = allCards.concat(createDeck());
  }
  return shuffleDeck(allCards, random);
}

/**
 * 按原实现的匹配规则比较“牌型身份”（同花色同点数）。
 * 大小王按 JOKER + 王名匹配；普通牌按花色 + 点数匹配。
 */
export function cardMatches(candidate, card) {
  if (card.suit === JOKER_SUIT) {
    return candidate.suit === JOKER_SUIT && candidate.rank === card.rank;
  }
  return candidate.rank === card.rank && candidate.suit === card.suit;
}

/** 在牌堆中查找指定牌的下标，找不到返回 -1。 */
export function findCardIndex(deck, card) {
  return deck.findIndex((candidate) => cardMatches(candidate, card));
}
