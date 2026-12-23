import { $, el } from '../dom.js';

let cardFadeTimer = null;
let overlayTimer = null;

/** 展示刚发到的一张牌；3 秒后淡出（仍可辨认牌面）。 */
export function showCurrentCard(card, playerName, isMe) {
    const container = $('#currentCardDisplay');
    if (!container) return;

    container.classList.remove('is-dim');
    container.replaceChildren();

    const info = el('div', {
        className: 'card-info',
        text: isMe ? '您抽到了' : `${playerName} 抽到了`,
    });

    const isJoker = card.suit === 'JOKER';
    const display = el('div', {
        className: 'card-display',
        text: isJoker ? card.rank : card.value,
    });
    if (isJoker) display.classList.add('is-joker');
    else if (card.suit === '♥' || card.suit === '♦') display.classList.add('is-red');

    container.append(info, display);

    clearTimeout(cardFadeTimer);
    cardFadeTimer = setTimeout(() => {
        container.classList.add('is-dim');
    }, 3000);
}

/** 使用牌时的全屏动画（1.2 秒后自动隐藏）。 */
export function showCardUseAnimation(data) {
    const overlay = $('#cardUseOverlay');
    if (!overlay) return;

    const { playerName, card, action } = data;
    $('#cardUsePlayer').textContent = `${playerName} 使用了`;
    $('#cardUseCard').textContent = card.suit === 'JOKER' ? card.rank : card.value;
    $('#cardUseAction').textContent = action;

    clearTimeout(overlayTimer);
    overlay.classList.remove('active');
    void overlay.offsetWidth; // 重置 CSS 动画
    overlay.classList.add('active');
    overlay.setAttribute('aria-hidden', 'false');

    overlayTimer = setTimeout(() => {
        overlay.classList.remove('active');
        overlay.setAttribute('aria-hidden', 'true');
    }, 1200);
}
