import { $, el } from '../dom.js';

const RANK_ORDER = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', '小王', '大王'];

/** 重新渲染时保留已展开的点数，避免每张牌发出后全部收回。 */
const openRanks = new Set();

export function initDeckSidebar() {
    const sidebar = $('#deckSidebar');
    const toggle = $('#deckSidebarToggle');

    const sync = () => {
        toggle.setAttribute('aria-expanded', String(!sidebar.classList.contains('collapsed')));
    };

    toggle.addEventListener('click', () => {
        sidebar.classList.toggle('collapsed');
        sync();
    });

    sync();
}

/** 按点数分组展示剩余牌，并可按花色展开明细。 */
export function renderDeck(room) {
    const list = $('#deckStatsList');
    const deck = room?.deck || [];

    const byRank = new Map();
    for (const card of deck) {
        if (!byRank.has(card.rank)) byRank.set(card.rank, []);
        byRank.get(card.rank).push(card);
    }

    const fragment = document.createDocumentFragment();

    for (const rank of RANK_ORDER) {
        const cards = byRank.get(rank);
        if (!cards || cards.length === 0) continue;

        const details = el('details', { className: 'deck-rank' });
        details.open = openRanks.has(rank);
        details.addEventListener('toggle', () => {
            if (details.open) openRanks.add(rank);
            else openRanks.delete(rank);
        });

        const summary = el('summary');
        summary.append(
            el('span', { className: 'rank-label', text: rank }),
            el('span', { className: 'rank-count', text: String(cards.length) }),
        );
        details.append(summary);

        const suits = new Map();
        for (const card of cards) {
            const key = card.suit === 'JOKER' ? card.rank : card.suit;
            suits.set(key, (suits.get(key) || 0) + 1);
        }

        const suitList = el('div', { className: 'deck-suit-list' });
        for (const [suitKey, count] of suits.entries()) {
            suitList.append(
                el('div', { className: 'deck-suit-item' }, [
                    el('span', { className: 'suit-label', text: suitKey }),
                    el('span', { className: 'deck-suit-count', text: String(count) }),
                ]),
            );
        }
        details.append(suitList);
        fragment.append(details);
    }

    if (fragment.childNodes.length === 0) {
        fragment.append(el('p', { className: 'deck-empty', text: '牌堆已发完' }));
    }

    list.replaceChildren(fragment);
}
