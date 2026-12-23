import { $, el } from '../dom.js';

const CROWN_ICON = `
<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
    <path d="M4 8.5 8 12l4-6 4 6 4-3.5-1.5 9h-13L4 8.5Z" fill="currentColor"/>
    <path d="M6 19.5h12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
</svg>`;

function crownIcon() {
    const icon = el('span', { className: 'player-crown', title: '房主' });
    icon.innerHTML = CROWN_ICON;
    return icon;
}

/** 渲染玩家列表（身份、准备状态、当前行动玩家与仅自己可见的管理员标记）。 */
export function renderPlayers(room, { myId, isAdmin }) {
    const list = $('#playersList');
    $('#playerCount').textContent = String(room.players.length);

    const fragment = document.createDocumentFragment();
    room.players.forEach((player, index) => {
        const consideredReady = player.isReady || room.gameState === 'playing';
        const isSelf = player.id === myId;
        const isTurn = room.gameState === 'playing' && index === room.currentPlayerIndex;

        const item = el('li', { className: 'player-item' });
        if (consideredReady) item.classList.add('is-ready');
        if (isSelf) item.classList.add('is-self');
        if (isTurn) item.classList.add('is-turn');

        const name = el('span', { className: 'player-name' });
        name.append(el('span', { text: player.username }));
        if (player.id === room.host) name.append(crownIcon());
        if (player.isAdmin && isAdmin && isSelf) {
            name.append(el('span', { className: 'player-flag', text: '管理员' }));
        }

        const status = el('span', {
            className: `player-status ${consideredReady ? 'status-ready' : 'status-waiting'}`,
            text: consideredReady ? '已准备' : '等待中',
        });

        item.append(name, status);
        fragment.append(item);
    });

    list.replaceChildren(fragment);
}
