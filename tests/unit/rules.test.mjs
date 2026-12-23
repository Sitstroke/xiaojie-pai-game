import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CARD_ACTIONS,
  AUTO_USE_RANKS,
  getCardAction,
  isAutoUseCard,
  neighborPlayer,
  normalizeCups,
} from '../../src/game/rules.js';

test('牌功能文案：全部点数与旧版一致', () => {
  assert.deepEqual(Object.keys(CARD_ACTIONS), [
    '2', '3', '4', '5', '6', '7', '8', '9', '10', 'A', 'J', 'Q', 'K', '小王', '大王',
  ]);
  assert.equal(CARD_ACTIONS.A, '命令牌：可以指定任意一人（除小姐以外）代替自己喝酒');
  assert.equal(CARD_ACTIONS['2'], '陪酒员/小姐：成为陪酒员，直到下一个人抽到2为止');
  assert.equal(CARD_ACTIONS.J, '左边喝：左边的人喝一杯');
  assert.equal(CARD_ACTIONS.Q, '右边喝：右边的人喝一杯');
  assert.equal(CARD_ACTIONS.K, '国王牌/定规矩：第一个抽中K的人自罚一杯，然后指定下一个抽中K的人喝的杯数（≤3）');
  assert.equal(CARD_ACTIONS['9'], '自罚牌：自己喝一杯');
  assert.equal(CARD_ACTIONS['10'], '我是神经病：说"我是神经病"，第一个和你说话的人自罚一杯');
  assert.equal(CARD_ACTIONS['小王'], '功能待定');
  assert.equal(CARD_ACTIONS['大王'], '功能待定');

  assert.equal(getCardAction('A'), CARD_ACTIONS.A);
  assert.equal(getCardAction('小王'), '功能待定');
  assert.equal(getCardAction('不存在'), '未知功能');
});

test('自动用牌点数：只有 2/9/J/Q/K', () => {
  assert.deepEqual([...AUTO_USE_RANKS], ['2', '9', 'J', 'Q', 'K']);
  for (const rank of ['2', '9', 'J', 'Q', 'K']) {
    assert.equal(isAutoUseCard(rank), true);
  }
  for (const rank of ['A', '3', '4', '5', '6', '7', '8', '10', '小王', '大王']) {
    assert.equal(isAutoUseCard(rank), false);
  }
});

test('neighborPlayer：左右邻座与首尾回绕', () => {
  const players = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.equal(neighborPlayer(players, 'b', -1).id, 'a');
  assert.equal(neighborPlayer(players, 'b', 1).id, 'c');
  assert.equal(neighborPlayer(players, 'a', -1).id, 'c');
  assert.equal(neighborPlayer(players, 'c', 1).id, 'a');
});

test('normalizeCups：规范到 1–3，保持旧版兜底', () => {
  assert.equal(normalizeCups(1), 1);
  assert.equal(normalizeCups('2'), 2);
  assert.equal(normalizeCups(3), 3);
  assert.equal(normalizeCups(5), 3);
  assert.equal(normalizeCups('99'), 3);
  assert.equal(normalizeCups(0), 1);
  assert.equal(normalizeCups(-2), 1);
  assert.equal(normalizeCups('abc'), 1);
  assert.equal(normalizeCups('2.9'), 2);
  assert.equal(normalizeCups(undefined), 1);
});
