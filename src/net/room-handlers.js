/**
 * Socket.IO 事件适配层：解析 payload、调用 Room、按旧版顺序广播。
 * 玩法判断全部在 Room / rules 内，这里不重复规则。
 */
export function registerRoomHandlers(io, socket, { store, autoUseDelayMs, adminPassword }) {
  const emitRoomUpdate = (room) => {
    io.to(room.code).emit('roomUpdate', room.getSnapshot());
  };

  socket.on('createRoom', (data = {}) => {
    const { username } = data || {};
    const room = store.createRoom(socket.id, username);
    const roomCode = room.code;

    socket.join(roomCode);
    socket.emit('roomCreated', { roomCode, isHost: true });
    socket.emit('roomUpdate', room.getSnapshot());
    console.log(`房间创建: ${roomCode} by ${username}`);
  });

  socket.on('joinRoom', (data = {}) => {
    const { roomCode, username } = data || {};
    const room = store.get(roomCode);
    if (!room) {
      socket.emit('error', { message: '房间不存在' });
      return;
    }

    room.addPlayer(socket.id, username);
    socket.join(roomCode);
    socket.emit('roomJoined', { roomCode, isHost: room.host === socket.id });
    emitRoomUpdate(room);
    console.log(`${username} 加入房间: ${roomCode}`);
  });

  socket.on('toggleReady', (data = {}) => {
    const { roomCode } = data || {};
    const room = store.get(roomCode);
    if (!room) return;

    if (room.toggleReady(socket.id)) emitRoomUpdate(room);
  });

  socket.on('setNumDecks', (data = {}) => {
    const { roomCode, numDecks } = data || {};
    const room = store.get(roomCode);
    if (!room) return;

    const result = room.setNumDecks(socket.id, numDecks);
    if (result.ok) emitRoomUpdate(room);
  });

  socket.on('startDealing', (data = {}) => {
    const { roomCode } = data || {};
    const room = store.get(roomCode);
    if (!room) return;

    const result = room.startDealing(socket.id);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }
    if (!result.ok) return;

    io.to(roomCode).emit('gameStarted', room.getSnapshot());
    emitRoomUpdate(room);
  });

  socket.on('dealCard', (data = {}) => {
    const { roomCode } = data || {};
    const room = store.get(roomCode);
    if (!room) return;

    const result = room.dealCard(socket.id);
    if (result.deckEmpty) {
      socket.emit('deckEmpty', { roomCode });
      return;
    }
    if (!result.ok) return;

    io.to(roomCode).emit('cardDealt', result.dealt);

    if (result.autoUse) {
      const { player, card } = result;
      setTimeout(() => {
        // 旧版 handleCardUse 会先查 rooms；房间已删除时不再触发效果。
        if (store.get(roomCode) !== room) return;
        const outcome = room.applyAutoUse(player, card);
        io.to(roomCode).emit('cardUsed', outcome.cardData);
        if (outcome.roomUpdated) {
          io.to(roomCode).emit('roomUpdate', room.getSnapshot());
        }
      }, autoUseDelayMs);
    }

    emitRoomUpdate(room);
  });

  socket.on('useCard', (data = {}) => {
    const { roomCode, cardIndex, targetPlayerId, extraData } = data || {};
    const room = store.get(roomCode);
    if (!room) return;

    const result = room.useCard(socket.id, cardIndex, { targetPlayerId, extraData });
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }
    if (!result.ok) return;

    io.to(roomCode).emit('cardUsed', result.cardData);
    emitRoomUpdate(room);
  });

  socket.on('adminLogin', (data = {}) => {
    const { roomCode, password } = data || {};
    const room = store.get(roomCode);
    if (!room) return;

    if (password !== adminPassword) {
      socket.emit('adminLoggedIn', { success: false, message: '密码错误' });
      return;
    }
    if (!room.grantAdmin(socket.id)) return;

    socket.emit('adminLoggedIn', { success: true });
    emitRoomUpdate(room);
  });

  socket.on('adminLogout', (data = {}) => {
    const { roomCode } = data || {};
    const room = store.get(roomCode);
    if (!room) return;

    if (!room.logoutAdmin(socket.id)) return;
    socket.emit('adminLoggedOut', { success: true });
    emitRoomUpdate(room);
  });

  socket.on('adminSetCard', (data = {}) => {
    const { roomCode, card } = data || {};
    const room = store.get(roomCode);
    if (!room) return;

    const result = room.setAdminCard(socket.id, card);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }
    if (!result.ok) return;

    io.to(roomCode).emit('adminCardSet', {
      card: result.card || null,
      adminName: result.adminName,
    });
  });

  socket.on('transferHost', (data = {}) => {
    const { roomCode, targetPlayerId } = data || {};
    const room = store.get(roomCode);
    if (!room) return;

    const result = room.transferHost(socket.id, targetPlayerId);
    if (!result.ok) return;

    io.to(roomCode).emit('hostTransferred', { from: result.from, to: result.to });
    emitRoomUpdate(room);
  });

  socket.on('startNextRound', (data = {}) => {
    const { roomCode, numDecks } = data || {};
    const room = store.get(roomCode);
    if (!room) return;

    const result = room.startNextRound(socket.id, numDecks);
    if (!result.ok) return;

    io.to(roomCode).emit('nextRoundStarted', room.getSnapshot());
    emitRoomUpdate(room);
  });

  socket.on('disconnect', () => {
    console.log('用户断开:', socket.id);
    const removed = store.removePlayerFromFirstRoom(socket.id);
    if (removed && !removed.deleted) emitRoomUpdate(removed.room);
  });
}
