const IPL_TEAMS = require('../public/data/teams');

const ROOM_CLEANUP_MS = 10 * 60 * 1000; // 10 minutes after all humans disconnect
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

class RoomManager {
  constructor() {
    this.rooms = new Map(); // roomCode -> room
    this.socketToSession = new Map(); // socket.id -> { roomCode, clientId }
  }

  generateRoomCode() {
    let code = '';
    do {
      code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      }
    } while (this.rooms.has(code));
    return code;
  }

  getTeamName(teamId) {
    const t = IPL_TEAMS.find((x) => x.id === teamId);
    return t ? t.name : teamId;
  }

  isValidTeam(teamId) {
    return IPL_TEAMS.some((t) => t.id === teamId);
  }

  isTeamTaken(room, teamId, excludeClientId = null) {
    for (const [cid, player] of room.humanPlayers.entries()) {
      if (cid !== excludeClientId && player.teamId === teamId) {
        return true;
      }
    }
    return false;
  }

  validatePlayerName(name) {
    if (typeof name !== 'string') return null;
    const clean = name.trim().replace(/\s+/g, ' ');
    if (clean.length < 2 || clean.length > 20) return null;
    return clean;
  }

  createRoom({ playerName, teamId, clientId, socketId }) {
    const cleanName = this.validatePlayerName(playerName);
    if (!cleanName) {
      return { error: 'Please enter a valid player name (2–20 characters).' };
    }
    if (!this.isValidTeam(teamId)) {
      return { error: 'Please select a valid IPL team.' };
    }
    if (typeof clientId !== 'string' || clientId.trim().length < 6 || clientId.length > 64) {
      return { error: 'Missing or invalid client session identifier.' };
    }

    const roomCode = this.generateRoomCode();
    const room = {
      roomCode,
      hostId: clientId,
      status: 'LOBBY', // LOBBY | AUCTION | PAUSED | COMPLETE
      humanPlayerCount: 1,
      aiBiddingEnabled: false,
      createdAt: Date.now(),
      humanPlayers: new Map(), // clientId -> { clientId, socketId, name, teamId, connected }
      teamStates: {}, // populated when auction starts
      playerPool: [],
      auctionIndex: -1,
      currentPlayer: null,
      currentBid: 0,
      nextMinBid: 0,
      highestBidder: null,
      bidHistory: [],
      auctionTimer: 0,
      timerRemainingMs: 0,
      phaseEndsAt: null,
      auctionPhase: 'WAITING_FOR_FIRST_BID', // WAITING_FOR_FIRST_BID | BIDDING_ACTIVE | FINALIZATION | SOLD | UNSOLD
      phase: 'BIDDING', // BIDDING | SOLD | UNSOLD
      lastResolution: null,
      lastCancelledInfo: null,
      auctionHistory: [],
      chatMessages: [],
      results: null,
      intervalId: null,
      phaseTimeoutId: null,
      settleTimeoutId: null,
      aiTimeoutId: null,
      cleanupTimeoutId: null,
      soldLock: false,
      stats: {
        totalPlayers: 0,
        soldCount: 0,
        unsoldCount: 0
      }
    };

    room.humanPlayers.set(clientId, {
      clientId,
      socketId,
      name: cleanName,
      teamId,
      connected: true
    });

    this.rooms.set(roomCode, room);
    this.socketToSession.set(socketId, { roomCode, clientId });

    return { room };
  }

  joinRoom({ roomCode, playerName, teamId, clientId, socketId }) {
    const code = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      return { error: 'Invalid room code. Please enter a 6-character code.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { error: 'Room not found. Check the code and try again.' };
    }

    // If this clientId is already in the room, treat as reconnect
    if (clientId && room.humanPlayers.has(clientId)) {
      return this.reconnectRoom({ roomCode: code, clientId, socketId });
    }

    if (room.status !== 'LOBBY') {
      return { error: 'Auction already started in this room.' };
    }

    if (room.humanPlayers.size >= IPL_TEAMS.length) {
      return { error: 'Room full. Maximum 10 players allowed.' };
    }

    const cleanName = this.validatePlayerName(playerName);
    if (!cleanName) {
      return { error: 'Please enter a valid player name (2–20 characters).' };
    }

    if (!this.isValidTeam(teamId)) {
      return { error: 'Please select a valid IPL team.' };
    }

    if (this.isTeamTaken(room, teamId)) {
      return {
        code: 'TEAM_ALREADY_TAKEN',
        error: `${this.getTeamName(teamId)} is already selected by another player.`
      };
    }

    room.humanPlayers.set(clientId, {
      clientId,
      socketId,
      name: cleanName,
      teamId,
      connected: true
    });

    if (room.cleanupTimeoutId) {
      clearTimeout(room.cleanupTimeoutId);
      room.cleanupTimeoutId = null;
    }

    room.humanPlayerCount = room.humanPlayers.size;
    this.socketToSession.set(socketId, { roomCode: code, clientId });
    return { room };
  }

  reconnectRoom({ roomCode, clientId, socketId }) {
    const code = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
    const room = this.rooms.get(code);
    if (!room) {
      return { error: 'Room not found or expired.' };
    }
    const player = room.humanPlayers.get(clientId);
    if (!player) {
      return { error: 'Player session not found in this room.' };
    }

    // Remove old socket mapping if any
    if (player.socketId && player.socketId !== socketId) {
      this.socketToSession.delete(player.socketId);
    }

    player.socketId = socketId;
    player.connected = true;
    this.socketToSession.set(socketId, { roomCode: code, clientId });

    if (room.cleanupTimeoutId) {
      clearTimeout(room.cleanupTimeoutId);
      room.cleanupTimeoutId = null;
    }

    // If no connected host, reclaim host
    const currentHost = room.humanPlayers.get(room.hostId);
    if (!currentHost || !currentHost.connected) {
      room.hostId = clientId;
    }

    return { room, reconnected: true };
  }

  selectTeam({ roomCode, clientId, teamId }) {
    const room = this.rooms.get(roomCode);
    if (!room) return { error: 'Room not found.' };
    if (room.status !== 'LOBBY') return { error: 'Cannot change team after auction starts.' };
    if (!this.isValidTeam(teamId)) return { error: 'Invalid IPL team.' };

    const player = room.humanPlayers.get(clientId);
    if (!player) return { error: 'Player not in room.' };

    if (this.isTeamTaken(room, teamId, clientId)) {
      return {
        code: 'TEAM_ALREADY_TAKEN',
        error: `${this.getTeamName(teamId)} is already selected by another player.`
      };
    }

    player.teamId = teamId;
    return { room };
  }

  getRoomBySocket(socketId) {
    const session = this.socketToSession.get(socketId);
    if (!session) return null;
    const room = this.rooms.get(session.roomCode);
    if (!room) return null;
    return { room, clientId: session.clientId };
  }

  leaveRoom(socketId) {
    const session = this.socketToSession.get(socketId);
    if (!session) return null;
    const { roomCode, clientId } = session;
    this.socketToSession.delete(socketId);

    const room = this.rooms.get(roomCode);
    if (!room) return null;

    const player = room.humanPlayers.get(clientId);
    if (!player) return null;

    if (room.status === 'LOBBY' || room.status === 'COMPLETE') {
      room.humanPlayers.delete(clientId);
      room.humanPlayerCount = room.humanPlayers.size;
      if (room.humanPlayers.size === 0) {
        this.destroyRoom(roomCode);
        return { room: null, roomCode, leftPlayer: player, destroyed: true };
      }
      let newHost = null;
      if (room.hostId === clientId) {
        const next = Array.from(room.humanPlayers.values()).find((p) => p.connected) ||
                     Array.from(room.humanPlayers.values())[0];
        if (next) {
          room.hostId = next.clientId;
          newHost = next;
        }
      }
      return { room, roomCode, leftPlayer: player, newHost };
    }

    // During active/completed auction, preserve team & squad for reconnect
    return this.markDisconnected(room, player);
  }

  handleDisconnect(socketId) {
    const session = this.socketToSession.get(socketId);
    if (!session) return null;
    const { roomCode, clientId } = session;
    this.socketToSession.delete(socketId);

    const room = this.rooms.get(roomCode);
    if (!room) return null;

    const player = room.humanPlayers.get(clientId);
    if (!player) return null;

    return this.markDisconnected(room, player);
  }

  markDisconnected(room, player) {
    player.connected = false;
    let newHost = null;

    if (room.hostId === player.clientId) {
      const nextConnected = Array.from(room.humanPlayers.values()).find(
        (p) => p.connected && p.clientId !== player.clientId
      );
      if (nextConnected) {
        room.hostId = nextConnected.clientId;
        newHost = nextConnected;
      }
    }

    const anyConnected = Array.from(room.humanPlayers.values()).some((p) => p.connected);
    if (!anyConnected) {
      if (room.cleanupTimeoutId) clearTimeout(room.cleanupTimeoutId);
      room.cleanupTimeoutId = setTimeout(() => {
        this.destroyRoom(room.roomCode);
      }, ROOM_CLEANUP_MS);
    }

    return {
      room,
      roomCode: room.roomCode,
      disconnectedPlayer: player,
      newHost
    };
  }

  destroyRoom(roomCode) {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    if (room.intervalId) clearInterval(room.intervalId);
    if (room.phaseTimeoutId) clearTimeout(room.phaseTimeoutId);
    if (room.settleTimeoutId) clearTimeout(room.settleTimeoutId);
    if (room.aiTimeoutId) clearTimeout(room.aiTimeoutId);
    if (room.cleanupTimeoutId) clearTimeout(room.cleanupTimeoutId);
    this.rooms.delete(roomCode);
  }

  destroyAllRooms() {
    for (const roomCode of Array.from(this.rooms.keys())) {
      this.destroyRoom(roomCode);
    }
  }

  getRoomAvailability(roomCode) {
    const code = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
    const room = this.rooms.get(code);
    if (!room) return { error: 'Room not found.' };
    const selectedTeams = Array.from(room.humanPlayers.values()).map((p) => p.teamId);
    const availableTeams = IPL_TEAMS.map((t) => t.id).filter((id) => !selectedTeams.includes(id));
    return {
      roomCode: room.roomCode,
      status: room.status,
      humanPlayerCount: room.humanPlayers.size,
      selectedTeams,
      availableTeams
    };
  }

  serializeRoom(room) {
    const humans = Array.from(room.humanPlayers.values()).map((p) => ({
      clientId: p.clientId,
      name: p.name,
      teamId: p.teamId,
      connected: p.connected,
      isHost: p.clientId === room.hostId
    }));

    const lobbyRoster = IPL_TEAMS.map((team) => {
      const human = humans.find((h) => h.teamId === team.id);
      return {
        teamId: team.id,
        name: team.name,
        shortName: team.shortName,
        logo: team.logo,
        color: team.color,
        accent: team.accent,
        taken: Boolean(human),
        isAI: !human,
        ownerName: human ? human.name : 'AI (Auto-Fill)',
        clientId: human ? human.clientId : null,
        connected: human ? human.connected : true,
        isHost: human ? human.isHost : false
      };
    });

    const upcomingPlayers =
      room.auctionIndex >= 0
        ? room.playerPool.slice(room.auctionIndex + 1, room.auctionIndex + 9)
        : [];

    const remainingPool =
      room.auctionIndex >= 0
        ? room.playerPool.slice(room.auctionIndex + 1)
        : [];

    const selectedTeams = humans.map((h) => h.teamId);
    const availableTeams = IPL_TEAMS.map((t) => t.id).filter((id) => !selectedTeams.includes(id));

    return {
      roomCode: room.roomCode,
      hostId: room.hostId,
      status: room.status,
      auctionStatus: room.status,
      humanPlayerCount: humans.length,
      aiBiddingEnabled: Boolean(room.aiBiddingEnabled),
      selectedTeams,
      availableTeams,
      auctionPhase: room.auctionPhase,
      phase: room.phase,
      humanPlayers: humans,
      lobbyRoster,
      teamStates: room.teamStates,
      currentPlayer: room.currentPlayer,
      currentBid: room.currentBid,
      nextMinBid: room.nextMinBid,
      highestBidder: room.highestBidder,
      bidHistory: room.bidHistory,
      auctionTimer: room.auctionTimer,
      timerRemainingMs: room.timerRemainingMs || 0,
      auctionIndex: room.auctionIndex,
      lastResolution: room.lastResolution,
      lastCancelledInfo: room.lastCancelledInfo || null,
      stats: {
        totalPlayers: room.stats.totalPlayers,
        soldCount: room.stats.soldCount,
        unsoldCount: room.stats.unsoldCount,
        remainingCount: Math.max(
          0,
          room.stats.totalPlayers - (room.stats.soldCount + room.stats.unsoldCount)
        )
      },
      upcomingPlayers,
      remainingPoolCount: remainingPool.length,
      remainingByCategory: remainingPool.reduce((acc, p) => {
        acc[p.category] = (acc[p.category] || 0) + 1;
        return acc;
      }, {}),
      auctionHistory: room.auctionHistory,
      chatMessages: room.chatMessages.slice(-40),
      results: room.results
    };
  }
}

module.exports = new RoomManager();
