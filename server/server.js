const path = require('path');
const os = require('os');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const roomManager = require('./roomManager');
const auctionManager = require('./auctionManager');

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingTimeout: 20000,
  pingInterval: 10000
});

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

app.use(express.static(PUBLIC_DIR, {
  maxAge: 0,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html') || filePath.endsWith('.css') || filePath.endsWith('.js')) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
  }
}));

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    uptime: Math.round(process.uptime()),
    activeRooms: roomManager.rooms.size
  });
});

// Fallback to index.html for root
app.get('/', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

function broadcastRoomState(room, eventName = 'ROOM_STATE', extra = null) {
  if (!room) return;
  const serialized = roomManager.serializeRoom(room);
  io.to(room.roomCode).emit('ROOM_STATE', serialized);
  if (eventName !== 'ROOM_STATE') {
    io.to(room.roomCode).emit(eventName, extra || serialized);
  }
}

function broadcastTimerTick(room) {
  if (!room) return;
  io.to(room.roomCode).emit('TIMER_TICK', {
    auctionPhase: room.auctionPhase,
    timerRemainingMs: room.timerRemainingMs,
    auctionTimer: room.auctionTimer
  });
}

auctionManager.setBroadcaster(broadcastRoomState, broadcastTimerTick);

io.on('connection', (socket) => {
  const safeCb = (cb, payload) => {
    if (typeof cb === 'function') cb(payload);
  };
  let lastBidAt = 0;
  let lastChatAt = 0;

  socket.on('GET_ROOM_AVAILABILITY', (payload = {}, cb) => {
    const res = roomManager.getRoomAvailability(payload.roomCode);
    if (res.error) return safeCb(cb, { ok: false, error: res.error });
    safeCb(cb, { ok: true, availability: res });
  });

  socket.on('CREATE_ROOM', (payload = {}, cb) => {
    const res = roomManager.createRoom({
      playerName: payload.playerName,
      teamId: payload.teamId,
      clientId: payload.clientId,
      socketId: socket.id
    });

    if (res.error) {
      return safeCb(cb, { ok: false, code: res.code || null, error: res.error });
    }

    socket.join(res.room.roomCode);
    const state = roomManager.serializeRoom(res.room);
    safeCb(cb, { ok: true, state });
    io.to(res.room.roomCode).emit('ROOM_STATE', state);
  });

  socket.on('JOIN_ROOM', (payload = {}, cb) => {
    const res = roomManager.joinRoom({
      roomCode: payload.roomCode,
      playerName: payload.playerName,
      teamId: payload.teamId,
      clientId: payload.clientId,
      socketId: socket.id
    });

    if (res.error) {
      return safeCb(cb, { ok: false, code: res.code || null, error: res.error });
    }

    socket.join(res.room.roomCode);
    const state = roomManager.serializeRoom(res.room);
    safeCb(cb, { ok: true, state, reconnected: Boolean(res.reconnected) });
    io.to(res.room.roomCode).emit('ROOM_STATE', state);
  });

  socket.on('RECONNECT_ROOM', (payload = {}, cb) => {
    const res = roomManager.reconnectRoom({
      roomCode: payload.roomCode,
      clientId: payload.clientId,
      socketId: socket.id
    });

    if (res.error) {
      return safeCb(cb, { ok: false, code: res.code || null, error: res.error });
    }

    socket.join(res.room.roomCode);
    const state = roomManager.serializeRoom(res.room);
    safeCb(cb, { ok: true, state });
    io.to(res.room.roomCode).emit('ROOM_STATE', state);

    const player = res.room.humanPlayers.get(payload.clientId);
    if (player) {
      io.to(res.room.roomCode).emit('PLAYER_NOTIFICATION', {
        type: 'reconnected',
        message: `${player.name} reconnected.`
      });
    }
  });

  socket.on('SELECT_TEAM', (payload = {}, cb) => {
    const session = roomManager.getRoomBySocket(socket.id);
    if (!session) return safeCb(cb, { ok: false, error: 'You are not in a room.' });

    const res = roomManager.selectTeam({
      roomCode: session.room.roomCode,
      clientId: session.clientId,
      teamId: payload.teamId
    });

    if (res.error) return safeCb(cb, { ok: false, code: res.code || null, error: res.error });

    const state = roomManager.serializeRoom(res.room);
    safeCb(cb, { ok: true, state });
    io.to(res.room.roomCode).emit('ROOM_STATE', state);
  });

  socket.on('START_AUCTION', (_payload, cb) => {
    const session = roomManager.getRoomBySocket(socket.id);
    if (!session) return safeCb(cb, { ok: false, error: 'You are not in a room.' });

    const res = auctionManager.startAuction(session.room, session.clientId);
    if (res.error) return safeCb(cb, { ok: false, code: res.code || null, error: res.error });

    safeCb(cb, { ok: true });
  });

  socket.on('BID', (payload = {}, cb) => {
    const now = Date.now();
    if (now - lastBidAt < 120) {
      return safeCb(cb, { ok: false, error: 'Bidding too fast. Please wait a moment.' });
    }
    lastBidAt = now;

    const session = roomManager.getRoomBySocket(socket.id);
    if (!session) return safeCb(cb, { ok: false, error: 'You are not in a room.' });

    const { room, clientId } = session;
    const player = room.humanPlayers.get(clientId);
    if (!player) return safeCb(cb, { ok: false, error: 'Player not found in room.' });

    const res = auctionManager.placeBid(room, player.teamId, payload.amount);
    if (res.error) {
      return safeCb(cb, { ok: false, code: res.code || null, error: res.error });
    }

    safeCb(cb, { ok: true, amount: res.amount });
  });

  socket.on('PAUSE_AUCTION', (_payload, cb) => {
    const session = roomManager.getRoomBySocket(socket.id);
    if (!session) return safeCb(cb, { ok: false, error: 'You are not in a room.' });

    const res = auctionManager.pauseAuction(session.room, session.clientId);
    if (res.error) return safeCb(cb, { ok: false, code: res.code || null, error: res.error });
    safeCb(cb, { ok: true });
  });

  socket.on('RESUME_AUCTION', (_payload, cb) => {
    const session = roomManager.getRoomBySocket(socket.id);
    if (!session) return safeCb(cb, { ok: false, error: 'You are not in a room.' });

    const res = auctionManager.resumeAuction(session.room, session.clientId);
    if (res.error) return safeCb(cb, { ok: false, code: res.code || null, error: res.error });
    safeCb(cb, { ok: true });
  });

  socket.on('END_AUCTION', (_payload, cb) => {
    const session = roomManager.getRoomBySocket(socket.id);
    if (!session) return safeCb(cb, { ok: false, error: 'You are not in a room.' });

    const res = auctionManager.endAuction(session.room, session.clientId);
    if (res.error) return safeCb(cb, { ok: false, code: res.code || null, error: res.error });
    safeCb(cb, { ok: true });
  });

  socket.on('CHAT', (payload = {}, cb) => {
    const now = Date.now();
    if (now - lastChatAt < 300) {
      return safeCb(cb, { ok: false, error: 'You are sending messages too fast.' });
    }
    lastChatAt = now;

    const session = roomManager.getRoomBySocket(socket.id);
    if (!session) return safeCb(cb, { ok: false, error: 'You are not in a room.' });

    const { room, clientId } = session;
    const player = room.humanPlayers.get(clientId);
    if (!player) return safeCb(cb, { ok: false, error: 'Player not found.' });

    const text = typeof payload.message === 'string' ? payload.message.trim().slice(0, 140) : '';
    const reaction = typeof payload.reaction === 'string' ? payload.reaction.trim().slice(0, 8) : '';
    if (!text && !reaction) {
      return safeCb(cb, { ok: false, error: 'Empty message.' });
    }

    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      clientId,
      senderName: player.name,
      teamId: player.teamId,
      message: text,
      reaction,
      timestamp: Date.now()
    };

    room.chatMessages.push(msg);
    if (room.chatMessages.length > 60) {
      room.chatMessages.shift();
    }

    io.to(room.roomCode).emit('CHAT_MESSAGE', msg);
    safeCb(cb, { ok: true });
  });

  socket.on('LEAVE_ROOM', (_payload, cb) => {
    const res = roomManager.leaveRoom(socket.id);
    if (!res) return safeCb(cb, { ok: true });

    socket.leave(res.roomCode);
    if (res.room && !res.destroyed) {
      io.to(res.roomCode).emit('ROOM_STATE', roomManager.serializeRoom(res.room));
      if (res.leftPlayer) {
        io.to(res.roomCode).emit('PLAYER_NOTIFICATION', {
          type: 'left',
          message: `${res.leftPlayer.name} left the room.`
        });
      }
      if (res.newHost) {
        io.to(res.roomCode).emit('PLAYER_NOTIFICATION', {
          type: 'host',
          message: `${res.newHost.name} is now the room host.`
        });
      }
    }
    safeCb(cb, { ok: true });
  });

  socket.on('disconnect', () => {
    const res = roomManager.handleDisconnect(socket.id);
    if (!res || !res.room) return;

    io.to(res.roomCode).emit('ROOM_STATE', roomManager.serializeRoom(res.room));
    if (res.disconnectedPlayer) {
      io.to(res.roomCode).emit('PLAYER_NOTIFICATION', {
        type: 'disconnected',
        message: `${res.disconnectedPlayer.name} disconnected.`
      });
    }
    if (res.newHost) {
      io.to(res.roomCode).emit('PLAYER_NOTIFICATION', {
        type: 'host',
        message: `Host transferred to ${res.newHost.name}.`
      });
    }
  });
});

function getLocalIPv4() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(iface.address);
      }
    }
  }
  return addresses;
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\nIPL Auction Arena server running:`);
  console.log(`  Local:   http://localhost:${PORT}`);
  for (const ip of getLocalIPv4()) {
    console.log(`  Network: http://${ip}:${PORT}`);
  }
  console.log('');
});

function gracefulShutdown(signal) {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  roomManager.destroyAllRooms();
  io.close(() => {
    server.close(() => {
      process.exit(0);
    });
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
