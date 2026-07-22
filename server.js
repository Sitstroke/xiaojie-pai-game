const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 房间管理
const rooms = new Map();

// 生成4位房间码
function generateRoomCode() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

// 创建标准扑克牌
function createDeck() {
  const suits = ['♠', '♥', '♣', '♦'];
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const deck = [];
  
  // 添加普通牌
  for (let suit of suits) {
    for (let rank of ranks) {
      deck.push({ suit, rank, value: `${rank}${suit}` });
    }
  }
  
  // 添加大小王
  deck.push({ suit: 'JOKER', rank: '小王', value: '小王' });
  deck.push({ suit: 'JOKER', rank: '大王', value: '大王' });
  
  return deck;
}

// 洗牌
function shuffleDeck(deck) {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// 创建多副牌
function createMultiDeck(numDecks) {
  let allCards = [];
  for (let i = 0; i < numDecks; i++) {
    allCards = allCards.concat(createDeck());
  }
  return shuffleDeck(allCards);
}

// Socket连接处理
io.on('connection', (socket) => {
  console.log('用户连接:', socket.id);

  // 创建房间
  socket.on('createRoom', (data) => {
    const { username } = data;
    let roomCode = generateRoomCode();
    
    // 确保房间码唯一
    while (rooms.has(roomCode)) {
      roomCode = generateRoomCode();
    }
    
    const room = {
      code: roomCode,
      host: socket.id,
      players: [{
        id: socket.id,
        username: username || '玩家' + socket.id.substring(0, 6),
        isReady: false,
        cards: [],
        isAdmin: false
      }],
      deck: [],
      usedCards: [],
      numDecks: 1,
      gameState: 'waiting', // waiting, playing, paused
      currentPlayerIndex: 0,
      xiaojie: null, // 当前小姐（2牌持有者）
      adminOverride: null, // 管理员指定的下一张牌
      adminActive: false
    };
    
    rooms.set(roomCode, room);
    socket.join(roomCode);
    socket.emit('roomCreated', { roomCode, isHost: true });
    socket.emit('roomUpdate', room);
    console.log(`房间创建: ${roomCode} by ${username}`);
  });

  // 加入房间
  socket.on('joinRoom', (data) => {
    const { roomCode, username } = data;
    const room = rooms.get(roomCode);
    
    if (!room) {
      socket.emit('error', { message: '房间不存在' });
      return;
    }

    // 检查是否已存在
    const existingPlayer = room.players.find(p => p.id === socket.id);
    if (!existingPlayer) {
      room.players.push({
        id: socket.id,
        username: username || '玩家' + socket.id.substring(0, 6),
        isReady: false,
        cards: [],
        isAdmin: false
      });
    }
    
    socket.join(roomCode);
    socket.emit('roomJoined', { roomCode, isHost: room.host === socket.id });
    io.to(roomCode).emit('roomUpdate', room);
    console.log(`${username} 加入房间: ${roomCode}`);
  });

  // 设置准备状态
  socket.on('toggleReady', (data) => {
    const { roomCode } = data;
    const room = rooms.get(roomCode);
    if (!room) return;
    
    const player = room.players.find(p => p.id === socket.id);
    if (player) {
      player.isReady = !player.isReady;
      io.to(roomCode).emit('roomUpdate', room);
    }
  });

  // 设置牌数
  socket.on('setNumDecks', (data) => {
    const { roomCode, numDecks } = data;
    const room = rooms.get(roomCode);
    if (!room || room.host !== socket.id) return;
    
    room.numDecks = numDecks;
    io.to(roomCode).emit('roomUpdate', room);
  });

  // 开始发牌
  socket.on('startDealing', (data) => {
    const { roomCode } = data;
    const room = rooms.get(roomCode);
    if (!room || room.host !== socket.id) return;
    
    // 检查所有人是否准备
    if (room.players.length < 2) {
      socket.emit('error', { message: '至少需要2人才能开始游戏' });
      return;
    }
    
    const allReady = room.players.every(p => p.isReady);
    if (!allReady) {
      socket.emit('error', { message: '所有人必须准备就绪' });
      return;
    }
    
    // 创建牌堆
    room.deck = createMultiDeck(room.numDecks);
    room.usedCards = [];
    room.gameState = 'playing';
    room.currentPlayerIndex = 0;
    room.xiaojie = null;
    room.adminOverride = null;
    
    // 清空所有玩家的牌
    room.players.forEach(p => p.cards = []);
    
    io.to(roomCode).emit('gameStarted', room);
    io.to(roomCode).emit('roomUpdate', room);
  });

  // 发牌
  socket.on('dealCard', (data) => {
    const { roomCode } = data;
    const room = rooms.get(roomCode);
    if (!room || room.host !== socket.id || room.gameState !== 'playing') return;
    
    if (room.deck.length === 0) {
      // 本轮牌已发完，通知房主选择下一轮设置
      socket.emit('deckEmpty', { roomCode });
      return;
    }
    
    const currentPlayer = room.players[room.currentPlayerIndex];
    if (!currentPlayer) return;
    
    // 检查管理员是否指定了牌
    let card;
    if (room.adminOverride && room.adminActive) {
      // 使用管理员指定的牌
      card = room.adminOverride;
      room.adminOverride = null;
      // 从牌堆中移除这张牌（需要匹配rank和suit）
      const cardIndex = room.deck.findIndex(c => {
        if (card.suit === 'JOKER') {
          return c.suit === 'JOKER' && c.rank === card.rank;
        }
        return c.rank === card.rank && c.suit === card.suit;
      });
      if (cardIndex !== -1) {
        room.deck.splice(cardIndex, 1);
      } else {
        // 如果找不到指定的牌，使用随机牌
        card = room.deck.pop();
      }
    } else {
      // 随机发牌
      card = room.deck.pop();
    }
    
    currentPlayer.cards.push(card);
    
    // 广播发牌信息
    io.to(roomCode).emit('cardDealt', {
      playerId: currentPlayer.id,
      playerName: currentPlayer.username,
      card: card,
      playerIndex: room.currentPlayerIndex
    });
    
    // 检查是否需要自动使用（2、9、J、Q、K）
    const autoUseCards = ['2', '9', 'J', 'Q', 'K'];
    if (autoUseCards.includes(card.rank)) {
      // 延迟一下让发牌动画显示，然后自动使用
      setTimeout(() => {
        handleCardUse(roomCode, currentPlayer.id, card, currentPlayer);
        // 从玩家手牌中移除（如果还在的话）
        const cardInHand = currentPlayer.cards.findIndex(c => 
          c.rank === card.rank && c.suit === card.suit
        );
        if (cardInHand !== -1) {
          currentPlayer.cards.splice(cardInHand, 1);
          room.usedCards.push(card);
          io.to(roomCode).emit('roomUpdate', room);
        }
      }, 2000);
    }
    
    // 移动到下一个玩家
    room.currentPlayerIndex = (room.currentPlayerIndex + 1) % room.players.length;
    io.to(roomCode).emit('roomUpdate', room);
  });

  // 使用牌
  socket.on('useCard', (data) => {
    const { roomCode, cardIndex, targetPlayerId, extraData } = data;
    const room = rooms.get(roomCode);
    if (!room || room.gameState !== 'playing') return;
    
    const player = room.players.find(p => p.id === socket.id);
    if (!player || !player.cards[cardIndex]) return;
    
    const card = player.cards[cardIndex];
    
    // 特殊处理A牌（需要目标玩家）
    if (card.rank === 'A' && targetPlayerId) {
      const targetPlayer = room.players.find(p => p.id === targetPlayerId);
      if (targetPlayer && targetPlayer.id !== room.xiaojie) {
        handleCardUse(roomCode, socket.id, card, player, { targetPlayer });
      } else {
        socket.emit('error', { message: '不能选择小姐或无效目标' });
        return;
      }
    } else if (card.rank === 'A' && !targetPlayerId) {
      socket.emit('error', { message: '请选择目标玩家' });
      return;
    } else {
      handleCardUse(roomCode, socket.id, card, player, { extraData });
    }
    
    // 移除使用的牌
    player.cards.splice(cardIndex, 1);
    room.usedCards.push(card);
    
    io.to(roomCode).emit('roomUpdate', room);
  });

  // 处理牌的使用逻辑
  function handleCardUse(roomCode, socketId, card, player, options = {}) {
    const room = rooms.get(roomCode);
    if (!room) return;
    
    const cardData = {
      playerId: player.id,
      playerName: player.username,
      card: card,
      action: getCardAction(card.rank)
    };
    
    // 特殊处理2牌（小姐牌）
    if (card.rank === '2') {
      room.xiaojie = player.id;
      cardData.xiaojiePlayer = player.username;
    }
    
    // 特殊处理J牌（左边喝）
    if (card.rank === 'J') {
      const playerIndex = room.players.findIndex(p => p.id === player.id);
      const leftPlayer = room.players[(playerIndex - 1 + room.players.length) % room.players.length];
      cardData.targetPlayer = leftPlayer.username;
    }
    
    // 特殊处理Q牌（右边喝）
    if (card.rank === 'Q') {
      const playerIndex = room.players.findIndex(p => p.id === player.id);
      const rightPlayer = room.players[(playerIndex + 1) % room.players.length];
      cardData.targetPlayer = rightPlayer.username;
    }
    
    // 特殊处理A牌（命令牌）
    if (card.rank === 'A' && options.targetPlayer) {
      cardData.targetPlayer = options.targetPlayer.username;
    }
    
    // 特殊处理K牌（国王牌）
    if (card.rank === 'K') {
      if (!room.kingCount) {
        room.kingCount = 1;
        cardData.isFirstKing = true;
      } else {
        room.kingCount++;
        cardData.isFirstKing = false;
        if (options.extraData && options.extraData.cups) {
          cardData.cups = Math.min(3, Math.max(1, parseInt(options.extraData.cups) || 1));
        }
      }
    }
    
    io.to(roomCode).emit('cardUsed', cardData);
  }

  // 获取牌的功能描述
  function getCardAction(rank) {
    const actions = {
      'A': '命令牌：可以指定任意一人（除小姐以外）代替自己喝酒',
      '2': '陪酒员/小姐：成为陪酒员，直到下一个人抽到2为止',
      '3': '逛三园：开始游戏"逛三园"',
      '4': '照相机：随时可以喊"照相机！"，所有人必须保持静止',
      '5': '免死金牌：拥有豁免一切惩罚的权利（仅一次）',
      '6': '摸鼻子：随时可以偷偷摸自己鼻子，最后一个发现的人喝酒',
      '7': '逢7过/数7：开始玩"逢7过"数字游戏',
      '8': '厕所牌/豁免牌：只有抽到8的人才能去洗手间',
      '9': '自罚牌：自己喝一杯',
      '10': '我是神经病：说"我是神经病"，第一个和你说话的人自罚一杯',
      'J': '左边喝：左边的人喝一杯',
      'Q': '右边喝：右边的人喝一杯',
      'K': '国王牌/定规矩：第一个抽中K的人自罚一杯，然后指定下一个抽中K的人喝的杯数（≤3）',
      '小王': '功能待定',
      '大王': '功能待定'
    };
    return actions[rank] || '未知功能';
  }

  // 管理员登录
  socket.on('adminLogin', (data) => {
    const { roomCode, password } = data;
    const room = rooms.get(roomCode);
    if (!room) return;
    
    // 简单密码验证（可以改为更安全的验证）
    if (password === 'admin123') {
      const player = room.players.find(p => p.id === socket.id);
      if (player) {
        player.isAdmin = true;
        room.adminActive = true;
        socket.emit('adminLoggedIn', { success: true });
        io.to(roomCode).emit('roomUpdate', room);
      }
    } else {
      socket.emit('adminLoggedIn', { success: false, message: '密码错误' });
    }
  });

  // 管理员退出
  socket.on('adminLogout', (data) => {
    const { roomCode } = data;
    const room = rooms.get(roomCode);
    if (!room) return;
    
    const player = room.players.find(p => p.id === socket.id);
    if (player && player.isAdmin) {
      player.isAdmin = false;
      room.adminActive = false;
      room.adminOverride = null;
      socket.emit('adminLoggedOut', { success: true });
      io.to(roomCode).emit('roomUpdate', room);
    }
  });

  // 管理员指定牌
  socket.on('adminSetCard', (data) => {
    const { roomCode, card } = data;
    const room = rooms.get(roomCode);
    if (!room) return;
    
    const player = room.players.find(p => p.id === socket.id);
    if (!player || !player.isAdmin) return;
    
    // 如果指定了牌，检查是否在剩余牌堆中
    if (card) {
      const cardExists = room.deck.some(c => {
        if (card.suit === 'JOKER') {
          return c.suit === 'JOKER' && c.rank === card.rank;
        }
        return c.rank === card.rank && c.suit === card.suit;
      });
      
      if (!cardExists) {
        socket.emit('error', { message: '指定的牌不在剩余牌堆中' });
        return;
      }
    }
    
    room.adminOverride = card;
    if (card) {
      io.to(roomCode).emit('adminCardSet', { card, adminName: player.username });
    } else {
      io.to(roomCode).emit('adminCardSet', { card: null, adminName: player.username });
    }
  });

  // 转让房主
  socket.on('transferHost', (data) => {
    const { roomCode, targetPlayerId } = data;
    const room = rooms.get(roomCode);
    if (!room) return;

    // 只有当前房主可以转让
    if (room.host !== socket.id) return;

    const targetPlayer = room.players.find(p => p.id === targetPlayerId);
    const fromPlayer = room.players.find(p => p.id === socket.id);
    if (!targetPlayer || !fromPlayer) return;

    room.host = targetPlayer.id;
    io.to(roomCode).emit('hostTransferred', { from: fromPlayer.username, to: targetPlayer.username });
    io.to(roomCode).emit('roomUpdate', room);
  });

  // 开启下一轮
  socket.on('startNextRound', (data) => {
    const { roomCode, numDecks } = data;
    const room = rooms.get(roomCode);
    if (!room || room.host !== socket.id) return;

    const decks = Math.min(3, Math.max(1, parseInt(numDecks) || room.numDecks || 1));
    room.numDecks = decks;

    room.deck = createMultiDeck(room.numDecks);
    room.usedCards = [];
    room.gameState = 'playing';
    room.currentPlayerIndex = 0;
    room.xiaojie = null;
    room.adminOverride = null;
    room.kingCount = 0;

    // 清空所有玩家的牌
    room.players.forEach(p => (p.cards = []));

    io.to(roomCode).emit('nextRoundStarted', room);
    io.to(roomCode).emit('roomUpdate', room);
  });

  // 断开连接
  socket.on('disconnect', () => {
    console.log('用户断开:', socket.id);
    
    // 从所有房间中移除该玩家
    for (let [roomCode, room] of rooms.entries()) {
      const playerIndex = room.players.findIndex(p => p.id === socket.id);
      if (playerIndex !== -1) {
        room.players.splice(playerIndex, 1);
        
        // 如果是房主，转移房主权限
        if (room.host === socket.id && room.players.length > 0) {
          room.host = room.players[0].id;
        }
        
        // 如果房间为空，删除房间
        if (room.players.length === 0) {
          rooms.delete(roomCode);
        } else {
          io.to(roomCode).emit('roomUpdate', room);
        }
        break;
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});

