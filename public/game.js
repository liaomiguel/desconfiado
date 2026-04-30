const socket = io();

// UI Elements
const loginOverlay = document.getElementById('login-overlay');
const usernameInput = document.getElementById('username-input');
const joinBtn = document.getElementById('join-btn');
const playersList = document.getElementById('players-list');
const startGameBtn = document.getElementById('start-game-btn');
const playerHand = document.getElementById('player-hand');
const gameStatus = document.getElementById('game-status');
const pileContainer = document.getElementById('main-pile');
const pileCountEl = document.getElementById('pile-count');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const playBtn = document.getElementById('play-btn');
const doubtBtn = document.getElementById('doubt-btn');
const declareNumberSelect = document.getElementById('declare-number');
const roundInfo = document.getElementById('round-info');

// Custom Modal Elements
const customModal = document.getElementById('custom-modal');
const modalTitle = document.getElementById('modal-title');
const modalMessage = document.getElementById('modal-message');
const modalIcon = document.getElementById('modal-icon');
const modalClose = document.getElementById('modal-close');

// Voting Elements
const votingOverlay = document.getElementById('voting-overlay');
const votingTitle = document.getElementById('voting-title');
const votingMessage = document.getElementById('voting-message');
const voteYesBtn = document.getElementById('vote-yes-btn');
const voteNoBtn = document.getElementById('vote-no-btn');
const restartBtn = document.getElementById('restart-game-btn');

let myId = null;
let selectedCards = [];
let isMyTurn = false;
let currentRoundNumber = null;
let players = [];
let activePlayerId = null; // Store who's currently playing
let currentHand = []; // Current cards in player's hand
let pileCardsDOM = []; // Keep track of elements in the pile

// Auto-reconnect check
window.onload = () => {
    const savedName = localStorage.getItem('sospechoso_name');
    if (savedName) {
        usernameInput.value = savedName;
        socket.emit('join', savedName);
        loginOverlay.style.display = 'none';
        myId = socket.id;
    }
};

// Login
joinBtn.onclick = () => {
    const name = usernameInput.value.trim();
    if (name) {
        localStorage.setItem('sospechoso_name', name);
        socket.emit('join', name);
        loginOverlay.style.display = 'none';
        myId = socket.id;
    }
};

startGameBtn.onclick = () => {
    socket.emit('startGame');
};

document.getElementById('change-name-btn').onclick = () => {
    localStorage.removeItem('sospechoso_name');
    location.reload();
};

restartBtn.onclick = () => {
    socket.emit('requestRestart');
};

voteYesBtn.onclick = () => {
    socket.emit('castVote', true);
    votingOverlay.classList.remove('active');
};

voteNoBtn.onclick = () => {
    socket.emit('castVote', false);
    votingOverlay.classList.remove('active');
};

// Game Logic
socket.on('playerList', (names) => {
    // Only used before game starts to show names
    playersList.innerHTML = names.map(name => `
        <div class="player-item">
            <span>${name}</span>
            <span class="card-count">Listo</span>
        </div>
    `).join('');
});

socket.on('canStart', (allowed) => {
    startGameBtn.disabled = !allowed;
});

socket.on('gameStarted', (data) => {
    players = data.players;
    updatePlayerList(data.players, data.currentTurn);
    gameStatus.innerText = "¡Juego Iniciado!";
    startGameBtn.style.display = 'none';
    restartBtn.style.display = 'block';
    pileCountEl.innerText = `Cartas: ${data.pileCount}`;
    
    // Sync round info if reconnecting
    if (data.currentRoundNumber) {
        currentRoundNumber = data.currentRoundNumber;
        roundInfo.innerText = `Ronda de: ${data.currentRoundNumber}`;
        declareNumberSelect.value = data.currentRoundNumber;
        declareNumberSelect.disabled = true;
    }

    clearPileDOM();
    const historyEl = document.getElementById('quartets-history');
    historyEl.innerHTML = '';
    if (data.discardedQuartets) {
        data.discardedQuartets.forEach(val => addQuartetToHistory(val));
    }
    
    // Add dummy cards to pile to match count
    addCardsToPileDOM(data.pileCount);
    
    checkTurn(data.currentTurn);
});

socket.on('yourHand', (hand) => {
    currentHand = hand;
    renderHand(hand);
});

socket.on('cardsPlayed', (data) => {
    pileCountEl.innerText = `Cartas: ${data.pileCount}`;
    currentRoundNumber = data.declaredNumber;
    roundInfo.innerText = `Ronda de: ${data.declaredNumber}`;
    declareNumberSelect.value = data.declaredNumber;
    declareNumberSelect.disabled = true;
    
    // Add visual cards to pile
    addCardsToPileDOM(data.count);
    
    updatePlayerList(players, data.nextPlayerId);
    checkTurn(data.nextPlayerId);
    
    const playerName = players.find(p => p.id === data.playerId)?.name || "Alguien";
    addChatMessage("Sistema", `${playerName} jugó ${data.count} carta(s) de número ${data.declaredNumber}`);
});

socket.on('doubtResult', (data) => {
    revealLastCards(data.cards);
    
    setTimeout(() => {
        const cardsStr = data.cards.map(c => `${c.value}${c.suit}`).join(', ');
        const msg = data.lied 
            ? `¡MENTIRA! ${data.loserName} recogió el pozo. (${cardsStr})`
            : `¡VERDAD! ${data.loserName} recogió el pozo. (${cardsStr})`;
        
        showCustomModal(data.lied ? "¡ATRAPADO!" : "¡DIJO LA VERDAD!", msg, data.lied ? "error" : "success", data.lied ? "❌" : "✅");
        addChatMessage("Sistema", msg);
        
        pileCountEl.innerText = `Cartas: ${data.pileCount}`;
        clearPileDOM();
        currentRoundNumber = null;
        roundInfo.innerText = "";
        declareNumberSelect.disabled = false;
        
        updatePlayerList(players, data.nextTurnId);
        checkTurn(data.nextTurnId);
    }, 1500); // Wait for reveal animation
});

socket.on('quartetDiscarded', (data) => {
    addQuartetToHistory(data.value);
});

socket.on('updateCounts', (counts) => {
    counts.forEach(c => {
        const p = players.find(p => p.id === c.id);
        if (p) p.cardCount = c.cardCount;
    });
    updatePlayerList(players, activePlayerId);
});

socket.on('voteStarted', (data) => {
    votingTitle.innerText = data.type === 'restart' ? "🔄 Votación de Reinicio" : "⚠️ Jugador Desconectado";
    votingMessage.innerText = data.message;
    votingOverlay.classList.add('active');
});

socket.on('voteFinished', (data) => {
    votingOverlay.classList.remove('active');
    showCustomModal("Votación", data.message, data.success ? "success" : "info");
});

socket.on('gameAborted', () => {
    loginOverlay.style.display = 'none'; // Ensure we are not back to login
    startGameBtn.style.display = 'block';
    restartBtn.style.display = 'none';
    playerHand.innerHTML = '';
    clearPileDOM();
    roundInfo.innerText = '';
    gameStatus.innerText = "Partida abortada. Esperando inicio...";
});

// Helper Functions
function addCardsToPileDOM(count, faceUpCards = null) {
    for (let i = 0; i < count; i++) {
        const cardEl = document.createElement('div');
        cardEl.className = 'pile-card';
        
        // Random offset for visual stacking
        const rot = (Math.random() - 0.5) * 30;
        const offX = (Math.random() - 0.5) * 20;
        const offY = (Math.random() - 0.5) * 20;
        
        if (faceUpCards) {
            const card = faceUpCards[i];
            cardEl.classList.add('face-up');
            cardEl.style.transform = `translate(${offX}px, ${offY}px) rotate(${rot}deg) rotateY(180deg)`;
            
            const cardHTML = `
                <div class="card-inner">
                    <div class="card-back">🃏</div>
                    <div class="card-front ${['♥', '♦'].includes(card.suit) ? 'red' : 'black'}">
                        <div class="card-value">${card.value}</div>
                        <div class="card-suit">${card.suit}</div>
                        <div class="card-value" style="transform: rotate(180deg)">${card.value}</div>
                    </div>
                </div>
            `;
            cardEl.innerHTML = cardHTML;
        } else {
            cardEl.style.transform = `translate(${offX}px, ${offY}px) rotate(${rot}deg)`;
            cardEl.innerHTML = `
                <div class="card-inner">
                    <div class="card-back">🃏</div>
                    <div class="card-front"></div>
                </div>
            `;
        }
        
        cardEl.style.zIndex = pileCardsDOM.length;
        pileContainer.appendChild(cardEl);
        pileCardsDOM.push(cardEl);
    }
}

function revealLastCards(actualCards) {
    const lastIndices = [];
    for (let i = 0; i < actualCards.length; i++) {
        const index = pileCardsDOM.length - 1 - i;
        if (index >= 0) lastIndices.push(index);
    }

    lastIndices.reverse().forEach((idx, i) => {
        const card = actualCards[i];
        const cardEl = pileCardsDOM[idx];
        const front = cardEl.querySelector('.card-front');
        
        front.className = `card-front ${['♥', '♦'].includes(card.suit) ? 'red' : 'black'}`;
        front.innerHTML = `
            <div class="card-value">${card.value}</div>
            <div class="card-suit">${card.suit}</div>
            <div class="card-value" style="transform: rotate(180deg)">${card.value}</div>
        `;
        
        // Add face-up class to trigger CSS flip
        setTimeout(() => {
            const currentTransform = cardEl.style.transform;
            cardEl.style.transform = `${currentTransform} rotateY(180deg)`;
        }, i * 200);
    });
}

function addQuartetToHistory(value) {
    const history = document.getElementById('quartets-history');
    const badge = document.createElement('div');
    badge.className = 'quartet-badge';
    badge.innerText = value;
    history.appendChild(badge);
}

function clearPileDOM() {
    pileContainer.innerHTML = '';
    pileCardsDOM = [];
}

function renderHand(hand) {
    playerHand.innerHTML = '';
    selectedCards = [];
    playBtn.disabled = true;

    hand.forEach(card => {
        const cardEl = document.createElement('div');
        cardEl.className = `card ${['♥', '♦'].includes(card.suit) ? 'red' : 'black'}`;
        cardEl.innerHTML = `
            <div class="card-value">${card.value}</div>
            <div class="card-suit">${card.suit}</div>
            <div class="card-value" style="transform: rotate(180deg)">${card.value}</div>
        `;
        
        cardEl.onclick = () => {
            if (!isMyTurn) return;
            
            const idx = selectedCards.findIndex(c => c.suit === card.suit && card.value === c.value);
            if (idx > -1) {
                selectedCards.splice(idx, 1);
                cardEl.classList.remove('selected');
            } else {
                if (selectedCards.length < 2) {
                    selectedCards.push(card);
                    cardEl.classList.add('selected');
                }
            }
            playBtn.disabled = selectedCards.length === 0;
        };
        
        playerHand.appendChild(cardEl);
    });
}

function updatePlayerList(playerData, activeId) {
    playersList.innerHTML = playerData.map(p => `
        <div class="player-item ${p.id === activeId ? 'active' : ''}">
            <span>${p.name} ${p.id === socket.id ? '(Tú)' : ''}</span>
            <span class="card-count">${p.cardCount || 0} cartas</span>
        </div>
    `).join('');
}

function checkTurn(activeId) {
    isMyTurn = (socket.id === activeId);
    activePlayerId = activeId;
    playBtn.disabled = true;
    doubtBtn.disabled = !isMyTurn || currentRoundNumber === null;
    
    updatePlayerList(players, activeId);
    
    if (isMyTurn) {
        gameStatus.innerText = "⭐ Es tu turno";
        gameStatus.style.color = "var(--success)";
    } else {
        const activePlayer = players.find(p => p.id === activeId);
        const name = activePlayer ? activePlayer.name : "alguien";
        gameStatus.innerText = `⏳ Esperando a que ${name} juegue...`;
        gameStatus.style.color = "var(--accent-color)";
    }
}

playBtn.onclick = () => {
    if (selectedCards.length > 0) {
        socket.emit('playCards', {
            cards: selectedCards,
            declaredNumber: declareNumberSelect.value
        });
    }
};

doubtBtn.onclick = () => {
    socket.emit('doubt');
};

const valueOrder = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const suitOrder = ['♠', '♣', '♥', '♦'];

document.getElementById('sort-btn').onclick = () => {
    if (!currentHand || currentHand.length === 0) return;
    
    currentHand.sort((a, b) => {
        const valA = valueOrder.indexOf(a.value);
        const valB = valueOrder.indexOf(b.value);
        if (valA !== valB) return valA - valB;
        
        return suitOrder.indexOf(a.suit) - suitOrder.indexOf(b.suit);
    });
    
    renderHand(currentHand);
};

// Chat
chatInput.onkeypress = (e) => {
    if (e.key === 'Enter') {
        const text = chatInput.value.trim();
        if (text) {
            socket.emit('chatMessage', text);
            chatInput.value = '';
        }
    }
};

socket.on('chatMessage', (data) => {
    addChatMessage(data.name, data.text);
});

function addChatMessage(name, text) {
    const msgEl = document.createElement('div');
    msgEl.className = 'message';
    msgEl.innerHTML = `<span class="name">${name}:</span> ${text}`;
    chatMessages.appendChild(msgEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

socket.on('gameOver', (data) => {
    showCustomModal("🏆 ¡TENEMOS UN GANADOR!", `El jugador ${data.winner} se ha quedado sin cartas y gana la partida.`, "success", "🎉");
    setTimeout(() => location.reload(), 5000);
});

socket.on('error', (msg) => showCustomModal("Aviso", msg, "error", "⚠️"));

// Helper Functions
function showCustomModal(title, message, type = "info", icon = "🃏") {
    modalTitle.innerText = title;
    modalMessage.innerText = message;
    modalIcon.innerText = icon;
    
    const content = customModal.querySelector('.modal-content');
    content.className = `modal-content ${type}`;
    
    customModal.classList.add('active');
}

modalClose.onclick = () => {
    customModal.classList.remove('active');
};
