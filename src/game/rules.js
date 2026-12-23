/** 每位点数对应的功能说明（前端/日志直接展示，文案与原实现一致）。 */
export const CARD_ACTIONS = Object.freeze({
  A: '命令牌：可以指定任意一人（除小姐以外）代替自己喝酒',
  2: '陪酒员/小姐：成为陪酒员，直到下一个人抽到2为止',
  3: '逛三园：开始游戏"逛三园"',
  4: '照相机：随时可以喊"照相机！"，所有人必须保持静止',
  5: '免死金牌：拥有豁免一切惩罚的权利（仅一次）',
  6: '摸鼻子：随时可以偷偷摸自己鼻子，最后一个发现的人喝酒',
  7: '逢7过/数7：开始玩"逢7过"数字游戏',
  8: '厕所牌/豁免牌：只有抽到8的人才能去洗手间',
  9: '自罚牌：自己喝一杯',
  10: '我是神经病：说"我是神经病"，第一个和你说话的人自罚一杯',
  J: '左边喝：左边的人喝一杯',
  Q: '右边喝：右边的人喝一杯',
  K: '国王牌/定规矩：第一个抽中K的人自罚一杯，然后指定下一个抽中K的人喝的杯数（≤3）',
  小王: '功能待定',
  大王: '功能待定',
});

/** 发牌后自动触发的点数。 */
export const AUTO_USE_RANKS = Object.freeze(['2', '9', 'J', 'Q', 'K']);

/** 牌的使用说明；未知点数回退到与旧版相同的文案。 */
export function getCardAction(rank) {
  return CARD_ACTIONS[rank] || '未知功能';
}

/** 该牌是否发牌后自动使用。 */
export function isAutoUseCard(rank) {
  return AUTO_USE_RANKS.includes(rank);
}

/** 取某玩家在房间玩家数组中的左（-1）或右（+1）邻座。 */
export function neighborPlayer(players, playerId, offset) {
  const index = players.findIndex((player) => player.id === playerId);
  return players[(index + offset + players.length) % players.length];
}

/**
 * 把「下一个 K 需要喝几杯」规范到 1–3。
 * 保留旧版的 parseInt + 1 兜底行为。
 */
export function normalizeCups(value) {
  return Math.min(3, Math.max(1, parseInt(value) || 1));
}
