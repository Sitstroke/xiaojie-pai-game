import { $, showError } from '../dom.js';

/** 用户名输入为空时，使用与旧版相同格式的随机昵称。 */
export function getPlayerName() {
    const value = $('#usernameInput').value.trim();
    return value || `玩家${Math.random().toString(36).slice(2, 8)}`;
}

export function initLoginView({ onCreate, onJoin }) {
    const roomCodeSection = $('#roomCodeInput');
    const roomCodeField = $('#roomCodeInputField');

    $('#createRoomBtn').addEventListener('click', () => {
        onCreate(getPlayerName());
    });

    $('#joinRoomBtn').addEventListener('click', () => {
        roomCodeSection.style.display = 'block';
        roomCodeField.focus();
    });

    $('#confirmJoinBtn').addEventListener('click', () => {
        const roomCode = roomCodeField.value.trim();
        if (roomCode.length !== 4 || !/^\d{4}$/.test(roomCode)) {
            showError('请输入4位数字房间码');
            return;
        }
        onJoin(roomCode, getPlayerName());
    });

    $('#usernameInput').addEventListener('keydown', (event) => {
        if (event.key === 'Enter') $('#createRoomBtn').click();
    });

    roomCodeField.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') $('#confirmJoinBtn').click();
    });
}
