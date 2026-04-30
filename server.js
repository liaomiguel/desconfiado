const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Game State
let players = [];
let deck = [];
let pile = [];
let discardedQuartets = []; // Cards that are out of the game
let currentTurn = 0;
let lastPlay = null; 
let currentRoundNumber = null;
let gameStarted = false;
let currentVote = null; // { type: 'restart'|'abort', votes: { socketId: bool }, initiator: name }

const SUITS = ['♠', '♣', '♥', '♦'];
const VALUES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function createDeck() {
    let newDeck = [];
    for (const suit of SUITS) {
        for (const value of VALUES) {
            newDeck.push({ suit, value });
        }
    }
    return newDeck.sort(() => Math.random() - 0.5);
}

function checkQuartets(hand) {
    const counts = {};
    hand.forEach(card => {
        counts[card.value] = (counts[card.value] || 0) + 1;
    });
    
    const quartets = Object.keys(counts).filter(val => counts[val] === 4);
    if (quartets.length > 0) {
        const remainingHand = hand.filter(card => !quartets.includes(card.value));
        const discarded = hand.filter(card => quartets.includes(card.value));
        return { remainingHand, discarded };
    }
    return { remainingHand: hand, discarded: [] };
}

function checkCanStart() {
    const activePlayers = players.filter(p => !p.disconnected);
    io.emit('canStart', activePlayers.length >= 3 && !gameStarted);
}

function startGame() {
    deck = createDeck();
    pile = [];
    discardedQuartets = [];
    const playerCount = players.length;
    players.forEach((p, index) => {
        p.hand = [];
    });

    let i = 0;
    while (deck.length > 0) {
        players[i % playerCount].hand.push(deck.pop());
        i++;
    }

    // Initial discard
    players.forEach(p => {
        const { remainingHand, discarded } = checkQuartets(p.hand);
        p.hand = remainingHand;
        if (discarded.length > 0) {
            discardedQuartets.push(...discarded);
            io.emit('chatMessage', { name: 'Sistema', text: `¡${p.name} descartó el cuarteto de ${discarded[0].value}!` });
            io.emit('quartetDiscarded', { value: discarded[0].value, cards: discarded });
        }
    });

    currentTurn = 0;
    gameStarted = true;
    lastPlay = null;
    currentRoundNumber = null;
    
    io.emit('gameStarted', {
        players: players.map(p => ({ id: p.id, name: p.name, cardCount: p.hand.length })),
        currentTurn: players[currentTurn].id,
        pileCount: pile.length,
        discardedQuartets: []
    });

    players.forEach(p => {
        io.to(p.id).emit('yourHand', p.hand);
    });
}

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join', (name) => {
        // Check if player is reconnecting
        let player = players.find(p => p.name === name);
        
        if (player) {
            // Reconnect
            player.id = socket.id;
            player.disconnected = false;
            console.log(`Player ${name} reconnected`);
            
            socket.emit('playerList', players.map(p => p.name));
            
            if (gameStarted) {
                // Send current game state to reconnected player
                socket.emit('gameStarted', {
                    players: players.map(p => ({ 
                        id: p.id, 
                        name: p.name, 
                        cardCount: p.hand.length,
                        isMe: p.id === socket.id
                    })),
                    currentTurn: players[currentTurn].id,
                    pileCount: pile.length,
                    currentRoundNumber: currentRoundNumber,
                    discardedQuartets: discardedQuartets.map(c => c.value).filter((v, i, a) => a.indexOf(v) === i) // Unique values
                });
                socket.emit('yourHand', player.hand);
            }
            
            io.emit('updateCounts', players.map(p => ({ id: p.id, cardCount: p.hand.length })));
            return;
        }

        if (players.length >= 4) {
            socket.emit('error', 'El juego está lleno');
            return;
        }
        if (gameStarted) {
            socket.emit('error', 'El juego ya empezó');
            return;
        }

        players.push({ id: socket.id, name, hand: [], disconnected: false });
        io.emit('playerList', players.map(p => p.name));
        checkCanStart();
    });

    socket.on('startGame', () => {
        if (players.length >= 3 && !gameStarted) {
            startGame();
        }
    });

    socket.on('playCards', ({ cards, declaredNumber }) => {
        const playerIndex = players.findIndex(p => p.id === socket.id);
        if (playerIndex !== currentTurn) return;

        // Validation: 1 or 2 cards
        if (cards.length < 1 || cards.length > 2) return;
        
        // If round is active, must follow the number
        if (currentRoundNumber !== null && declaredNumber !== currentRoundNumber) return;

        // Remove cards from hand
        const player = players[playerIndex];
        const actualCards = [];
        cards.forEach(c => {
            const index = player.hand.findIndex(hc => hc.suit === c.suit && hc.value === c.value);
            if (index !== -1) {
                actualCards.push(player.hand.splice(index, 1)[0]);
            }
        });

        pile.push(...actualCards);
        lastPlay = { 
            cards: actualCards, 
            declaredNumber, 
            playerId: socket.id,
            count: actualCards.length
        };
        currentRoundNumber = declaredNumber;

        // Move to next turn
        currentTurn = (currentTurn + 1) % players.length;

        io.emit('cardsPlayed', {
            playerId: socket.id,
            count: cards.length,
            declaredNumber,
            nextPlayerId: players[currentTurn].id,
            pileCount: pile.length
        });

        // Check if player won
        if (player.hand.length === 0) {
            io.emit('gameOver', { winner: player.name });
            gameStarted = false;
        }

        socket.emit('yourHand', player.hand);
        io.emit('updateCounts', players.map(p => ({ id: p.id, cardCount: p.hand.length })));
    });

    socket.on('believe', () => {
        const playerIndex = players.findIndex(p => p.id === socket.id);
        if (playerIndex !== currentTurn) return;
        // This is implicit, player just plays their cards or doubts.
        // But we handle it if they want to specifically "believe" before playing.
        // Actually, the rules say "Believing" is just playing your turn.
    });

    socket.on('doubt', () => {
        const playerIndex = players.findIndex(p => p.id === socket.id);
        if (playerIndex !== currentTurn) return;
        if (!lastPlay) return;

        const previousPlayerIndex = players.findIndex(p => p.id === lastPlay.playerId);
        const previousPlayer = players[previousPlayerIndex];
        const currentPlayer = players[playerIndex];

        const lied = lastPlay.cards.some(c => c.value !== lastPlay.declaredNumber);
        
        let loserIndex;
        if (lied) {
            // Previous player lied
            loserIndex = previousPlayerIndex;
        } else {
            // Previous player told the truth
            loserIndex = playerIndex;
        }

        const loser = players[loserIndex];
        loser.hand.push(...pile);
        pile = [];

        // Check for quartets after picking up
        const { remainingHand, discarded } = checkQuartets(loser.hand);
        loser.hand = remainingHand;
        if (discarded.length > 0) {
            discardedQuartets.push(...discarded);
            io.emit('chatMessage', { name: 'Sistema', text: `¡${loser.name} completó y descartó el cuarteto de ${discarded[0].value}!` });
            io.emit('quartetDiscarded', { value: discarded[0].value, cards: discarded });
        }

        // Restart round
        currentRoundNumber = null;
        currentTurn = loserIndex; // The loser of the challenge starts the next round

        io.emit('doubtResult', {
            doubterId: socket.id,
            playedById: lastPlay.playerId,
            lied,
            cards: lastPlay.cards,
            pileCount: pile.length,
            nextTurnId: players[currentTurn].id,
            loserName: loser.name
        });

        lastPlay = null;

        // Update hands
        players.forEach(p => {
            io.to(p.id).emit('yourHand', p.hand);
        });
        io.emit('updateCounts', players.map(p => ({ id: p.id, cardCount: p.hand.length })));
    });

    socket.on('chatMessage', (msg) => {
        const player = players.find(p => p.id === socket.id);
        if (player) {
            io.emit('chatMessage', { name: player.name, text: msg });
        }
    });

    socket.on('requestRestart', () => {
        if (!gameStarted) return;
        const initiator = players.find(p => p.id === socket.id);
        if (!initiator) return;

        currentVote = {
            type: 'restart',
            votes: { [socket.id]: true },
            initiator: initiator.name
        };

        io.emit('voteStarted', {
            type: 'restart',
            message: `¡${initiator.name} quiere reiniciar la partida! ¿Aceptas?`,
            initiatorId: socket.id
        });
    });

    socket.on('castVote', (accept) => {
        if (!currentVote) return;
        
        currentVote.votes[socket.id] = accept;
        
        const activePlayers = players.filter(p => !p.disconnected);
        const votesCount = Object.keys(currentVote.votes).length;

        if (!accept && currentVote.type === 'restart') {
            io.emit('voteFinished', { success: false, message: 'Reinicio cancelado.' });
            currentVote = null;
            return;
        }

        if (votesCount === activePlayers.length) {
            const allYes = Object.values(currentVote.votes).every(v => v === true);
            if (allYes) {
                if (currentVote.type === 'restart' || currentVote.type === 'abort') {
                    const msg = currentVote.type === 'restart' ? 'Partida reiniciada. Volviendo al lobby.' : 'Partida abortada. Volviendo al lobby.';
                    io.emit('voteFinished', { success: true, message: msg });
                    
                    // Reset game state completely
                    gameStarted = false;
                    players.forEach(p => p.hand = []);
                    pile = [];
                    discardedQuartets = [];
                    lastPlay = null;
                    currentRoundNumber = null;
                    
                    io.emit('playerList', players.map(p => p.name));
                    io.emit('gameAborted');
                }
            } else {
                io.emit('voteFinished', { success: false, message: 'Votación rechazada.' });
            }
            currentVote = null;
        }
    });

    socket.on('disconnect', () => {
        const index = players.findIndex(p => p.id === socket.id);
        if (index !== -1) {
            const player = players[index];
            player.disconnected = true;
            console.log(`${player.name} disconnected`);

            if (gameStarted) {
                // If game is active, start an 'abort' vote automatically
                currentVote = {
                    type: 'abort',
                    votes: {},
                    initiator: 'Sistema'
                };
                io.emit('voteStarted', {
                    type: 'abort',
                    message: `¡${player.name} se ha desconectado! ¿Quieres abortar la partida y volver al lobby?`,
                    initiatorId: 'system'
                });
            } else {
                players.splice(index, 1);
                io.emit('playerList', players.map(p => p.name));
                checkCanStart();
            }
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
