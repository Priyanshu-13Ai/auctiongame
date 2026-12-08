const PERSONALITIES = ['Aggressive', 'Balanced', 'Conservative', 'Specialist', 'Risk Taker'];
const SPECIALTY_FOCUSES = ['Batters', 'Fast Bowlers', 'All-Rounders', 'Wicketkeepers', 'Spinners'];

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295; // 0..1
}

function getRoleBucket(role) {
  if (role === 'Wicketkeeper') return 'wicketkeepers';
  if (role === 'All-Rounder') return 'allRounders';
  if (role === 'Spinner') return 'spinners';
  if (role === 'Fast Bowler' || role === 'Death Bowler' || role === 'Powerplay Bowler') return 'fastBowlers';
  return 'batters';
}

class AIManager {
  assignPersonality(index) {
    const personality = PERSONALITIES[index % PERSONALITIES.length];
    const specialtyFocus =
      personality === 'Specialist'
        ? SPECIALTY_FOCUSES[index % SPECIALTY_FOCUSES.length]
        : null;
    return { personality, specialtyFocus };
  }

  getBaseValuation(player) {
    const r = player.rating;
    let val = 80;
    if (r >= 95) val = 1850;
    else if (r >= 92) val = 1450;
    else if (r >= 90) val = 1150;
    else if (r >= 87) val = 800;
    else if (r >= 84) val = 500;
    else if (r >= 80) val = 260;
    else val = 120;

    if (player.category === 'Marquee') val *= 1.15;
    if (player.role === 'Death Bowler' || player.role === 'Wicketkeeper') val *= 1.08;
    return Math.max(val, player.basePrice * 1.1);
  }

  computeTeamMaxValuation(room, team, player) {
    let val = this.getBaseValuation(player);
    const bucket = getRoleBucket(player.role);
    const counts = team.roleCounts;

    // Squad gap analysis
    if (bucket === 'wicketkeepers') {
      if (counts.wicketkeepers === 0) val *= 1.35;
      else if (counts.wicketkeepers >= 2) val *= 0.55;
    } else if (bucket === 'fastBowlers') {
      if (counts.fastBowlers < 3) val *= 1.22;
      else if (counts.fastBowlers >= 6) val *= 0.6;
    } else if (bucket === 'spinners') {
      if (counts.spinners < 2) val *= 1.2;
      else if (counts.spinners >= 4) val *= 0.6;
    } else if (bucket === 'allRounders') {
      if (counts.allRounders < 2) val *= 1.22;
      else if (counts.allRounders >= 5) val *= 0.65;
    } else if (bucket === 'batters') {
      if (counts.batters < 3) val *= 1.2;
      else if (counts.batters >= 7) val *= 0.65;
    }

    // Squad size tapering
    if (team.squad.length >= 20) val *= 0.5;
    else if (team.squad.length >= 16) val *= 0.72;

    // Personality modifiers
    switch (team.personality) {
      case 'Aggressive':
        val *= 1.22;
        break;
      case 'Conservative':
        val *= 0.80;
        break;
      case 'Risk Taker':
        val *= player.rating >= 90 || player.category === 'Marquee' ? 1.30 : 1.05;
        break;
      case 'Specialist':
        if (
          (team.specialtyFocus === 'Batters' && bucket === 'batters') ||
          (team.specialtyFocus === 'Fast Bowlers' && bucket === 'fastBowlers') ||
          (team.specialtyFocus === 'Spinners' && bucket === 'spinners') ||
          (team.specialtyFocus === 'All-Rounders' && bucket === 'allRounders') ||
          (team.specialtyFocus === 'Wicketkeepers' && bucket === 'wicketkeepers')
        ) {
          val *= 1.28;
        } else {
          val *= 0.86;
        }
        break;
      case 'Balanced':
      default:
        break;
    }

    // Consistent per-team-per-player affinity (0.82 .. 1.18) so AI stops bidding naturally
    const affinity = 0.82 + hashString(`${room.roomCode}:${team.teamId}:${player.id}`) * 0.36;
    val *= affinity;

    // Reserve minimum purse for remaining minimum squad slots (aim for at least 11 players)
    const minSlotsNeeded = Math.max(0, 11 - team.squad.length - 1);
    const minReserve = minSlotsNeeded * 30;
    const maxAffordable = Math.max(0, team.remainingPurse - minReserve);

    return Math.min(Math.round(val), maxAffordable);
  }

  evaluateAndBid(room, placeBidFn) {
    if (
      !room.aiBiddingEnabled ||
      room.status !== 'AUCTION' ||
      room.phase !== 'BIDDING' ||
      !room.currentPlayer ||
      room.soldLock
    ) {
      return null;
    }

    const activePhases = ['WAITING_FOR_FIRST_BID', 'BIDDING_ACTIVE', 'FINALIZATION'];
    if (!activePhases.includes(room.auctionPhase)) {
      return null;
    }

    const player = room.currentPlayer;
    const nextBid = room.highestBidder ? room.nextMinBid : player.basePrice;

    const candidates = [];
    for (const team of Object.values(room.teamStates)) {
      if (!team.isAI) continue;
      if (room.highestBidder && room.highestBidder.teamId === team.teamId) continue;
      if (team.squad.length >= 25) continue;
      if (team.remainingPurse < nextBid) continue;

      const maxVal = this.computeTeamMaxValuation(room, team, player);
      if (maxVal >= nextBid) {
        candidates.push({
          team,
          margin: maxVal - nextBid
        });
      }
    }

    if (candidates.length === 0) return null;

    // Pick the AI team with the strongest desire/margin for this player
    candidates.sort((a, b) => b.margin - a.margin);
    const top = candidates[0];

    // Occasionally let a tight-margin AI hesitate during BIDDING_ACTIVE so it can jump in during FINALIZATION
    if (
      room.auctionPhase === 'BIDDING_ACTIVE' &&
      top.margin <= 100 &&
      Math.random() < 0.18
    ) {
      return null;
    }

    return placeBidFn(room, top.team.teamId, nextBid);
  }
}

module.exports = new AIManager();
