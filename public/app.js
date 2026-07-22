const socket = io();

let currentRoomCode = null;
let isHost = false;
let isAdmin = false;
let currentRoom = null;
let myPlayerId = socket.id;

// DOM元素
const loginPage = document.getElementById('loginPage');
const gamePage = document.getElementById('gamePage');
const usernameInput = document.getElementById('usernameInput');
const createRoomBtn = document.getElementById('createRoomBtn');
const joinRoomBtn = document.getElementById('joinRoomBtn');
const roomCodeInput = document.getElementById('roomCodeInput');
const roomCodeInputField = document.getElementById('roomCodeInputField');
const confirmJoinBtn = document.getElementById('confirmJoinBtn');
const errorMessage = document.getElementById('errorMessage');
const displayRoomCode = document.getElementById('displayRoomCode');
const hostBadge = document.getElementById('hostBadge');
const hostPanel = document.getElementById('hostPanel');
const playersList = document.getElementById('playersList');
const playerCount = document.getElementById('playerCount');
const numDecksSelect = document.getElementById('numDecksSelect');
const startGameBtn = document.getElementById('startGameBtn');
const readyBtn = document.getElementById('readyBtn');
const readySection = document.getElementById('readySection');
const gameArea = document.getElementById('gameArea');
const myCards = document.getElementById('myCards');
const dealCardBtn = document.getElementById('dealCardBtn');
const dealCardSection = document.getElementById('dealCardSection');
const nextPlayerName = document.getElementById('nextPlayerName');
const messageList = document.getElementById('messageList');
const adminLoginBtn = document.getElementById('adminLoginBtn');
const adminPanel = document.getElementById('adminPanel');
const adminLogoutBtn = document.getElementById('adminLogoutBtn');
const adminControlPanel = document.getElementById('adminControlPanel');
const adminCardSelect = document.getElementById('adminCardSelect');
const setCardBtn = document.getElementById('setCardBtn');
const adminModal = document.getElementById('adminModal');
const adminPassword = document.getElementById('adminPassword');
const confirmAdminBtn = document.getElementById('confirmAdminBtn');
const cancelAdminBtn = document.getElementById('cancelAdminBtn');
const currentCardDisplay = document.getElementById('currentCardDisplay');
const deckSidebar = document.getElementById('deckSidebar');
const deckSidebarToggle = document.getElementById('deckSidebarToggle');
const deckStatsList = document.getElementById('deckStatsList');
const cardUseOverlay = document.getElementById('cardUseOverlay');
const cardUsePlayer = document.getElementById('cardUsePlayer');
const cardUseCard = document.getElementById('cardUseCard');
const cardUseAction = document.getElementById('cardUseAction');
const transferHostBtn = document.getElementById('transferHostBtn');

// 创建标准牌组选项（用于管理员选择）
function createCardOptions() {
    const suits = ['♠', '♥', '♣', '♦'];
    const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const options = ['<option value="">系统随机</option>'];
    
    for (let rank of ranks) {
        for (let suit of suits) {
            options.push(`<option value='${JSON.stringify({rank, suit, value: rank+suit})}'>${rank}${suit}</option>`);
        }
    }
    options.push('<option value=\'{"rank":"小王","suit":"JOKER","value":"小王"}\'>小王</option>');
    options.push('<option value=\'{"rank":"大王","suit":"JOKER","value":"大王"}\'>大王</option>');
    
    adminCardSelect.innerHTML = options.join('');
}

createCardOptions();

// 创建房间
createRoomBtn.addEventListener('click', () => {
    const username = usernameInput.value.trim() || '玩家' + Math.random().toString(36).substr(2, 6);
    socket.emit('createRoom', { username });
});

// 加入房间
joinRoomBtn.addEventListener('click', () => {
    roomCodeInput.style.display = 'block';
});

confirmJoinBtn.addEventListener('click', () => {
    const roomCode = roomCodeInputField.value.trim();
    const username = usernameInput.value.trim() || '玩家' + Math.random().toString(36).substr(2, 6);
    
    if (roomCode.length !== 4 || !/^\d{4}$/.test(roomCode)) {
        showError('请输入4位数字房间码');
        return;
    }
    
    socket.emit('joinRoom', { roomCode, username });
});

// 准备/取消准备
readyBtn.addEventListener('click', () => {
    if (!currentRoomCode) return;
    socket.emit('toggleReady', { roomCode: currentRoomCode });
});

// 设置牌数
numDecksSelect.addEventListener('change', () => {
    if (!currentRoomCode || !isHost) return;
    socket.emit('setNumDecks', { 
        roomCode: currentRoomCode, 
        numDecks: parseInt(numDecksSelect.value) 
    });
});

// 开始发牌
startGameBtn.addEventListener('click', () => {
    if (!currentRoomCode || !isHost) return;
    socket.emit('startDealing', { roomCode: currentRoomCode });
});

// 发牌
dealCardBtn.addEventListener('click', () => {
    if (!currentRoomCode || !isHost) return;
    socket.emit('dealCard', { roomCode: currentRoomCode });
});

// 转让房主
transferHostBtn.addEventListener('click', () => {
    if (!currentRoomCode || !currentRoom || !isHost) return;
    const others = currentRoom.players.filter(p => p.id !== myPlayerId);
    if (others.length === 0) {
        showError('没有可转让的玩家');
        return;
    }
    const names = others.map(p => p.username).join('、');
    const selected = prompt(`请选择新的房主：\n${names}`, others[0].username);
    if (!selected) return;
    const target = others.find(p => p.username === selected);
    if (!target) {
        showError('未找到该玩家');
        return;
    }
    socket.emit('transferHost', { roomCode: currentRoomCode, targetPlayerId: target.id });
});

// 侧边栏折叠切换
deckSidebarToggle.addEventListener('click', () => {
    deckSidebar.classList.toggle('collapsed');
});

// 管理员登录
adminLoginBtn.addEventListener('click', () => {
    adminModal.classList.add('active');
    adminPassword.focus();
});

confirmAdminBtn.addEventListener('click', () => {
    const password = adminPassword.value.trim();
    if (!password) {
        showError('请输入密码');
        return;
    }
    socket.emit('adminLogin', { roomCode: currentRoomCode, password });
    adminModal.classList.remove('active');
    adminPassword.value = '';
});

cancelAdminBtn.addEventListener('click', () => {
    adminModal.classList.remove('active');
    adminPassword.value = '';
});

// 管理员退出
adminLogoutBtn.addEventListener('click', () => {
    socket.emit('adminLogout', { roomCode: currentRoomCode });
});

// 管理员设置牌
setCardBtn.addEventListener('click', () => {
    const cardValue = adminCardSelect.value;
    if (!cardValue) {
        socket.emit('adminSetCard', { roomCode: currentRoomCode, card: null });
        addMessage('已取消指定牌，恢复系统随机', 'system');
        return;
    }
    
    try {
        const card = JSON.parse(cardValue);
        socket.emit('adminSetCard', { roomCode: currentRoomCode, card });
        addMessage(`已指定下一张牌：${card.value}`, 'system');
    } catch (e) {
        showError('设置失败');
    }
});

// Socket事件监听
socket.on('roomCreated', (data) => {
    currentRoomCode = data.roomCode;
    isHost = data.isHost;
    showGamePage();
    displayRoomCode.textContent = currentRoomCode;
    addMessage(`房间创建成功！房间码：${currentRoomCode}`, 'system');
});

socket.on('roomJoined', (data) => {
    currentRoomCode = data.roomCode;
    isHost = data.isHost;
    showGamePage();
    displayRoomCode.textContent = currentRoomCode;
    addMessage('成功加入房间！', 'system');
});

socket.on('roomUpdate', (room) => {
    currentRoom = room;
    myPlayerId = socket.id;
    // 房主身份根据最新房间信息实时更新
    isHost = room.host === myPlayerId;
    updateRoomDisplay(room);
});

socket.on('gameStarted', (room) => {
    addMessage('游戏开始！', 'system');
    gameArea.style.display = 'block';
    readySection.style.display = 'none';
    updateRoomDisplay(room);
});

socket.on('cardDealt', (data) => {
    const { playerId, playerName, card, playerIndex } = data;
    const isMe = playerId === myPlayerId;
    
    // 显示当前发牌
    showCurrentCard(card, playerName, isMe);
    
    if (isMe) {
        addMessage(`您抽到了：${card.value}`, 'card-action');
    } else {
        addMessage(`${playerName} 抽到了：${card.value}`, 'card-action');
    }
    
    // 更新下一个发牌玩家
    if (isHost && currentRoom) {
        const nextPlayer = currentRoom.players[currentRoom.currentPlayerIndex];
        if (nextPlayer) {
            nextPlayerName.textContent = nextPlayer.username;
        }
    }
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
        } else if (card.rank === 'J') {
            message += `（${targetPlayer} 喝一杯）`;
        } else if (card.rank === 'Q') {
            message += `（${targetPlayer} 喝一杯）`;
        }
    }
    
    if (card.rank === 'K') {
        if (isFirstKing) {
            message += `（第一个K，自罚一杯）`;
        } else if (cups) {
            message += `（需要喝 ${cups} 杯）`;
        }
    }
    
    addMessage(message, 'card-action');
    showCardUseAnimation(data);
});

// 牌堆用完，提示房主选择下一轮牌副数
socket.on('deckEmpty', (data) => {
    if (!isHost || data.roomCode !== currentRoomCode) return;
    const input = prompt('本轮牌已发完，请选择下一轮使用的牌副数（1-3）：', String(currentRoom?.numDecks || 1));
    if (!input) return;
    if (!/^[1-3]$/.test(input)) {
        showError('请输入1-3之间的数字');
        return;
    }
    socket.emit('startNextRound', { roomCode: currentRoomCode, numDecks: parseInt(input) });
});

// 下一轮开始
socket.on('nextRoundStarted', (room) => {
    currentRoom = room;
    // 清空日志，从新一轮开始重新记录
    messageList.innerHTML = '';
    addMessage('下一轮开始！', 'system');
    gameArea.style.display = 'block';
    readySection.style.display = 'none';
    updateRoomDisplay(room);
});

// 房主转让通知
socket.on('hostTransferred', (data) => {
    addMessage(`房主已由 ${data.from} 转让给 ${data.to}`, 'system');
});

socket.on('adminLoggedIn', (data) => {
    if (data.success) {
        isAdmin = true;
        adminLoginBtn.style.display = 'none';
        adminPanel.style.display = 'flex';
        adminControlPanel.style.display = 'block';
        // 只提示管理员自己，其他玩家不会看到任何管理员相关提示
        addMessage('管理员登录成功', 'system');
    } else {
        showError(data.message || '登录失败');
    }
});

socket.on('adminLoggedOut', (data) => {
    if (data.success) {
        isAdmin = false;
        adminLoginBtn.style.display = 'block';
        adminPanel.style.display = 'none';
        adminControlPanel.style.display = 'none';
        addMessage('已退出管理员', 'system');
    }
});

socket.on('adminCardSet', (data) => {
    // 管理员的具体操作对普通玩家完全隐藏，只对管理员本人显示提示
    if (!isAdmin) return;
    if (data.card) {
        addMessage(`已指定下一张牌：${data.card.value}`, 'system');
    } else {
        addMessage('已取消指定牌，恢复系统随机', 'system');
    }
});

socket.on('error', (data) => {
    showError(data.message);
});

// 更新房间显示
function updateRoomDisplay(room) {
    if (!room) return;
    
    // 更新玩家列表
    playerCount.textContent = room.players.length;
    playersList.innerHTML = '';
    
    room.players.forEach((player, index) => {
        const playerItem = document.createElement('div');
        playerItem.className = 'player-item';
        
        if (player.id === myPlayerId) {
            playerItem.classList.add('current');
        }

        const consideredReady = player.isReady || room.gameState === 'playing';
        if (consideredReady) {
            playerItem.classList.add('ready');
        }
        
        if (index === room.currentPlayerIndex && room.gameState === 'playing') {
            playerItem.style.border = '2px solid #2196f3';
        }
        
        const playerName = document.createElement('span');
        playerName.className = 'player-name';
        playerName.textContent = player.username;
        if (player.id === room.host) {
            playerName.textContent += ' 👑';
        }
        // 仅管理员自己看到管理员标记，其他玩家完全不知道管理员身份
        if (player.isAdmin && isAdmin && player.id === myPlayerId) {
            playerName.textContent += ' 🔧';
        }
        
        const playerStatus = document.createElement('span');
        playerStatus.className = 'player-status';
        if (consideredReady) {
            playerStatus.textContent = '✓ 已准备';
            playerStatus.classList.add('status-ready');
        } else {
            playerStatus.textContent = '等待中';
            playerStatus.classList.add('status-waiting');
        }
        
        playerItem.appendChild(playerName);
        playerItem.appendChild(playerStatus);
        playersList.appendChild(playerItem);
    });
    
    // 更新房主面板
    if (isHost) {
        hostBadge.style.display = 'inline-block';
        hostPanel.style.display = 'block';
        
        if (room.gameState === 'playing') {
            // 游戏进行中：保留房主面板以便随时转让房主，同时显示发牌区域
            dealCardSection.style.display = 'block';
            const nextPlayer = room.players[room.currentPlayerIndex];
            if (nextPlayer) {
                nextPlayerName.textContent = nextPlayer.username;
            }
        } else {
            dealCardSection.style.display = 'none';
        }
    } else {
        hostBadge.style.display = 'none';
        hostPanel.style.display = 'none';
        dealCardSection.style.display = 'none';
    }
    
    // 如果房间已经在进行中，新加入的玩家也要直接看到游戏区域，而不是准备按钮
    if (room.gameState === 'playing') {
        gameArea.style.display = 'block';
        readySection.style.display = 'none';
    }

    // 更新剩余牌统计
    updateDeckStats(room);
    
    // 更新准备按钮状态
    const myPlayer = room.players.find(p => p.id === myPlayerId);
    if (myPlayer) {
        if (myPlayer.isReady) {
            readyBtn.textContent = '取消准备';
            readyBtn.classList.add('ready');
        } else {
            readyBtn.textContent = '准备';
            readyBtn.classList.remove('ready');
        }
    }
    
    // 更新我的牌
    if (myPlayer && myPlayer.cards) {
        updateMyCards(myPlayer.cards);
    }
}

// 更新剩余牌统计（点击展开显示花色详情）
function updateDeckStats(room) {
    if (!room || !room.deck || !deckStatsList) return;

    // 按点数分组
    const byRank = {};
    room.deck.forEach(card => {
        const rank = card.rank;
        if (!byRank[rank]) byRank[rank] = [];
        byRank[rank].push(card);
    });

    const order = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', '小王', '大王'];
    deckStatsList.innerHTML = '';

    order.forEach(rank => {
        const cards = byRank[rank];
        if (!cards || cards.length === 0) return;

        const rankItem = document.createElement('div');
        rankItem.className = 'deck-stat-rank-item';

        const header = document.createElement('div');
        header.className = 'deck-stat-rank-header';
        header.innerHTML = `<span class="rank-label">${rank}</span><span class="rank-count">${cards.length}</span>`;
        rankItem.appendChild(header);

        const details = document.createElement('div');
        details.className = 'deck-stat-suit-details';

        const suits = {};
        cards.forEach(card => {
            const key = card.suit === 'JOKER' ? card.rank : card.suit;
            suits[key] = (suits[key] || 0) + 1;
        });

        Object.keys(suits).forEach(suitKey => {
            const suitItem = document.createElement('div');
            suitItem.className = 'deck-stat-suit-item';
            suitItem.innerHTML = `<span class="suit-label">${suitKey}</span><span class="suit-count">${suits[suitKey]}</span>`;
            details.appendChild(suitItem);
        });

        rankItem.appendChild(details);

        // 点击展开/收起花色详情
        rankItem.addEventListener('click', () => {
            rankItem.classList.toggle('open');
        });

        deckStatsList.appendChild(rankItem);
    });
}

// 更新我的牌显示
function updateMyCards(cards) {
    myCards.innerHTML = '';
    
    cards.forEach((card, index) => {
        const cardElement = document.createElement('div');
        cardElement.className = 'card';
        
        // 判断颜色
        if (card.suit === '♥' || card.suit === '♦') {
            cardElement.classList.add('red');
        } else {
            cardElement.classList.add('black');
        }
        
        // 特殊处理大小王
        if (card.suit === 'JOKER') {
            cardElement.innerHTML = `
                <div class="card-rank">${card.rank}</div>
                <div class="card-suit">🃏</div>
            `;
        } else {
            cardElement.innerHTML = `
                <div class="card-rank">${card.rank}</div>
                <div class="card-suit">${card.suit}</div>
                <div class="card-value">${card.value}</div>
            `;
        }
        
        // 判断是否自动使用的牌
        const autoUseCards = ['2', '9', 'J', 'Q', 'K'];
        if (!autoUseCards.includes(card.rank)) {
            cardElement.addEventListener('click', () => {
                useCard(index);
            });
        } else {
            cardElement.style.opacity = '0.7';
            cardElement.style.cursor = 'default';
        }
        
        myCards.appendChild(cardElement);
    });
}

// 使用牌
function useCard(cardIndex) {
    if (!currentRoomCode || !currentRoom) return;
    
    const myPlayer = currentRoom.players.find(p => p.id === myPlayerId);
    if (!myPlayer || !myPlayer.cards[cardIndex]) return;
    
    const card = myPlayer.cards[cardIndex];
    
    // 特殊处理A牌（需要选择目标）
    if (card.rank === 'A') {
        showTargetPlayerSelector(cardIndex);
        return;
    }
    
    // 特殊处理K牌（需要设置杯数，如果不是第一个K）
    if (card.rank === 'K' && currentRoom.kingCount > 0) {
        showKingCupSelector(cardIndex);
        return;
    }
    
    // 普通使用牌
    socket.emit('useCard', { roomCode: currentRoomCode, cardIndex });
}

// 显示目标玩家选择器（A牌）
function showTargetPlayerSelector(cardIndex) {
    if (!currentRoom) return;
    
    const xiaojieId = currentRoom.xiaojie;
    const availablePlayers = currentRoom.players.filter(p => 
        p.id !== myPlayerId && p.id !== xiaojieId
    );
    
    if (availablePlayers.length === 0) {
        showError('没有可选择的玩家（不能选择小姐）');
        return;
    }
    
    const playerNames = availablePlayers.map(p => p.username).join('、');
    const selected = prompt(`请选择目标玩家（不能选择小姐）：\n${playerNames}`, availablePlayers[0].username);
    
    if (selected) {
        const targetPlayer = availablePlayers.find(p => p.username === selected);
        if (targetPlayer) {
            socket.emit('useCard', { 
                roomCode: currentRoomCode, 
                cardIndex,
                targetPlayerId: targetPlayer.id
            });
        } else {
            showError('未找到该玩家');
        }
    }
}

// 显示K牌杯数选择器
function showKingCupSelector(cardIndex) {
    const cups = prompt('请输入下一个抽中K的人需要喝的杯数（1-3）：', '1');
    if (cups && /^[1-3]$/.test(cups)) {
        socket.emit('useCard', { 
            roomCode: currentRoomCode, 
            cardIndex,
            extraData: { cups: parseInt(cups) }
        });
    } else if (cups) {
        showError('请输入1-3之间的数字');
    }
}

// 显示当前发牌
function showCurrentCard(card, playerName, isMe) {
    currentCardDisplay.innerHTML = '';
    
    const cardInfo = document.createElement('div');
    cardInfo.className = 'card-info';
    cardInfo.textContent = isMe ? '您抽到了' : `${playerName} 抽到了`;
    
    const cardDisplay = document.createElement('div');
    cardDisplay.className = 'card-display';
    
    if (card.suit === 'JOKER') {
        cardDisplay.textContent = card.rank;
    } else {
        cardDisplay.textContent = card.value;
    }
    
    if (card.suit === '♥' || card.suit === '♦') {
        cardDisplay.style.color = '#d32f2f';
    }
    
    currentCardDisplay.appendChild(cardInfo);
    currentCardDisplay.appendChild(cardDisplay);
    
    // 3秒后淡出
    setTimeout(() => {
        currentCardDisplay.style.opacity = '0.3';
    }, 3000);
}

// 显示使用牌动画（与发牌展示不同，带全屏虚化效果）
function showCardUseAnimation(data) {
    const { playerName, card, action } = data;
    if (!cardUseOverlay) return;
    cardUsePlayer.textContent = `${playerName} 使用了`;
    cardUseCard.textContent = card.suit === 'JOKER' ? card.rank : card.value;
    cardUseAction.textContent = action;
    cardUseOverlay.classList.add('active');
    // 动画结束后自动隐藏
    setTimeout(() => {
        cardUseOverlay.classList.remove('active');
    }, 1200);
}

// 添加消息
function addMessage(message, type = 'normal') {
    const messageItem = document.createElement('div');
    messageItem.className = `message-item ${type}`;
    messageItem.textContent = message;
    // 新消息显示在顶部，滚动方向反向
    if (messageList.firstChild) {
        messageList.insertBefore(messageItem, messageList.firstChild);
    } else {
        messageList.appendChild(messageItem);
    }
    messageList.scrollTop = 0;
}

// 显示错误
function showError(message) {
    errorMessage.textContent = message;
    errorMessage.classList.add('show');
    setTimeout(() => {
        errorMessage.classList.remove('show');
    }, 3000);
}

// 显示游戏页面
function showGamePage() {
    loginPage.classList.remove('active');
    gamePage.classList.add('active');
}

// 回车键快捷操作
usernameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        createRoomBtn.click();
    }
});

roomCodeInputField.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        confirmJoinBtn.click();
    }
});

adminPassword.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        confirmAdminBtn.click();
    }
});

