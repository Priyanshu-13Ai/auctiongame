(function () {
  'use strict';

  const IPL_TEAMS = window.IPL_TEAMS || [];

  function resolveServerUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const paramUrl = params.get('server');
      if (paramUrl) {
        const clean = paramUrl.trim().replace(/\/+$/, '');
        localStorage.setItem('ipl_auction_server_url', clean);
        return clean;
      }
      if (window.AUCTION_SERVER_URL) return window.AUCTION_SERVER_URL;
      const saved = localStorage.getItem('ipl_auction_server_url');
      if (saved) return saved;
    } catch (_e) {}
    return undefined;
  }

  const serverUrl = resolveServerUrl();
  const socket = typeof window.io === 'function'
    ? window.io(serverUrl, {
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 4000
      })
    : {
        connected: false,
        on: () => {},
        emit: (_ev, _pl, cb) => {
          if (typeof cb === 'function') {
            cb({ ok: false, error: 'Live Socket.IO server not available on this host. Deploy on Render/Railway or set ?server=URL.' });
          }
        }
      };

  // Per-tab session ID so refreshing reconnects the same player,
  // while opening another tab acts as a separate player.
  function getClientId() {
    let id = sessionStorage.getItem('ipl_auction_client_id');
    if (!id) {
      id = 'cli_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      sessionStorage.setItem('ipl_auction_client_id', id);
    }
    return id;
  }

  const CLIENT_ID = getClientId();
  let formMode = 'create'; // 'create' | 'join'
  let selectedHomeTeamId = IPL_TEAMS[0] ? IPL_TEAMS[0].id : 'MI';
  let takenTeamsInJoinRoom = new Set();
  let currentRoomState = null;
  let activeRoomCode = sessionStorage.getItem('ipl_auction_room_code') || null;
  let soundEnabled = true;
  let audioCtx = null;
  let lastBidCount = 0;
  let lastCountdownSec = null;

  // ================= CURRENCY FORMATTER =================
  // Values from server are in integer Lakhs (100 = ₹1.00 Cr)
  function formatLakhs(lakhs) {
    if (!lakhs || lakhs <= 0) return '₹0 Cr';
    if (lakhs < 100) return `₹${lakhs} L`;
    const cr = lakhs / 100;
    return `₹${Number.isInteger(cr) ? cr : cr.toFixed(2).replace(/\.?0+$/, '')} Cr`;
  }

  // ================= SOUND ENGINE (OPTIONAL) =================
  function ensureAudioCtx() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSound(type) {
    if (!soundEnabled) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'bid') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'outbid') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.15);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (type === 'sold') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'unsold') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.25);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (type === 'countdown') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  }

  // ================= DOM HELPERS =================
  const $ = (id) => document.getElementById(id);

  function showView(viewId) {
    document.querySelectorAll('.view').forEach((el) => el.classList.remove('active'));
    $(viewId).classList.add('active');
  }

  function showToast(message, type = 'info') {
    const container = $('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3600);
  }

  function setConnectionBanner(visible, text = '') {
    const banner = $('connection-banner');
    if (visible) {
      $('connection-banner-text').textContent = text;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  // ================= HOME SCREEN =================
  function renderHomeTeamPicker() {
    const grid = $('home-team-grid');
    grid.innerHTML = IPL_TEAMS.map((t) => {
      const isTaken = formMode === 'join' && takenTeamsInJoinRoom.has(t.id);
      const selected = !isTaken && t.id === selectedHomeTeamId ? 'selected' : '';
      return `
        <button type="button" class="team-pick-btn ${selected} ${isTaken ? 'taken' : ''}" data-team-id="${t.id}" ${isTaken ? 'disabled' : ''}>
          <img src="${t.logo}" alt="${t.shortName}" />
          <span>${t.shortName}</span>
          ${isTaken ? '<span class="team-pick-taken-tag">Taken</span>' : ''}
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.team-pick-btn:not(:disabled)').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedHomeTeamId = btn.dataset.teamId;
        renderHomeTeamPicker();
      });
    });
  }

  function refreshJoinAvailability(code) {
    if (formMode !== 'join') return;
    const clean = (code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      takenTeamsInJoinRoom = new Set();
      renderHomeTeamPicker();
      return;
    }
    socket.emit('GET_ROOM_AVAILABILITY', { roomCode: clean }, (res) => {
      if (res && res.ok && res.availability) {
        takenTeamsInJoinRoom = new Set(res.availability.selectedTeams || []);
        if (takenTeamsInJoinRoom.has(selectedHomeTeamId)) {
          const firstAvail = IPL_TEAMS.find((t) => !takenTeamsInJoinRoom.has(t.id));
          if (firstAvail) selectedHomeTeamId = firstAvail.id;
        }
      } else {
        takenTeamsInJoinRoom = new Set();
      }
      renderHomeTeamPicker();
    });
  }

  function openRoomForm(mode) {
    formMode = mode;
    $('howto-card').classList.add('hidden');
    $('home-form-card').classList.remove('hidden');
    $('form-error').classList.add('hidden');

    takenTeamsInJoinRoom = new Set();
    if (mode === 'create') {
      $('form-card-title').textContent = 'Create Auction Room';
      $('join-code-group').classList.add('hidden');
      $('input-room-code').removeAttribute('required');
      $('btn-submit-room').textContent = 'Create Room';
    } else {
      $('form-card-title').textContent = 'Join Auction Room';
      $('join-code-group').classList.remove('hidden');
      $('input-room-code').setAttribute('required', 'required');
      $('btn-submit-room').textContent = 'Join Room';
      refreshJoinAvailability($('input-room-code').value);
    }
    renderHomeTeamPicker();
  }

  $('input-room-code').addEventListener('input', (e) => refreshJoinAvailability(e.target.value));
  $('btn-open-create').addEventListener('click', () => openRoomForm('create'));
  $('btn-open-join').addEventListener('click', () => openRoomForm('join'));
  $('btn-open-howto').addEventListener('click', () => {
    $('home-form-card').classList.add('hidden');
    $('howto-card').classList.remove('hidden');
  });
  $('btn-close-form').addEventListener('click', () => $('home-form-card').classList.add('hidden'));
  $('btn-close-howto').addEventListener('click', () => $('howto-card').classList.add('hidden'));

  $('room-form').addEventListener('submit', (e) => {
    e.preventDefault();
    ensureAudioCtx();
    const playerName = $('input-player-name').value.trim();
    const roomCode = $('input-room-code').value.trim().toUpperCase();
    const errEl = $('form-error');
    errEl.classList.add('hidden');

    if (!socket.connected) {
      errEl.textContent = 'Server unavailable. Waiting for connection...';
      errEl.classList.remove('hidden');
      return;
    }

    const eventName = formMode === 'create' ? 'CREATE_ROOM' : 'JOIN_ROOM';
    const payload = {
      playerName,
      teamId: selectedHomeTeamId,
      clientId: CLIENT_ID
    };
    if (formMode === 'join') payload.roomCode = roomCode;

    socket.emit(eventName, payload, (res) => {
      if (!res || !res.ok) {
        errEl.textContent = (res && res.error) || 'Unable to enter room.';
        errEl.classList.remove('hidden');
        if (res && res.code === 'TEAM_ALREADY_TAKEN') refreshJoinAvailability(roomCode);
        return;
      }
      activeRoomCode = res.state.roomCode;
      sessionStorage.setItem('ipl_auction_room_code', activeRoomCode);
      $('chat-messages').innerHTML = '';
      handleRoomState(res.state);
    });
  });

  // ================= LOBBY =================
  $('btn-copy-code').addEventListener('click', () => {
    if (!currentRoomState) return;
    navigator.clipboard?.writeText(currentRoomState.roomCode).then(() => {
      showToast(`Room code ${currentRoomState.roomCode} copied!`);
    }).catch(() => {
      showToast(`Room code: ${currentRoomState.roomCode}`);
    });
  });

  $('btn-leave-lobby').addEventListener('click', () => {
    socket.emit('LEAVE_ROOM', {}, () => {
      sessionStorage.removeItem('ipl_auction_room_code');
      activeRoomCode = null;
      currentRoomState = null;
      $('chat-messages').innerHTML = '';
      showView('view-home');
    });
  });

  $('btn-start-auction').addEventListener('click', () => {
    ensureAudioCtx();
    socket.emit('START_AUCTION', {}, (res) => {
      if (res && !res.ok) showToast(res.error, 'error');
    });
  });

  function renderLobby(state) {
    showView('view-lobby');
    $('lobby-room-code').textContent = state.roomCode;
    $('lobby-player-count').textContent = `${state.humanPlayers.length} / 10`;
    const noticeEl = document.querySelector('.lobby-notice');
    if (noticeEl) {
      noticeEl.textContent = state.humanPlayers.length === 1
        ? '1 human manager in room: AI bidding is ENABLED for the other 9 teams. If a second human joins, AI bidding turns OFF.'
        : `${state.humanPlayers.length} human managers in room: Human-only bidding (AI teams remain passive).`;
    }

    const myHuman = state.humanPlayers.find((h) => h.clientId === CLIENT_ID);
    const isHost = state.hostId === CLIENT_ID;

    const rosterGrid = $('lobby-roster-grid');
    rosterGrid.innerHTML = state.lobbyRoster.map((slot) => {
      const isMine = myHuman && myHuman.teamId === slot.teamId;
      const cls = isMine ? 'mine' : slot.taken ? 'taken' : 'available';
      const badge = slot.taken
        ? `<span class="badge badge-human">HUMAN</span>`
        : `<span class="badge badge-ai">AI</span>`;
      const hostBadge = slot.isHost ? `<span class="badge badge-host">HOST</span>` : '';
      const offlineBadge = slot.taken && !slot.connected ? `<span class="badge badge-offline">OFFLINE</span>` : '';
      const statusText = slot.taken
        ? `${escapeHtml(slot.ownerName)}`
        : 'Available (or AI Auto-Fill)';

      return `
        <div class="roster-card ${cls}" data-team-id="${slot.teamId}">
          <img src="${slot.logo}" alt="${slot.shortName}" />
          <div class="roster-info">
            <div class="roster-team-name">${escapeHtml(slot.name)}</div>
            <div class="roster-owner">${statusText}</div>
            <div style="display:flex;gap:4px;margin-top:4px;flex-wrap:wrap;">
              ${badge} ${hostBadge} ${offlineBadge}
            </div>
          </div>
        </div>
      `;
    }).join('');

    rosterGrid.querySelectorAll('.roster-card.available').forEach((card) => {
      card.addEventListener('click', () => {
        socket.emit('SELECT_TEAM', { teamId: card.dataset.teamId }, (res) => {
          if (res && !res.ok) showToast(res.error, 'error');
        });
      });
    });

    if (isHost) {
      $('lobby-host-controls').classList.remove('hidden');
      $('lobby-guest-wait').classList.add('hidden');
    } else {
      $('lobby-host-controls').classList.add('hidden');
      $('lobby-guest-wait').classList.remove('hidden');
    }
  }

  // ================= AUCTION CONTROLS =================
  $('btn-sound-toggle').addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    $('btn-sound-toggle').textContent = soundEnabled ? '🔊 On' : '🔇 Off';
    if (soundEnabled) ensureAudioCtx();
  });

  $('btn-place-bid').addEventListener('click', () => {
    ensureAudioCtx();
    socket.emit('BID', {}, (res) => {
      if (res && !res.ok) {
        showToast(res.error, 'error');
      }
    });
  });

  ['btn-jump-1', 'btn-jump-2'].forEach((id) => {
    $(id).addEventListener('click', (e) => {
      ensureAudioCtx();
      const amt = Number(e.currentTarget.dataset.amount);
      if (!amt) return;
      socket.emit('BID', { amount: amt }, (res) => {
        if (res && !res.ok) showToast(res.error, 'error');
      });
    });
  });

  $('btn-pause-auction').addEventListener('click', () => {
    socket.emit('PAUSE_AUCTION', {}, (res) => {
      if (res && !res.ok) showToast(res.error, 'error');
    });
  });

  $('btn-resume-auction').addEventListener('click', () => {
    socket.emit('RESUME_AUCTION', {}, (res) => {
      if (res && !res.ok) showToast(res.error, 'error');
    });
  });

  $('btn-end-auction').addEventListener('click', () => {
    socket.emit('END_AUCTION', {}, (res) => {
      if (res && !res.ok) showToast(res.error, 'error');
    });
  });

  // Right-panel tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      $(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  // Chat & reactions
  $('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('chat-input');
    const message = input.value.trim();
    if (!message) return;
    socket.emit('CHAT', { message }, (res) => {
      if (res && !res.ok) showToast(res.error, 'error');
    });
    input.value = '';
  });

  document.querySelectorAll('.btn-reaction').forEach((btn) => {
    btn.addEventListener('click', () => {
      socket.emit('CHAT', { reaction: btn.dataset.reaction });
    });
  });

  function appendChatMessage(msg) {
    const box = $('chat-messages');
    const line = document.createElement('div');
    line.className = 'chat-line';
    const content = msg.reaction ? `${escapeHtml(msg.reaction)}` : escapeHtml(msg.message);
    line.innerHTML = `<strong>${escapeHtml(msg.senderName)} (${escapeHtml(msg.teamId)}):</strong> ${content}`;
    box.appendChild(line);
    box.scrollTop = box.scrollHeight;
  }

  // History filters
  function populateFilterDropdowns() {
    const teamSelects = [$('filter-history-team'), $('results-filter-team')];
    const roleSelects = [$('filter-history-role'), $('results-filter-role')];
    const roles = ['Opener', 'Middle Order', 'Finisher', 'Wicketkeeper', 'All-Rounder', 'Fast Bowler', 'Death Bowler', 'Powerplay Bowler', 'Spinner', 'Emerging'];

    teamSelects.forEach((sel) => {
      if (sel.options.length > 1) return;
      IPL_TEAMS.forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = `${t.shortName} — ${t.name}`;
        sel.appendChild(opt);
      });
    });

    roleSelects.forEach((sel) => {
      if (sel.options.length > 1) return;
      roles.forEach((r) => {
        const opt = document.createElement('option');
        opt.value = r;
        opt.textContent = r;
        sel.appendChild(opt);
      });
    });
  }

  ['filter-history-team', 'filter-history-role', 'filter-history-price'].forEach((id) => {
    $(id).addEventListener('change', () => {
      if (currentRoomState) renderAuctionHistoryList(currentRoomState);
    });
  });

  ['results-filter-team', 'results-filter-role', 'results-filter-price'].forEach((id) => {
    $(id).addEventListener('change', () => {
      if (currentRoomState) renderResultsHistory(currentRoomState);
    });
  });

  function filterHistoryItems(history, teamVal, roleVal, priceVal) {
    return history.filter((item) => {
      if (teamVal !== 'ALL' && item.teamId !== teamVal) return false;
      if (roleVal !== 'ALL' && item.player.role !== roleVal) return false;
      if (priceVal === 'UNSOLD' && item.status !== 'UNSOLD') return false;
      if (priceVal !== 'ALL' && priceVal !== 'UNSOLD') {
        const minLakhs = Number(priceVal);
        if (item.status !== 'SOLD' || item.finalPrice < minLakhs) return false;
      }
      return true;
    });
  }

  function renderAuctionHistoryList(state) {
    const list = $('auction-history-list');
    const filtered = filterHistoryItems(
      state.auctionHistory || [],
      $('filter-history-team').value,
      $('filter-history-role').value,
      $('filter-history-price').value
    );

    if (filtered.length === 0) {
      list.innerHTML = '<div class="empty-muted">No matching auction lots.</div>';
      return;
    }

    list.innerHTML = filtered.map((item) => `
      <div class="list-row">
        <div class="list-row-main">
          <div class="list-row-title">${escapeHtml(item.player.name)}</div>
          <div class="list-row-sub">${escapeHtml(item.player.role)} · ${escapeHtml(item.player.category)}</div>
        </div>
        <div class="list-row-right">
          ${item.status === 'SOLD'
            ? `<span style="color:var(--gold)">${escapeHtml(item.shortName)} · ${formatLakhs(item.finalPrice)}</span>`
            : `<span style="color:var(--text-muted)">UNSOLD</span>`}
        </div>
      </div>
    `).join('');
  }

  function formatTimerSeconds(ms) {
    const secs = Math.max(0, (ms || 0) / 1000);
    return secs.toFixed(1);
  }

  function launchConfetti(teamColor) {
    const colors = [teamColor || '#f59e0b', '#22c55e', '#3b82f6', '#fbbf24', '#ffffff'];
    for (let i = 0; i < 28; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}vw`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = `${(Math.random() * 0.35).toFixed(2)}s`;
      piece.style.animationDuration = `${(1.3 + Math.random() * 0.8).toFixed(2)}s`;
      document.body.appendChild(piece);
      setTimeout(() => piece.remove(), 2400);
    }
  }

  function updateTimerDisplay(state) {
    const timerCircle = $('timer-circle');
    const timerValEl = $('auction-timer-value');
    const timerUnitEl = $('auction-timer-unit');
    const timerCapEl = $('auction-timer-caption');
    const timerBar = $('timer-progress-bar');
    const phase = state.auctionPhase || 'WAITING_FOR_FIRST_BID';

    timerCircle.classList.remove('urgent', 'live', 'finalization');
    if (timerBar) timerBar.className = 'timer-bar-fill';

    if (state.status === 'PAUSED') {
      if (phase === 'BIDDING_ACTIVE') {
        timerValEl.textContent = 'PAUSED';
        timerUnitEl.textContent = '';
        timerCapEl.textContent = 'Auction Paused';
      } else {
        timerValEl.textContent = formatTimerSeconds(state.timerRemainingMs);
        timerUnitEl.textContent = 's';
        timerCapEl.textContent = 'Paused';
      }
      return;
    }

    if (phase === 'WAITING_FOR_FIRST_BID') {
      timerValEl.textContent = formatTimerSeconds(state.timerRemainingMs);
      timerUnitEl.textContent = 's';
      timerCapEl.textContent = 'Waiting For First Bid';
      if (timerBar) {
        const pct = Math.max(0, Math.min(100, ((state.timerRemainingMs || 0) / 9000) * 100));
        timerBar.style.width = `${pct}%`;
      }
      if (state.timerRemainingMs <= 3000) {
        timerCircle.classList.add('urgent');
      }
    } else if (phase === 'BIDDING_ACTIVE') {
      timerValEl.textContent = '● LIVE';
      timerUnitEl.textContent = '';
      timerCapEl.textContent = 'Bidding Open';
      timerCircle.classList.add('live');
      if (timerBar) timerBar.classList.add('live');
    } else if (phase === 'FINALIZATION') {
      timerValEl.textContent = formatTimerSeconds(state.timerRemainingMs);
      timerUnitEl.textContent = 's';
      timerCapEl.textContent = 'Final Call · Going...';
      timerCircle.classList.add('finalization');
      if (timerBar) {
        timerBar.classList.add('finalization');
        const pct = Math.max(0, Math.min(100, ((state.timerRemainingMs || 0) / 10000) * 100));
        timerBar.style.width = `${pct}%`;
      }
      if (state.timerRemainingMs <= 3000) {
        timerCircle.classList.add('urgent');
      }
    } else if (phase === 'SOLD') {
      timerValEl.textContent = 'SOLD';
      timerUnitEl.textContent = '';
      timerCapEl.textContent = 'Hammer Down';
      if (timerBar) timerBar.style.width = '0%';
    } else if (phase === 'UNSOLD') {
      timerValEl.textContent = 'UNSOLD';
      timerUnitEl.textContent = '';
      timerCapEl.textContent = 'No First Bid';
      if (timerBar) timerBar.style.width = '0%';
    }
  }

  function renderAuction(state) {
    showView('view-auction');
    populateFilterDropdowns();

    const myHuman = state.humanPlayers.find((h) => h.clientId === CLIENT_ID);
    const myTeam = myHuman ? state.teamStates[myHuman.teamId] : null;
    const isHost = state.hostId === CLIENT_ID;
    const p = state.currentPlayer;
    const phase = state.auctionPhase || 'WAITING_FOR_FIRST_BID';

    // Top bar
    $('auction-room-code').textContent = state.roomCode;
    $('auction-progress-text').textContent = `Player ${state.auctionIndex + 1} / ${state.stats.totalPlayers}`;
    $('auction-stats-text').textContent =
      `Sold ${state.stats.soldCount} · Unsold ${state.stats.unsoldCount} · Remaining ${state.stats.remainingCount}`;
    $('auction-category-pill').textContent = p ? p.category : '—';

    // Host controls
    if (isHost) {
      $('host-auction-controls').classList.remove('hidden');
      if (state.status === 'PAUSED') {
        $('btn-pause-auction').classList.add('hidden');
        $('btn-resume-auction').classList.remove('hidden');
      } else {
        $('btn-pause-auction').classList.remove('hidden');
        $('btn-resume-auction').classList.add('hidden');
      }
    } else {
      $('host-auction-controls').classList.add('hidden');
    }

    // Status Banner
    const banner = $('auction-status-banner');
    banner.className = 'status-banner';
    const bidEntries = (state.bidHistory || []).filter((b) => b.type === 'BID' || !b.type);

    if (state.status === 'PAUSED') {
      banner.classList.add('status-paused');
      banner.textContent = 'PAUSED — Auction paused by host';
    } else if (phase === 'SOLD' && state.lastResolution) {
      banner.classList.add('status-sold');
      banner.textContent = `SOLD — ${state.lastResolution.teamName} for ${formatLakhs(state.lastResolution.price)}`;
    } else if (phase === 'UNSOLD') {
      banner.classList.add('status-unsold');
      banner.textContent = 'UNSOLD — No first bid placed';
    } else if (phase === 'FINALIZATION') {
      banner.classList.add('status-finalization');
      const leader = state.highestBidder ? `${state.highestBidder.shortName} at ${formatLakhs(state.currentBid)}` : '';
      banner.textContent = `FINAL CALL — Going once! ${leader} · Place a bid now to cancel countdown`;
    } else if (phase === 'WAITING_FOR_FIRST_BID') {
      banner.classList.add('status-waiting');
      banner.textContent = 'WAITING FOR FIRST BID — 9s window to open bidding';
    } else if (state.lastCancelledInfo && Date.now() - state.lastCancelledInfo.at < 2500) {
      banner.classList.add(
        state.highestBidder && myTeam && state.highestBidder.teamId === myTeam.teamId
          ? 'status-winning'
          : 'status-outbid'
      );
      banner.textContent = `FINAL CALL CANCELLED — ${state.lastCancelledInfo.shortName} bid ${formatLakhs(state.lastCancelledInfo.amount)} · BIDDING LIVE`;
    } else if (state.highestBidder && myTeam && state.highestBidder.teamId === myTeam.teamId) {
      banner.classList.add('status-winning');
      banner.textContent = `BIDDING LIVE — You hold the highest bid at ${formatLakhs(state.currentBid)}`;
    } else if (
      myTeam &&
      state.highestBidder &&
      bidEntries.some((b) => b.teamId === myTeam.teamId)
    ) {
      banner.classList.add('status-outbid');
      banner.textContent = `BIDDING LIVE — OUTBID! ${state.highestBidder.shortName} leads at ${formatLakhs(state.currentBid)}`;
    } else {
      banner.classList.add('status-winning');
      banner.textContent = 'BIDDING LIVE — Bidding is open';
    }

    // Current Player
    if (p) {
      $('player-avatar-img').src = p.photo;
      $('player-initials-badge').textContent = getInitials(p.name);
      $('player-rating-badge').textContent = p.rating;
      $('player-category-tag').textContent = p.category;
      $('player-role-tag').textContent = p.role;
      $('player-nation-tag').textContent = p.nationality;
      $('player-name').textContent = p.name;
      $('player-specialty').textContent = p.specialty;
      $('player-bat-style').textContent = p.battingStyle;
      $('player-bowl-style').textContent = p.bowlingStyle;
      $('player-base-price').textContent = formatLakhs(p.basePrice);
    }

    const stampEl = $('resolution-stamp');
    if (stampEl) {
      stampEl.className = 'resolution-stamp hidden';
      if (phase === 'SOLD' && state.lastResolution) {
        stampEl.textContent = `SOLD · ${state.lastResolution.shortName}`;
        stampEl.className = 'resolution-stamp stamp-sold';
      } else if (phase === 'UNSOLD') {
        stampEl.textContent = 'UNSOLD';
        stampEl.className = 'resolution-stamp stamp-unsold';
      }
    }

    // Bid & Timer
    const hasBid = Boolean(state.highestBidder);
    $('current-bid-label').textContent = hasBid ? 'CURRENT BID' : 'BASE PRICE';
    $('current-bid-value').textContent = hasBid
      ? formatLakhs(state.currentBid)
      : p ? formatLakhs(p.basePrice) : '₹0 Cr';
    $('highest-bidder-value').textContent = hasBid
      ? `${state.highestBidder.shortName} · ${state.highestBidder.ownerName}`
      : 'No bids yet';
    const bidderLogoEl = $('highest-bidder-logo');
    if (bidderLogoEl) {
      const bidderTeam = hasBid && state.teamStates ? state.teamStates[state.highestBidder.teamId] : null;
      if (bidderTeam && bidderTeam.logo) {
        bidderLogoEl.src = bidderTeam.logo;
        bidderLogoEl.classList.remove('hidden');
      } else {
        bidderLogoEl.classList.add('hidden');
      }
    }

    updateTimerDisplay(state);

    // Bid Button & After-my-bid purse
    const nextBid = hasBid ? state.nextMinBid : (p ? p.basePrice : 0);
    const bidBtn = $('btn-place-bid');

    const isHighest = Boolean(state.highestBidder && myTeam && state.highestBidder.teamId === myTeam.teamId);
    const hasPurse = Boolean(myTeam && myTeam.remainingPurse >= nextBid);
    const squadHasRoom = Boolean(myTeam && myTeam.squad.length < 25);
    const isBiddingOpen =
      phase === 'WAITING_FOR_FIRST_BID' ||
      phase === 'BIDDING_ACTIVE' ||
      phase === 'FINALIZATION';
    const timerOk = phase === 'BIDDING_ACTIVE' || (state.timerRemainingMs > 0);

    const canBid =
      socket.connected &&
      myTeam &&
      state.status === 'AUCTION' &&
      isBiddingOpen &&
      timerOk &&
      !isHighest &&
      hasPurse &&
      squadHasRoom;

    bidBtn.disabled = !canBid;

    // Jump bid buttons
    const jump1Amt = nextBid + (nextBid < 100 ? 30 : 50);
    const jump2Amt = nextBid + (nextBid < 100 ? 60 : 100);
    const j1 = $('btn-jump-1');
    const j2 = $('btn-jump-2');
    if (j1 && j2) {
      j1.dataset.amount = jump1Amt;
      j2.dataset.amount = jump2Amt;
      j1.textContent = `Jump ${formatLakhs(jump1Amt)}`;
      j2.textContent = `Jump ${formatLakhs(jump2Amt)}`;
      j1.disabled = !canBid || !myTeam || myTeam.remainingPurse < jump1Amt;
      j2.disabled = !canBid || !myTeam || myTeam.remainingPurse < jump2Amt;
    }

    // Broadcast Ticker
    const tickerTextEl = $('broadcast-ticker-text');
    if (tickerTextEl) {
      const soldItems = (state.auctionHistory || []).filter((h) => h.status === 'SOLD');
      if (soldItems.length === 0) {
        tickerTextEl.textContent = `${state.stats.totalPlayers} players in pool · ${state.aiBiddingEnabled ? '1 Human + 9 AI Rivals' : `${state.humanPlayers.length} Human Managers Live`}`;
      } else {
        const latest = soldItems[0];
        const topBuy = soldItems.reduce((best, cur) => (cur.finalPrice > best.finalPrice ? cur : best), soldItems[0]);
        tickerTextEl.textContent = `LATEST: ${latest.player.name} → ${latest.shortName} (${formatLakhs(latest.finalPrice)})  |  TOP BUY: ${topBuy.player.name} → ${topBuy.shortName} (${formatLakhs(topBuy.finalPrice)})`;
      }
    }

    if (!socket.connected) {
      bidBtn.textContent = 'Reconnecting...';
    } else if (state.status === 'COMPLETE') {
      bidBtn.textContent = 'Auction Ended';
    } else if (state.status === 'PAUSED') {
      bidBtn.textContent = 'Auction Paused';
    } else if (phase === 'SOLD' || phase === 'UNSOLD') {
      bidBtn.textContent = phase === 'SOLD' ? 'Sold' : 'Unsold';
    } else if (isHighest) {
      bidBtn.textContent = 'Highest Bidder';
    } else if (myTeam && !hasPurse) {
      bidBtn.textContent = 'Insufficient Purse';
    } else if (myTeam && !squadHasRoom) {
      bidBtn.textContent = 'Squad Full';
    } else {
      bidBtn.innerHTML = `Bid <span id="next-bid-amount">${formatLakhs(nextBid)}</span>`;
    }
    if (myTeam) {
      const afterBid = Math.max(0, myTeam.remainingPurse - nextBid);
      $('after-bid-purse').textContent = formatLakhs(afterBid);
      $('my-after-bid-purse').textContent = formatLakhs(afterBid);
    }

    // Current player bid log
    const bidLog = $('current-bid-history');
    if (!state.bidHistory || state.bidHistory.length === 0) {
      bidLog.innerHTML = '<div class="empty-muted">Waiting for first bid...</div>';
    } else {
      bidLog.innerHTML = state.bidHistory.map((b) => {
        if (b.type === 'FINAL_CALL') {
          return `<div class="bid-log-event event-final-call"><span>FINAL CALL</span><span>10s countdown started</span></div>`;
        }
        if (b.type === 'FINAL_CALL_CANCELLED') {
          return `<div class="bid-log-event event-cancelled"><span>FINAL CALL CANCELLED</span><span>${escapeHtml(b.shortName)} bid ${formatLakhs(b.amount)}</span></div>`;
        }
        if (b.type === 'NO_FURTHER_BIDS') {
          return `<div class="bid-log-event"><span>No further bids</span><span>Hammer down</span></div>`;
        }
        if (b.type === 'SOLD') {
          return `<div class="bid-log-event event-sold"><span>SOLD</span><span>${escapeHtml(b.shortName)} — ${formatLakhs(b.amount)}</span></div>`;
        }
        if (b.type === 'UNSOLD') {
          return `<div class="bid-log-event event-unsold"><span>UNSOLD</span><span>No first bid</span></div>`;
        }
        return `
          <div class="bid-log-item">
            <span><strong>${escapeHtml(b.shortName)}</strong> <span style="color:var(--text-muted)">· ${escapeHtml(b.ownerName)}</span></span>
            <strong>${formatLakhs(b.amount)}</strong>
          </div>
        `;
      }).join('');
    }

    // Right Panel: My Team
    if (myTeam) {
      const teamHeaderBlock = document.querySelector('.team-header-block');
      if (teamHeaderBlock && myTeam.color) {
        teamHeaderBlock.style.borderTop = `3px solid ${myTeam.color}`;
        teamHeaderBlock.style.background = `linear-gradient(180deg, ${myTeam.color}18 0%, transparent 65%)`;
      }
      $('my-team-logo').src = myTeam.logo;
      $('my-team-name').textContent = myTeam.name;
      $('my-user-name').textContent = myTeam.ownerName;
      $('my-squad-count').textContent = myTeam.squad.length;
      $('my-starting-purse').textContent = formatLakhs(myTeam.startingPurse);
      $('my-spent-purse').textContent = formatLakhs(myTeam.spent);
      $('my-remaining-purse').textContent = formatLakhs(myTeam.remainingPurse);
      $('rc-batters').textContent = myTeam.roleCounts.batters;
      $('rc-allrounders').textContent = myTeam.roleCounts.allRounders;
      $('rc-wk').textContent = myTeam.roleCounts.wicketkeepers;
      $('rc-pace').textContent = myTeam.roleCounts.fastBowlers;
      $('rc-spin').textContent = myTeam.roleCounts.spinners;

      const squadList = $('my-squad-list');
      if (myTeam.squad.length === 0) {
        squadList.innerHTML = '<div class="empty-muted">No players bought yet.</div>';
      } else {
        squadList.innerHTML = myTeam.squad.map((sp) => `
          <div class="list-row">
            <div class="list-row-main">
              <div class="list-row-title">${escapeHtml(sp.name)}</div>
              <div class="list-row-sub">${escapeHtml(sp.role)} · OVR ${sp.rating} · ${escapeHtml(sp.nationality)}</div>
            </div>
            <div class="list-row-right">${formatLakhs(sp.soldPrice)}</div>
          </div>
        `).join('');
      }
    }

    // All Teams list
    const allTeamsList = $('all-teams-list');
    allTeamsList.innerHTML = Object.values(state.teamStates).map((t) => `
      <div class="list-row">
        <img src="${t.logo}" alt="${t.shortName}" style="width:28px;height:28px;" />
        <div class="list-row-main">
          <div class="list-row-title">${escapeHtml(t.name)} ${t.isAI ? '<span class="badge badge-ai">AI</span>' : '<span class="badge badge-human">HUMAN</span>'}</div>
          <div class="list-row-sub">${escapeHtml(t.ownerName)} · Squad: ${t.squad.length}/25</div>
        </div>
        <div class="list-row-right">
          <div>${formatLakhs(t.remainingPurse)}</div>
          <div class="list-row-sub">Spent ${formatLakhs(t.spent)}</div>
        </div>
      </div>
    `).join('');

    // Upcoming & Pool
    const poolSummary = $('pool-category-summary');
    poolSummary.innerHTML = Object.entries(state.remainingByCategory || {}).map(([cat, count]) =>
      `<span class="pool-pill">${escapeHtml(cat)}: <strong>${count}</strong></span>`
    ).join('');

    const upcomingList = $('upcoming-players-list');
    if (!state.upcomingPlayers || state.upcomingPlayers.length === 0) {
      upcomingList.innerHTML = '<div class="empty-muted">No more upcoming players.</div>';
    } else {
      upcomingList.innerHTML = state.upcomingPlayers.map((up) => `
        <div class="list-row">
          <div class="list-row-main">
            <div class="list-row-title">${escapeHtml(up.name)}</div>
            <div class="list-row-sub">${escapeHtml(up.category)} · ${escapeHtml(up.role)} · OVR ${up.rating}</div>
          </div>
          <div class="list-row-right">${formatLakhs(up.basePrice)}</div>
        </div>
      `).join('');
    }

    renderAuctionHistoryList(state);
  }

  // ================= RESULTS VIEW =================
  function renderResultsHistory(state) {
    const tbody = $('results-history-tbody');
    const filtered = filterHistoryItems(
      state.auctionHistory || [],
      $('results-filter-team').value,
      $('results-filter-role').value,
      $('results-filter-price').value
    );

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-muted">No matching players.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map((item) => `
      <tr>
        <td><strong>${escapeHtml(item.player.name)}</strong></td>
        <td>${escapeHtml(item.player.category)}</td>
        <td>${escapeHtml(item.player.role)}</td>
        <td>${item.player.rating}</td>
        <td>${item.status === 'SOLD' ? escapeHtml(item.teamName) : 'UNSOLD'}</td>
        <td>${item.status === 'SOLD' ? formatLakhs(item.finalPrice) : '—'}</td>
      </tr>
    `).join('');
  }

  function renderResults(state) {
    showView('view-results');
    populateFilterDropdowns();

    const tbody = $('results-tbody');
    tbody.innerHTML = (state.results || []).map((r) => `
      <tr>
        <td><strong>#${r.rank}</strong></td>
        <td>
          <div class="team-cell">
            <img src="${r.logo}" alt="${r.shortName}" />
            <span>${escapeHtml(r.name)}</span>
          </div>
        </td>
        <td>${escapeHtml(r.ownerName)} ${r.isAI ? '<span class="badge badge-ai">AI</span>' : '<span class="badge badge-human">HUMAN</span>'}</td>
        <td>${r.squadCount}</td>
        <td>${formatLakhs(r.spent)}</td>
        <td>${formatLakhs(r.remainingPurse)}</td>
        <td><strong>${r.overallRating}</strong></td>
        <td>${r.battingStrength}</td>
        <td>${r.bowlingStrength}</td>
        <td>${r.allRoundStrength}</td>
        <td>${r.squadDepth}</td>
        <td><strong style="color:var(--gold)">${r.compositeScore}</strong></td>
      </tr>
    `).join('');

    renderResultsHistory(state);
  }

  $('btn-back-home').addEventListener('click', () => {
    socket.emit('LEAVE_ROOM', {}, () => {
      sessionStorage.removeItem('ipl_auction_room_code');
      activeRoomCode = null;
      currentRoomState = null;
      $('chat-messages').innerHTML = '';
      showView('view-home');
    });
  });

  // ================= STATE ROUTER =================
  function handleRoomState(state) {
    const prevBidCount = lastBidCount;
    const bidEntries = (state.bidHistory || []).filter((b) => b.type === 'BID' || !b.type);
    currentRoomState = state;
    lastBidCount = bidEntries.length;

    if (state.status === 'LOBBY') {
      renderLobby(state);
    } else if (state.status === 'AUCTION' || state.status === 'PAUSED') {
      renderAuction(state);
      if (state.chatMessages && $('chat-messages').children.length === 0 && state.chatMessages.length > 0) {
        state.chatMessages.forEach(appendChatMessage);
      }
      if (state.phase === 'BIDDING' && lastBidCount > prevBidCount && bidEntries.length > 0) {
        lastCountdownSec = null;
        const consoleCard = $('bid-console-card');
        if (consoleCard) {
          consoleCard.classList.remove('bid-flash');
          void consoleCard.offsetWidth;
          consoleCard.classList.add('bid-flash');
        }
        const myHuman = state.humanPlayers.find((h) => h.clientId === CLIENT_ID);
        const topBid = bidEntries[0];
        if (myHuman && topBid.teamId === myHuman.teamId) {
          playSound('bid');
        } else if (myHuman && bidEntries.some((b) => b.teamId === myHuman.teamId)) {
          playSound('outbid');
        } else {
          playSound('bid');
        }
      }
    } else if (state.status === 'COMPLETE') {
      renderResults(state);
    }
  }

  // ================= SOCKET LISTENERS =================
  socket.on('connect', () => {
    setConnectionBanner(false);
    if (activeRoomCode) {
      socket.emit('RECONNECT_ROOM', { roomCode: activeRoomCode, clientId: CLIENT_ID }, (res) => {
        if (res && res.ok) {
          handleRoomState(res.state);
          showToast('Reconnected to room!');
        } else {
          sessionStorage.removeItem('ipl_auction_room_code');
          activeRoomCode = null;
        }
      });
    }
  });

  socket.on('disconnect', () => {
    setConnectionBanner(true, 'Connection lost. Reconnecting...');
  });

  socket.on('connect_error', () => {
    setConnectionBanner(true, 'Server unavailable. Retrying...');
  });

  socket.on('ROOM_STATE', (state) => {
    handleRoomState(state);
  });

  socket.on('TIMER_TICK', (tick) => {
    if (!currentRoomState) return;
    if (tick && typeof tick.timerRemainingMs === 'number') {
      currentRoomState.auctionPhase = tick.auctionPhase;
      currentRoomState.timerRemainingMs = tick.timerRemainingMs;
      currentRoomState.auctionTimer = tick.auctionTimer;
      updateTimerDisplay(currentRoomState);
    }
    if (
      currentRoomState.status === 'AUCTION' &&
      (currentRoomState.auctionPhase === 'WAITING_FOR_FIRST_BID' ||
        currentRoomState.auctionPhase === 'FINALIZATION') &&
      currentRoomState.auctionTimer <= 3 &&
      currentRoomState.auctionTimer > 0 &&
      lastCountdownSec !== currentRoomState.auctionTimer
    ) {
      lastCountdownSec = currentRoomState.auctionTimer;
      playSound('countdown');
    }
  });

  socket.on('PLAYER_RESOLVED', (res) => {
    if (!res) return;
    if (res.status === 'SOLD') {
      playSound('sold');
      const team = currentRoomState && currentRoomState.teamStates ? currentRoomState.teamStates[res.teamId] : null;
      launchConfetti(team ? team.color : '#f59e0b');
    } else {
      playSound('unsold');
    }
  });

  socket.on('CHAT_MESSAGE', (msg) => {
    appendChatMessage(msg);
  });

  socket.on('PLAYER_NOTIFICATION', (note) => {
    if (note && note.message) {
      showToast(note.message, note.type === 'disconnected' ? 'warn' : 'info');
    }
  });

  // 3D Spotlight Card Tilt
  const heroCard = $('player-hero-card');
  if (heroCard) {
    heroCard.addEventListener('mousemove', (e) => {
      const rect = heroCard.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      heroCard.style.transform = `perspective(1100px) rotateY(${(x * 5).toFixed(2)}deg) rotateX(${(-y * 4).toFixed(2)}deg)`;
    });
    heroCard.addEventListener('mouseleave', () => {
      heroCard.style.transform = 'perspective(1100px) rotateY(0deg) rotateX(0deg)';
    });
  }

  // Init
  renderHomeTeamPicker();
  if (typeof window.io !== 'function') {
    setConnectionBanner(true, 'Live Socket.IO server required — deploy on Render/Railway or pass ?server=URL.');
  }
})();
