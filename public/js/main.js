import { socket } from './socket.js';
import { state } from './state.js';
import { $, showError } from './dom.js';
import { actions } from './actions.js';
import { initLoginView } from './views/login.js';
import { initLobbyView, renderLobby } from './views/lobby.js';
import { renderPlayers } from './views/players.js';
import { initDeckSidebar, renderDeck } from './views/deck.js';
import { renderHand } from './views/hand.js';
import { createLogView } from './views/log.js';
import { closeAdminModal, initAdminView, openAdminModal, setAdminUi } from './views/admin.js';
import { initChoiceDialogs, openChoice } from './views/dialogs.js';
import { showCardUseAnimation, showCurrentCard } from './views/card-anim.js';

const logView = createLogView();

state.myId = socket.id || null;

/* ============ 渲染 ============ */

function showGamePage() {
    $('#loginPage').classList.remove('active');
    $('#gamePage').classList.add('active');
}

function getMyPlayer() {
    return state.room?.players.find((player) => player.id === state.myId);
}

function renderRoom(room) {
    state.room = room;
    state.myId = socket.id || state.myId;
    state.isHost = room.host === state.myId;

    renderLobby(room, { isHost: state.isHost, myId: state.myId });
    renderPlayers(room, { myId: state.myId, isAdmin: state.isAdmin });
    renderDeck(room);

    const me = room.players.find((player) => player.id === state.myId);
    renderHand(me ? me.cards : [], { onUse: handleUseCard });
}

/* ============ 手牌使用与各类选择弹窗 ============ */

async function handleUseCard(cardIndex) {
    if (!state.roomCode || !state.room) return;

    const myPlayer = getMyPlayer();
    if (!myPlayer || !myPlayer.cards[cardIndex]) return;
    const card = myPlayer.cards[cardIndex];

    if (card.rank === 'A') {
        await chooseTargetPlayer(cardIndex);
        return;
    }

    if (card.rank === 'K' && state.room.kingCount > 0) {
        await chooseKingCups(cardIndex);
        return;
    }

    actions.useCard(cardIndex);
}

async function chooseTargetPlayer(cardIndex) {
    if (!state.room) return;

    const xiaojieId = state.room.xiaojie;
    const availablePlayers = state.room.players.filter(
        (player) => player.id !== state.myId && player.id !== xiaojieId,
    );
    if (availablePlayers.length === 0) {
        showError('没有可选择的玩家（不能选择小姐）');
        return;
    }

    const selected = await openChoice({
        title: '选择目标玩家',
        description: '请选择目标玩家（不能选择小姐）',
        options: availablePlayers.map((player) => ({
            label: player.username,
            value: player.id,
        })),
        confirmLabel: '确定',
    });

    if (selected === null || selected === undefined) return;
    actions.useCard(cardIndex, { targetPlayerId: selected });
}

async function chooseKingCups(cardIndex) {
    const selected = await openChoice({
        title: 'K 牌杯数',
        description: '请输入下一个抽中 K 的人需要喝的杯数（1-3）',
        options: [1, 2, 3].map((value) => ({ label: `${value} 杯`, value })),
        defaultValue: 1,
        confirmLabel: '确定',
    });

    if (selected === null || selected === undefined) return;
    actions.useCard(cardIndex, { extraData: { cups: parseInt(selected, 10) } });
}

async function handleTransferHost() {
    if (!state.roomCode || !state.room || !state.isHost) return;

    const others = state.room.players.filter((player) => player.id !== state.myId);
    if (others.length === 0) {
        showError('没有可转让的玩家');
        return;
    }

    const selected = await openChoice({
        title: '转让房主',
        description: '请选择新的房主',
        options: others.map((player) => ({ label: player.username, value: player.id })),
        confirmLabel: '确定',
    });

    if (selected === null || selected === undefined) return;
    actions.transferHost(selected);
}

async function handleDeckEmpty(data) {
    if (!state.isHost || data.roomCode !== state.roomCode) return;

    const selected = await openChoice({
        title: '下一轮牌数',
        description: '本轮牌已发完，请选择下一轮使用的牌副数（1-3）',
        options: [1, 2, 3].map((value) => ({ label: `${value} 副牌`, value })),
        defaultValue: Number(state.room?.numDecks) || 1,
        confirmLabel: '开始下一轮',
    });

    if (selected === null || selected === undefined) return;
    actions.startNextRound(parseInt(selected, 10));
}

/* ============ 初始化视图 ============ */

initChoiceDialogs();

initLoginView({
    onCreate: (username) => actions.createRoom(username),
    onJoin: (roomCode, username) => actions.joinRoom(roomCode, username),
});

initLobbyView({
    onSetDecks: (numDecks) => actions.setNumDecks(numDecks),
    onStart: () => actions.startDealing(),
    onTransferHost: () => handleTransferHost(),
    onReady: () => actions.toggleReady(),
    onDeal: () => actions.dealCard(),
});

initDeckSidebar();

initAdminView({
    onLoginClick: () => openAdminModal(),
    onCancelLogin: () => closeAdminModal(),
    onConfirmLogin: (password) => {
        actions.adminLogin(password);
        closeAdminModal();
    },
    onLogout: () => actions.adminLogout(),
    onSetCard: (card) => actions.adminSetCard(card),
});

/* ============ Socket 事件 ============ */

socket.on('connect', () => {
    state.myId = socket.id;
});

socket.on('roomCreated', (data) => {
    state.roomCode = data.roomCode;
    state.isHost = data.isHost;
    showGamePage();
    $('#displayRoomCode').textContent = state.roomCode;
    logView.addMessage(`房间创建成功！房间码：${state.roomCode}`, 'system');
});

socket.on('roomJoined', (data) => {
    state.roomCode = data.roomCode;
    state.isHost = data.isHost;
    showGamePage();
    $('#displayRoomCode').textContent = state.roomCode;
    logView.addMessage('成功加入房间！', 'system');
});

socket.on('roomUpdate', (room) => {
    renderRoom(room);
});

socket.on('gameStarted', (room) => {
    logView.addMessage('游戏开始！', 'system');
    renderRoom(room);
});

socket.on('cardDealt', (data) => {
    const { playerId, playerName, card } = data;
    const isMe = playerId === state.myId;
    showCurrentCard(card, playerName, isMe);
    logView.addMessage(
        isMe ? `您抽到了：${card.value}` : `${playerName} 抽到了：${card.value}`,
        'card-action',
    );
});

socket.on('cardUsed', (data) => {
    const { playerName, card, action, xiaojiePlayer, targetPlayer, isFirstKing, cups } = data;
    let message = `${playerName} 使用了 ${card.value}：${action}`;

    if (xiaojiePlayer) {
        message += `（${xiaojiePlayer} 成为陪酒员）`;
    }

    if (targetPlayer) {
        if (card.rank === 'A') {
            message += `（指定 ${targetPlayer} 代替喝酒）`;
        } else if (card.rank === 'J' || card.rank === 'Q') {
            message += `（${targetPlayer} 喝一杯）`;
        }
    }

    if (card.rank === 'K') {
        if (isFirstKing) {
            message += '（第一个K，自罚一杯）';
        } else if (cups) {
            message += `（需要喝 ${cups} 杯）`;
        }
    }

    logView.addMessage(message, 'card-action');
    showCardUseAnimation(data);
});

socket.on('deckEmpty', (data) => {
    handleDeckEmpty(data);
});

socket.on('nextRoundStarted', (room) => {
    logView.clear();
    logView.addMessage('下一轮开始！', 'system');
    renderRoom(room);
});

socket.on('hostTransferred', (data) => {
    logView.addMessage(`房主已由 ${data.from} 转让给 ${data.to}`, 'system');
});

socket.on('adminLoggedIn', (data) => {
    if (data.success) {
        state.isAdmin = true;
        setAdminUi(true);
        logView.addMessage('管理员登录成功', 'system');
    } else {
        showError(data.message || '登录失败');
    }
});

socket.on('adminLoggedOut', (data) => {
    if (data.success) {
        state.isAdmin = false;
        setAdminUi(false);
        logView.addMessage('已退出管理员', 'system');
    }
});

socket.on('adminCardSet', (data) => {
    // 管理员操作对普通玩家完全隐藏
    if (!state.isAdmin) return;
    if (data.card) {
        logView.addMessage(`已指定下一张牌：${data.card.value}`, 'system');
    } else {
        logView.addMessage('已取消指定牌，恢复系统随机', 'system');
    }
});

socket.on('error', (data) => {
    showError(data.message);
});
