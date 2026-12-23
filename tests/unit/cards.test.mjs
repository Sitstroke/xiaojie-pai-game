import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDeck,
  shuffleDeck,
  createMultiDeck,
  cardMatches,
  findCardIndex,
  SUITS,
  RANKS,
} from '../../src/game/cards.js';

function signature(cards) {
  return cards
    .map((card) => `${card.rank}|${card.suit}|${card.value}`)
    .sort()
    .join(',');
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test('createDeck：54 张、花色点数齐全、大小王在末尾', () => {
  const deck = createDeck();
  assert.equal(deck.length, 54);
  assert.equal(new Set(deck.map((card) => `${card.rank}|${card.suit}`)).size, 54);

  const normals = deck.filter((card) => card.suit !== 'JOKER');
  assert.equal(normals.length, 52);
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      assert.ok(
        normals.some((card) => card.suit === suit && card.rank === rank),
        `缺少 ${rank}${suit}`,
      );
    }
  }

  assert.deepEqual(deck[0], { suit: '♠', rank: 'A', value: 'A♠' });
  assert.deepEqual(deck.slice(52), [
    { suit: 'JOKER', rank: '小王', value: '小王' },
    { suit: 'JOKER', rank: '大王', value: '大王' },
  ]);
});

test('shuffleDeck：返回新数组、不丢牌不改入参', () => {
  const original = createDeck();
  const snapshot = structuredClone(original);
  const shuffled = shuffleDeck(original, seededRandom(20261223));

  assert.notEqual(shuffled, original);
  assert.deepEqual(original, snapshot);
  assert.equal(shuffled.length, original.length);
  assert.equal(signature(shuffled), signature(original));
});

test('createMultiDeck：按副数倍增牌组并保持每张牌的数量', () => {
  const twoDecks = createMultiDeck(2, seededRandom(7));
  assert.equal(twoDecks.length, 108);

  const single = createDeck();
  for (const card of single) {
    const count = twoDecks.filter(
      (candidate) => candidate.rank === card.rank && candidate.suit === card.suit,
    ).length;
    assert.equal(count, 2, `${card.value} 应出现 2 次`);
  }

  assert.equal(createMultiDeck(3, seededRandom(9)).length, 162);
  assert.deepEqual(createMultiDeck(0), []);
});

test('cardMatches / findCardIndex：普通牌按花色点数，大小王按王名', () => {
  const deck = createDeck();
  assert.equal(cardMatches({ suit: '♠', rank: 'A' }, { suit: '♠', rank: 'A' }), true);
  assert.equal(cardMatches({ suit: '♠', rank: 'A' }, { suit: '♥', rank: 'A' }), false);
  assert.equal(cardMatches({ suit: 'JOKER', rank: '大王' }, { suit: 'JOKER', rank: '大王' }), true);
  assert.equal(cardMatches({ suit: 'JOKER', rank: '小王' }, { suit: 'JOKER', rank: '大王' }), false);
  // 原实现按“指定牌的 suit === JOKER”分支，这里锁定为同一规则。
  assert.equal(cardMatches({ suit: '♥', rank: 'A' }, { suit: 'JOKER', rank: 'A' }), false);

  assert.equal(findCardIndex(deck, { suit: '♠', rank: 'A' }), 0);
  assert.equal(findCardIndex(deck, { suit: 'JOKER', rank: '小王' }), 52);
  assert.equal(findCardIndex(deck, { suit: 'JOKER', rank: '大王' }), 53);
  assert.equal(findCardIndex(deck, { suit: '★', rank: 'A' }), -1);

  const duplicated = [...deck, ...deck];
  assert.equal(findCardIndex(duplicated, { suit: '♠', rank: 'A' }), 0);
  assert.equal(findCardIndex(duplicated, { suit: 'JOKER', rank: '大王' }), 53);
});
