const IPL_TEAMS = require('../public/data/teams');
const IPL_PLAYERS = require('../public/data/players');
const aiManager = require('./aiManager');

const STARTING_PURSE_LAKHS = 12000; // ₹120 Cr
const FIRST_BID_WINDOW_MS = 9000;     // 9s initial window for first bid
const ACTIVE_SETTLE_DELAY_MS = 3000;  // 3s inactivity in BIDDING_ACTIVE before 10s finalization
const FINALIZATION_WINDOW_MS = 10000; // 10s finalization / going-once countdown
const TIMER_TICK_INTERVAL_MS = 200;   // 200ms authoritative server tick
const RESOLUTION_DELAY_MS = 2400;
const MAX_SQUAD_SIZE = 25;

const CATEGORY_ORDER = [
  'Marquee',
  'Batters',
  'All-Rounders',
  'Wicketkeepers',
  'Fast Bowlers',
  'Spinners',
  'Emerging'
];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildOrderedPlayerPool() {
  const pool = [];
  for (const cat of CATEGORY_ORDER) {
    const group = IPL_PLAYERS.filter((p) => p.category === cat);
    pool.push(...shuffleArray(group));
  }
  return pool;
}

function getBidIncrement(currentBidLakhs) {
  if (currentBidLakhs < 100) return 10;  // ₹0.10 Cr
  if (currentBidLakhs < 200) return 20;  // ₹0.20 Cr
  if (currentBidLakhs < 500) return 25;  // ₹0.25 Cr
  if (currentBidLakhs < 1000) return 50; // ₹0.50 Cr
  return 100;                            // ₹1.00 Cr
}

function getRoleBucket(role) {
  if (role === 'Wicketkeeper') return 'wicketkeepers';
  if (role === 'All-Rounder') return 'allRounders';
  if (role === 'Spinner') return 'spinners';
  if (role === 'Fast Bowler' || role === 'Death Bowler' || role === 'Powerplay Bowler') return 'fastBowlers';
  return 'batters';
}

class AuctionManager {
  constructor() {
    this.broadcastFn = null;
    this.tickBroadcastFn = null;
  }

  setBroadcaster(fn, tickFn = null) {
    this.broadcastFn = fn;
    this.tickBroadcastFn = tickFn;
  }

  broadcast(room, eventName = 'ROOM_STATE', extra = null) {
    if (this.broadcastFn) {
      this.broadcastFn(room, eventName, extra);
    }
  }

  broadcastTick(room) {
    if (this.tickBroadcastFn) {
      this.tickBroadcastFn(room);
    } else {
      this.broadcast(room, 'TIMER_TICK');
    }
  }

  startAuction(room, clientId) {
    if (room.hostId !== clientId) {
      return { error: 'Only the room host can start the auction.' };
    }
    if (room.status !== 'LOBBY') {
      return { error: 'Auction has already started.' };
    }

    // Build 10-team roster: human-selected teams + AI-filled remaining teams
    const teamStates = {};
    let aiIndex = 0;

    for (const team of IPL_TEAMS) {
      let humanOwner = null;
      for (const p of room.humanPlayers.values()) {
        if (p.teamId === team.id) {
          humanOwner = p;
          break;
        }
      }

      const isAI = !humanOwner;
      const aiMeta = isAI ? aiManager.assignPersonality(aiIndex++) : { personality: null, specialtyFocus: null };

      teamStates[team.id] = {
        teamId: team.id,
        name: team.name,
        shortName: team.shortName,
        logo: team.logo,
        color: team.color,
        accent: team.accent,
        isAI,
        ownerName: humanOwner ? humanOwner.name : `AI (${aiMeta.personality})`,
        clientId: humanOwner ? humanOwner.clientId : null,
        personality: aiMeta.personality,
        specialtyFocus: aiMeta.specialtyFocus,
        startingPurse: STARTING_PURSE_LAKHS,
        spent: 0,
        remainingPurse: STARTING_PURSE_LAKHS,
        squad: [],
        roleCounts: {
          batters: 0,
          allRounders: 0,
          wicketkeepers: 0,
          fastBowlers: 0,
          spinners: 0
        }
      };
    }

    room.humanPlayerCount = room.humanPlayers.size;
    room.aiBiddingEnabled = room.humanPlayerCount === 1;
    room.teamStates = teamStates;
    room.playerPool = buildOrderedPlayerPool();
    room.stats = {
      totalPlayers: room.playerPool.length,
      soldCount: 0,
      unsoldCount: 0
    };
    room.auctionIndex = -1;
    room.auctionHistory = [];
    room.results = null;
    room.status = 'AUCTION';

    this.advanceToNextPlayer(room);
    this.startRoomTimer(room);

    return { ok: true };
  }

  clearRoomTimeouts(room) {
    if (room.phaseTimeoutId) {
      clearTimeout(room.phaseTimeoutId);
      room.phaseTimeoutId = null;
    }
    if (room.aiTimeoutId) {
      clearTimeout(room.aiTimeoutId);
      room.aiTimeoutId = null;
    }
    if (room.settleTimeoutId) {
      clearTimeout(room.settleTimeoutId);
      room.settleTimeoutId = null;
    }
  }

  startRoomTimer(room) {
    if (room.intervalId) clearInterval(room.intervalId);
    room.intervalId = setInterval(() => {
      if (room.status !== 'AUCTION' || room.soldLock) {
        return;
      }

      if (
        (room.auctionPhase === 'WAITING_FOR_FIRST_BID' || room.auctionPhase === 'FINALIZATION') &&
        room.phaseEndsAt
      ) {
        const remaining = Math.max(0, room.phaseEndsAt - Date.now());
        room.timerRemainingMs = remaining;
        room.auctionTimer = Math.ceil(remaining / 1000);
        this.broadcastTick(room);

        if (remaining <= 0) {
          if (room.auctionPhase === 'FINALIZATION') {
            room.bidHistory.unshift({
              type: 'NO_FURTHER_BIDS',
              timestamp: Date.now()
            });
          }
          this.resolveCurrentPlayer(room);
        }
      }
    }, TIMER_TICK_INTERVAL_MS);
  }

  advanceToNextPlayer(room) {
    if (room.status === 'COMPLETE') return;

    this.clearRoomTimeouts(room);

    const nextIdx = room.auctionIndex + 1;
    if (nextIdx >= room.playerPool.length) {
      this.completeAuction(room);
      return;
    }

    room.auctionIndex = nextIdx;
    const player = room.playerPool[nextIdx];
    room.currentPlayer = player;
    room.currentBid = 0;
    room.nextMinBid = player.basePrice;
    room.highestBidder = null;
    room.bidHistory = [];
    room.auctionPhase = 'WAITING_FOR_FIRST_BID';
    room.phase = 'BIDDING';
    room.timerRemainingMs = FIRST_BID_WINDOW_MS;
    room.auctionTimer = Math.ceil(FIRST_BID_WINDOW_MS / 1000);
    room.phaseEndsAt = Date.now() + FIRST_BID_WINDOW_MS;
    room.lastResolution = null;
    room.lastCancelledInfo = null;
    room.soldLock = false;

    this.broadcast(room, 'ROOM_STATE');
    this.scheduleAI(room);
  }

  scheduleFinalization(room) {
    if (room.settleTimeoutId) {
      clearTimeout(room.settleTimeoutId);
      room.settleTimeoutId = null;
    }
    if (room.status !== 'AUCTION' || room.auctionPhase !== 'BIDDING_ACTIVE' || room.soldLock) {
      return;
    }
    room.settleTimeoutId = setTimeout(() => {
      this.startFinalization(room);
    }, ACTIVE_SETTLE_DELAY_MS);
  }

  startFinalization(room) {
    room.settleTimeoutId = null;
    if (
      room.status !== 'AUCTION' ||
      room.auctionPhase !== 'BIDDING_ACTIVE' ||
      room.soldLock ||
      !room.highestBidder
    ) {
      return;
    }

    room.auctionPhase = 'FINALIZATION';
    room.timerRemainingMs = FINALIZATION_WINDOW_MS;
    room.auctionTimer = Math.ceil(FINALIZATION_WINDOW_MS / 1000);
    room.phaseEndsAt = Date.now() + FINALIZATION_WINDOW_MS;
    room.lastCancelledInfo = null;
    room.bidHistory.unshift({
      type: 'FINAL_CALL',
      timestamp: Date.now()
    });

    this.broadcast(room, 'FINALIZATION_STARTED');
    this.scheduleAI(room);
  }

  scheduleAI(room) {
    if (room.aiTimeoutId) {
      clearTimeout(room.aiTimeoutId);
      room.aiTimeoutId = null;
    }
    if (!room.aiBiddingEnabled) return;
    if (room.status !== 'AUCTION' || room.soldLock) return;
    if (
      room.auctionPhase !== 'WAITING_FOR_FIRST_BID' &&
      room.auctionPhase !== 'BIDDING_ACTIVE' &&
      room.auctionPhase !== 'FINALIZATION'
    ) {
      return;
    }

    // Natural reaction delay; slightly longer in FINALIZATION so human sees final call
    const delay =
      room.auctionPhase === 'FINALIZATION'
        ? 1800 + Math.floor(Math.random() * 2200)
        : 650 + Math.floor(Math.random() * 750);

    room.aiTimeoutId = setTimeout(() => {
      if (room.status !== 'AUCTION' || room.soldLock) return;
      aiManager.evaluateAndBid(room, (r, aiTeamId, amt) => this.placeBid(r, aiTeamId, amt));
    }, delay);
  }

  isPlayerOwned(room, playerId) {
    for (const team of Object.values(room.teamStates)) {
      if (team.squad.some((p) => p.id === playerId)) {
        return true;
      }
    }
    return false;
  }

  placeBid(room, teamId, requestedAmount = null) {
    if (room.status === 'PAUSED') {
      return { error: 'Auction paused.' };
    }
    if (room.status === 'COMPLETE') {
      return { error: 'Auction ended.' };
    }
    if (room.status !== 'AUCTION') {
      return { error: 'Auction has not started yet.' };
    }
    if (
      room.soldLock ||
      room.auctionPhase === 'SOLD' ||
      room.auctionPhase === 'UNSOLD' ||
      room.phase !== 'BIDDING'
    ) {
      return { error: 'Player already sold.' };
    }
    if (
      (room.auctionPhase === 'WAITING_FOR_FIRST_BID' || room.auctionPhase === 'FINALIZATION') &&
      room.phaseEndsAt &&
      Date.now() >= room.phaseEndsAt
    ) {
      return {
        error:
          room.auctionPhase === 'FINALIZATION'
            ? 'Player already sold.'
            : 'Bid rejected: first-bid window expired.'
      };
    }
    if (!room.currentPlayer) {
      return { error: 'No active player on the block.' };
    }

    const team = room.teamStates[teamId];
    if (!team) {
      return { error: 'Invalid team.' };
    }
    if (team.isAI && !room.aiBiddingEnabled) {
      return { error: 'AI bidding is disabled when 2 or more humans are in the room.' };
    }
    if (team.squad.length >= MAX_SQUAD_SIZE) {
      return { error: 'Squad is already full (25 players max).' };
    }
    if (room.highestBidder && room.highestBidder.teamId === teamId) {
      return { error: 'You are already the highest bidder.' };
    }
    if (this.isPlayerOwned(room, room.currentPlayer.id)) {
      return { error: 'Player already owned.' };
    }

    const requiredBid = room.highestBidder ? room.nextMinBid : room.currentPlayer.basePrice;
    const bidAmount =
      requestedAmount !== null && requestedAmount !== undefined
        ? Number(requestedAmount)
        : requiredBid;

    if (!Number.isFinite(bidAmount) || bidAmount < requiredBid) {
      return { error: 'Bid too low. Another team just bid higher!' };
    }
    if (team.remainingPurse < bidAmount) {
      return { error: 'Insufficient purse for this bid.' };
    }

    // Valid bid accepted atomically — cancel any pending finalization or AI timeout
    if (room.settleTimeoutId) {
      clearTimeout(room.settleTimeoutId);
      room.settleTimeoutId = null;
    }
    if (room.aiTimeoutId) {
      clearTimeout(room.aiTimeoutId);
      room.aiTimeoutId = null;
    }

    const wasFinalization = room.auctionPhase === 'FINALIZATION';
    const previousBidder = room.highestBidder;

    room.currentBid = bidAmount;
    room.nextMinBid = bidAmount + getBidIncrement(bidAmount);
    room.highestBidder = {
      teamId: team.teamId,
      teamName: team.name,
      shortName: team.shortName,
      ownerName: team.ownerName,
      isAI: team.isAI
    };

    // Transition immediately to BIDDING_ACTIVE (9s first-bid timer is finished forever; 10s finalization cancelled if active)
    room.auctionPhase = 'BIDDING_ACTIVE';
    room.phase = 'BIDDING';
    room.timerRemainingMs = 0;
    room.auctionTimer = 0;
    room.phaseEndsAt = null;

    if (wasFinalization) {
      room.lastCancelledInfo = {
        teamId: team.teamId,
        shortName: team.shortName,
        amount: bidAmount,
        at: Date.now()
      };
      room.bidHistory.unshift({
        type: 'FINAL_CALL_CANCELLED',
        teamId: team.teamId,
        shortName: team.shortName,
        teamName: team.name,
        ownerName: team.ownerName,
        isAI: team.isAI,
        amount: bidAmount,
        timestamp: Date.now()
      });
    } else {
      room.lastCancelledInfo = null;
    }

    room.bidHistory.unshift({
      type: 'BID',
      teamId: team.teamId,
      shortName: team.shortName,
      teamName: team.name,
      ownerName: team.ownerName,
      isAI: team.isAI,
      amount: bidAmount,
      timestamp: Date.now()
    });
    if (room.bidHistory.length > 40) {
      room.bidHistory.length = 40;
    }

    this.broadcast(room, 'BID_PLACED', {
      bidderTeamId: team.teamId,
      previousBidderTeamId: previousBidder ? previousBidder.teamId : null,
      amount: bidAmount,
      cancelledFinalization: wasFinalization
    });

    this.scheduleFinalization(room);
    this.scheduleAI(room);
    return { ok: true, amount: bidAmount };
  }

  resolveCurrentPlayer(room) {
    if (room.soldLock || room.phase !== 'BIDDING' || !room.currentPlayer) return;
    room.soldLock = true;
    room.phaseEndsAt = null;
    room.timerRemainingMs = 0;
    room.auctionTimer = 0;

    this.clearRoomTimeouts(room);

    const player = room.currentPlayer;

    if (room.highestBidder) {
      const winner = room.teamStates[room.highestBidder.teamId];
      const finalPrice = room.currentBid;

      // Exact single deduction and single squad insertion
      winner.remainingPurse -= finalPrice;
      winner.spent += finalPrice;
      winner.squad.push({
        ...player,
        soldPrice: finalPrice
      });

      const bucket = getRoleBucket(player.role);
      winner.roleCounts[bucket] += 1;

      room.stats.soldCount += 1;
      room.auctionPhase = 'SOLD';
      room.phase = 'SOLD';
      room.bidHistory.unshift({
        type: 'SOLD',
        teamId: winner.teamId,
        shortName: winner.shortName,
        teamName: winner.name,
        amount: finalPrice,
        timestamp: Date.now()
      });
      room.lastResolution = {
        status: 'SOLD',
        player,
        teamId: winner.teamId,
        teamName: winner.name,
        shortName: winner.shortName,
        ownerName: winner.ownerName,
        price: finalPrice
      };
      room.auctionHistory.unshift({
        player,
        status: 'SOLD',
        teamId: winner.teamId,
        teamName: winner.name,
        shortName: winner.shortName,
        finalPrice,
        timestamp: Date.now()
      });
    } else {
      room.stats.unsoldCount += 1;
      room.auctionPhase = 'UNSOLD';
      room.phase = 'UNSOLD';
      room.bidHistory.unshift({
        type: 'UNSOLD',
        timestamp: Date.now()
      });
      room.lastResolution = {
        status: 'UNSOLD',
        player,
        teamId: null,
        teamName: null,
        shortName: null,
        price: 0
      };
      room.auctionHistory.unshift({
        player,
        status: 'UNSOLD',
        teamId: null,
        teamName: null,
        shortName: null,
        finalPrice: 0,
        timestamp: Date.now()
      });
    }

    this.broadcast(room, 'PLAYER_RESOLVED', room.lastResolution);

    room.phaseTimeoutId = setTimeout(() => {
      if (room.status === 'AUCTION') {
        this.advanceToNextPlayer(room);
      }
    }, RESOLUTION_DELAY_MS);
  }

  pauseAuction(room, clientId) {
    if (room.hostId !== clientId) {
      return { error: 'Only the host can pause the auction.' };
    }
    if (room.status !== 'AUCTION') {
      return { error: 'Auction is not running.' };
    }

    if (
      (room.auctionPhase === 'WAITING_FOR_FIRST_BID' || room.auctionPhase === 'FINALIZATION') &&
      room.phaseEndsAt
    ) {
      room.timerRemainingMs = Math.max(0, room.phaseEndsAt - Date.now());
      room.auctionTimer = Math.ceil(room.timerRemainingMs / 1000);
      room.phaseEndsAt = null;
    }

    room.status = 'PAUSED';
    this.clearRoomTimeouts(room);
    this.broadcast(room, 'ROOM_STATE');
    return { ok: true };
  }

  resumeAuction(room, clientId) {
    if (room.hostId !== clientId) {
      return { error: 'Only the host can resume the auction.' };
    }
    if (room.status !== 'PAUSED') {
      return { error: 'Auction is not paused.' };
    }
    room.status = 'AUCTION';

    if (room.auctionPhase === 'SOLD' || room.auctionPhase === 'UNSOLD') {
      this.advanceToNextPlayer(room);
    } else if (
      room.auctionPhase === 'WAITING_FOR_FIRST_BID' ||
      room.auctionPhase === 'FINALIZATION'
    ) {
      room.phaseEndsAt = Date.now() + Math.max(500, room.timerRemainingMs || 1000);
      this.broadcast(room, 'ROOM_STATE');
      this.scheduleAI(room);
    } else {
      // BIDDING_ACTIVE
      this.broadcast(room, 'ROOM_STATE');
      this.scheduleFinalization(room);
      this.scheduleAI(room);
    }
    return { ok: true };
  }

  endAuction(room, clientId) {
    if (room.hostId !== clientId) {
      return { error: 'Only the host can end the auction.' };
    }
    if (room.status !== 'AUCTION' && room.status !== 'PAUSED') {
      return { error: 'Auction is not active.' };
    }
    this.completeAuction(room);
    return { ok: true };
  }

  completeAuction(room) {
    if (room.intervalId) {
      clearInterval(room.intervalId);
      room.intervalId = null;
    }
    this.clearRoomTimeouts(room);

    room.status = 'COMPLETE';
    room.results = this.computeTeamRankings(room);
    this.broadcast(room, 'AUCTION_COMPLETE');
  }

  computeTeamRankings(room) {
    const rankings = Object.values(room.teamStates).map((team) => {
      const squad = team.squad;
      const squadCount = squad.length;

      if (squadCount === 0) {
        return {
          teamId: team.teamId,
          name: team.name,
          shortName: team.shortName,
          logo: team.logo,
          color: team.color,
          isAI: team.isAI,
          ownerName: team.ownerName,
          remainingPurse: team.remainingPurse,
          spent: team.spent,
          squadCount: 0,
          overallRating: 0,
          squadValue: 0,
          battingStrength: 0,
          bowlingStrength: 0,
          allRoundStrength: 0,
          squadDepth: 0,
          compositeScore: 0
        };
      }

      // Top 11 ratings form the core playing XI strength
      const sortedByRating = [...squad].sort((a, b) => b.rating - a.rating);
      const topXI = sortedByRating.slice(0, 11);
      const overallRating = Math.round(
        topXI.reduce((sum, p) => sum + p.rating, 0) / topXI.length
      );

      const batters = squad.filter((p) =>
        ['Opener', 'Middle Order', 'Finisher', 'Wicketkeeper', 'Emerging'].includes(p.role)
      );
      const bowlers = squad.filter((p) =>
        ['Fast Bowler', 'Death Bowler', 'Powerplay Bowler', 'Spinner'].includes(p.role)
      );
      const allRounders = squad.filter((p) => p.role === 'All-Rounder');

      const avg = (arr) =>
        arr.length ? Math.round(arr.reduce((s, p) => s + p.rating, 0) / arr.length) : 0;

      const battingStrength = Math.min(
        100,
        Math.round(avg(batters) * 0.75 + Math.min(batters.length, 5) * 4.5)
      );
      const bowlingStrength = Math.min(
        100,
        Math.round(avg(bowlers) * 0.75 + Math.min(bowlers.length, 5) * 4.5)
      );
      const allRoundStrength = Math.min(
        100,
        Math.round(avg(allRounders) * 0.75 + Math.min(allRounders.length, 3) * 8)
      );

      // Squad depth & balance (not money spent!)
      const rc = team.roleCounts;
      let balanceBonus = 0;
      if (rc.wicketkeepers >= 1) balanceBonus += 15;
      if (rc.batters >= 3) balanceBonus += 15;
      if (rc.fastBowlers >= 2) balanceBonus += 15;
      if (rc.spinners >= 1) balanceBonus += 10;
      if (rc.allRounders >= 2) balanceBonus += 15;
      const sizeScore = Math.min(30, Math.round((Math.min(squadCount, 15) / 15) * 30));
      const squadDepth = Math.min(100, balanceBonus + sizeScore);

      const compositeScore = Number(
        (
          overallRating * 0.35 +
          battingStrength * 0.20 +
          bowlingStrength * 0.20 +
          allRoundStrength * 0.10 +
          squadDepth * 0.15
        ).toFixed(1)
      );

      return {
        teamId: team.teamId,
        name: team.name,
        shortName: team.shortName,
        logo: team.logo,
        color: team.color,
        isAI: team.isAI,
        ownerName: team.ownerName,
        remainingPurse: team.remainingPurse,
        spent: team.spent,
        squadCount,
        overallRating,
        squadValue: team.spent,
        battingStrength,
        bowlingStrength,
        allRoundStrength,
        squadDepth,
        compositeScore
      };
    });

    rankings.sort((a, b) => {
      if (b.compositeScore !== a.compositeScore) return b.compositeScore - a.compositeScore;
      return b.overallRating - a.overallRating;
    });

    return rankings.map((r, idx) => ({ rank: idx + 1, ...r }));
  }
}

module.exports = new AuctionManager();
