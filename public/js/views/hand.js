import { $, el } from '../dom.js';
import { createJokerImage, isJoker, jokerToneClass } from '../jokers.js';

const AUTO_USE_RANKS = new Set(['2', '9', 'J', 'Q', 'K']);

/** 渲染自己的手牌：自动牌不可点击，其余点击触发 onUse(index)。 */
export function renderHand(cards, { onUse }) {
    const container = $('#myCards');
    const emptyHint = $('#emptyHandHint');
    const hand = cards || [];

    const fragment = document.createDocumentFragment();

    hand.forEach((card, index) => {
        const joker = isJoker(card);
        const isRed = card.suit === '♥' || card.suit === '♦';
        const auto = AUTO_USE_RANKS.has(card.rank);

        const cardNode = el('button', {
            className: 'playing-card',
            attrs: { type: 'button' },
        });

        if (joker) {
            cardNode.classList.add('is-joker', jokerToneClass(card));
        } else {
            cardNode.classList.add(isRed ? 'is-red' : 'is-black');
        }

        const top = el('span', { className: 'pc-top' });
        top.append(el('span', { className: 'pc-rank', text: card.rank }));
        if (!joker) top.append(el('span', { className: 'pc-suit', text: card.suit }));
        cardNode.append(top);

        if (joker) {
            const artFrame = el('span', { className: 'joker-art-frame' });
            artFrame.append(createJokerImage(card, 'joker-art'));
            cardNode.append(artFrame);
        } else {
            cardNode.append(
                el('span', { className: 'pc-center', text: card.suit }),
                el('span', { className: 'pc-bottom', text: card.value }),
            );
        }

        if (auto) {
            cardNode.disabled = true;
            cardNode.classList.add('is-auto');
            cardNode.setAttribute('aria-label', `${card.value}，自动使用`);
            cardNode.append(el('span', { className: 'pc-auto-badge', text: '自动' }));
        } else {
            cardNode.setAttribute('aria-label', `${card.value}，点击使用`);
            cardNode.addEventListener('click', () => onUse(index));
        }

        fragment.append(cardNode);
    });

    container.replaceChildren(fragment);
    emptyHint.hidden = hand.length > 0;
}
