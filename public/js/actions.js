import { socket } from './socket.js';
import { state } from './state.js';

/** 所有用户动作到 Socket.IO 事件的唯一出口。 */
export const actions = {
    createRoom(username) {
        socket.emit('createRoom', { username });
    },

    joinRoom(roomCode, username) {
        socket.emit('joinRoom', { roomCode, username });
    },

    toggleReady() {
        if (!state.roomCode) return;
        socket.emit('toggleReady', { roomCode: state.roomCode });
    },

    setNumDecks(numDecks) {
        if (!state.roomCode || !state.isHost) return;
        socket.emit('setNumDecks', { roomCode: state.roomCode, numDecks });
    },

    startDealing() {
        if (!state.roomCode || !state.isHost) return;
        socket.emit('startDealing', { roomCode: state.roomCode });
    },

    dealCard() {
        if (!state.roomCode || !state.isHost) return;
        socket.emit('dealCard', { roomCode: state.roomCode });
    },

    useCard(cardIndex, extra = {}) {
        if (!state.roomCode) return;
        socket.emit('useCard', { roomCode: state.roomCode, cardIndex, ...extra });
    },

    adminLogin(password) {
        socket.emit('adminLogin', { roomCode: state.roomCode, password });
    },

    adminLogout() {
        socket.emit('adminLogout', { roomCode: state.roomCode });
    },

    adminSetCard(card) {
        socket.emit('adminSetCard', { roomCode: state.roomCode, card });
    },

    transferHost(targetPlayerId) {
        if (!state.roomCode || !state.room || !state.isHost) return;
        socket.emit('transferHost', { roomCode: state.roomCode, targetPlayerId });
    },

    startNextRound(numDecks) {
        socket.emit('startNextRound', { roomCode: state.roomCode, numDecks });
    },
};
