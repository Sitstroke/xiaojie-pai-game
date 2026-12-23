import { $ } from '../dom.js';

export function initLobbyView({ onSetDecks, onStart, onTransferHost, onReady, onDeal }) {
    $('#numDecksSelect').addEventListener('change', () => {
        onSetDecks(parseInt($('#numDecksSelect').value, 10));
    });
    $('#startGameBtn').addEventListener('click', onStart);
    $('#dealCardBtn').addEventListener('click', onDeal);
    $('#transferHostBtn').addEventListener('click', onTransferHost);
    $('#readyBtn').addEventListener('click', onReady);
}

/** 根据房间状态刷新顶栏、房主面板、准备/发牌按钮。 */
export function renderLobby(room, { isHost, myId }) {
    $('#displayRoomCode').textContent = room.code;

    const playing = room.gameState === 'playing';
    $('#hostBadge').style.display = isHost ? 'inline-flex' : 'none';
    $('#hostPanel').style.display = isHost ? 'block' : 'none';
    $('#dealCardSection').style.display = isHost && playing ? 'block' : 'none';
    $('#readySection').style.display = playing ? 'none' : 'block';

    if (isHost) {
        const select = $('#numDecksSelect');
        const value = String(room.numDecks);
        if (['1', '2', '3'].includes(value)) select.value = value;

        if (playing) {
            const nextPlayer = room.players[room.currentPlayerIndex];
            if (nextPlayer) $('#nextPlayerName').textContent = nextPlayer.username;
        }
    }

    const me = room.players.find((player) => player.id === myId);
    if (me) {
        const readyBtn = $('#readyBtn');
        if (me.isReady) {
            readyBtn.textContent = '取消准备';
            readyBtn.classList.add('ready');
        } else {
            readyBtn.textContent = '准备';
            readyBtn.classList.remove('ready');
        }
    }
}
