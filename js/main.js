(function () {
  const { Game, LEVELS, Audio } = window.EchoCourier;

  const SAVE_KEY = 'echo_courier_save_v1';
  let save = loadSave();

  const canvas = document.getElementById('game-canvas');
  const hud = document.getElementById('hud');
  const storySidebar = document.getElementById('story-sidebar');
  const storyFeed = document.getElementById('story-feed');
  const sidebarStatus = document.getElementById('sidebar-status');
  const statusStrip = document.getElementById('status-strip');
  const levelHint = document.getElementById('level-hint');
  const rageBanner = document.getElementById('rage-banner');
  const commsBanner = document.getElementById('comms-banner');
  const touchControls = document.getElementById('touch-controls');
  let touchEnabled = window.matchMedia('(pointer: coarse)').matches && window.innerWidth <= 900;
  let rageTimer = null;
  let commsTimer = null;

  const RAGE_QUIPS = {
    DRONE: ['DRONE INTERCEPTED YOU.', 'SECURITY SAYS: NOPE.', 'DODGE THAT NEXT TIME.'],
    TROLL: ['TROLL-BOT: "EZ CLAP LOL"', 'TROLL-BOT: "TOO SLOW, COURIER!"', 'TROLL-BOT: "SKILL ISSUE DETECTED."'],
    HUNTER: ['HUNTER-BOT GOT YOU!', 'BAIT HUNTERS WITH AN ECHO OR DASH!', 'HUNTER: "TARGET ELIMINATED."'],
    BLINKER: ['PHASE-BLINKER AMBUSH!', 'WATCH THE VIOLET SHIMMER BEFORE IT TELEPORTS!'],
    TURRET: ['TURRET COLLISION!', 'STAY OUT OF TURRET RANGE.'],
    PLASMA: ['HIT BY PLASMA BOLT!', 'DASH (SHIFT) OR USE AN ECHO TO BLOCK FIRE!'],
    LASER: ['LASER VAPORIZATION COMPLETE.', 'TOO SLOW, COURIER.', 'USE AN ECHO AS A SHIELD!'],
    SHOCK: ['HIGH VOLTAGE! WATCH YOUR STEP.', 'FRIED CIRCUITS.', 'TRY NOT TO STAND ON THAT.'],
    COLLAPSE: ['TIMELINE COLLAPSED!', 'OUT OF TIME — RESETTING!', 'FASTER! THE CORE IS UNSTABLE!'],
    HAZARD: ['TIMELINE TERMINATED.', 'SYSTEM RESET. TRY AGAIN.'],
  };

  const screens = {
    menu: document.getElementById('screen-menu'),
    intro: document.getElementById('screen-intro'),
    levels: document.getElementById('screen-levels'),
    story: document.getElementById('screen-story'),
    how: document.getElementById('screen-how'),
    pause: document.getElementById('screen-pause'),
    complete: document.getElementById('screen-complete'),
    victory: document.getElementById('screen-victory'),
  };

  const els = {
    hudLevel: document.getElementById('hud-level'),
    hudLevelName: document.getElementById('hud-level-name'),
    hudFragments: document.getElementById('hud-fragments'),
    hudEchoes: document.getElementById('hud-echoes'),
    hudTimer: document.getElementById('hud-timer'),
    hudFails: document.getElementById('hud-fails'),
    hudScore: document.getElementById('hud-score'),
    btnEcho: document.getElementById('btn-echo'),
    btnOverdrive: document.getElementById('btn-overdrive'),
    overdriveLabel: document.getElementById('overdrive-label'),
    muteIcon: document.getElementById('mute-icon'),
    levelsGrid: document.getElementById('levels-grid'),
    storyLogsList: document.getElementById('story-logs-list'),
    completeTitle: document.getElementById('complete-title'),
    completeStars: document.getElementById('complete-stars'),
    completeTime: document.getElementById('complete-time'),
    completeEchoes: document.getElementById('complete-echoes'),
    completeScore: document.getElementById('complete-score'),
    victoryScore: document.getElementById('victory-score'),
    victoryStars: document.getElementById('victory-stars'),
    victoryChips: document.getElementById('victory-chips'),
    toggleMusic: document.getElementById('toggle-music'),
    toggleSfx: document.getElementById('toggle-sfx'),
    toggleTouch: document.getElementById('toggle-touch'),
  };

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          unlocked: parsed.unlocked || 1,
          stars: parsed.stars || {},
          scores: parsed.scores || {},
          chips: parsed.chips || {},
          character: parsed.character || 'spectre',
        };
      }
    } catch (_) {}
    return { unlocked: 1, stars: {}, scores: {}, chips: {}, character: 'spectre' };
  }

  function persistSave() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (_) {}
  }

  function getTotalScore() {
    return Object.values(save.scores).reduce((sum, v) => sum + v, 0);
  }

  function getTotalStars() {
    return Object.values(save.stars).reduce((sum, v) => sum + v, 0);
  }

  function syncTouchVisibility(inGameplay) {
    touchControls.classList.toggle('hidden', !(inGameplay && touchEnabled));
  }

  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove('active'));
    if (name && screens[name]) {
      screens[name].classList.add('active');
      hud.classList.add('hidden');
      storySidebar.classList.add('hidden');
      statusStrip.classList.add('hidden');
      levelHint.classList.add('hidden');
      syncTouchVisibility(false);
      Game.setPaused(true);
    } else {
      hud.classList.remove('hidden');
      storySidebar.classList.remove('hidden');
      statusStrip.classList.remove('hidden');
      levelHint.classList.remove('hidden');
      syncTouchVisibility(true);
      Game.setPaused(false);
    }
  }

  function updateHud(snap) {
    if (!snap) return;
    els.hudLevel.textContent =
      String(snap.levelNum).padStart(2, '0') + ' / ' + String(snap.totalLevels).padStart(2, '0');
    els.hudLevelName.textContent = snap.levelName;
    els.hudFragments.textContent = snap.fragmentsCollected + ' / ' + snap.totalFragments;
    els.hudEchoes.textContent = snap.echoesRemaining + ' / ' + snap.maxEchoes;
    els.hudFails.textContent = String(snap.fails || 0);
    els.hudScore.textContent = String(getTotalScore());
    els.btnEcho.disabled = snap.echoesRemaining <= 0;
    levelHint.textContent = snap.hint || '';
  }

  function updateTimerHud(seconds, isOverdrive) {
    els.hudTimer.textContent = seconds.toFixed(1) + 's';
    els.hudTimer.classList.toggle('danger', isOverdrive && seconds <= 5);
  }

  function showRageQuip(reason, fails) {
    const list = RAGE_QUIPS[reason] || RAGE_QUIPS.HAZARD;
    const msg = list[Math.floor(Math.random() * list.length)];
    rageBanner.textContent = `${msg} [FAIL #${fails}]`;
    rageBanner.classList.remove('hidden');
    if (rageTimer) clearTimeout(rageTimer);
    rageTimer = setTimeout(() => rageBanner.classList.add('hidden'), 1800);
  }

  function renderLevelGrid() {
    els.levelsGrid.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const num = idx + 1;
      const unlocked = num <= save.unlocked;
      const stars = save.stars[num] || 0;
      const card = document.createElement('button');
      card.className = 'level-card' + (unlocked ? '' : ' locked');
      card.disabled = !unlocked;
      card.innerHTML = `
        <div class="level-num">${String(num).padStart(2, '0')}</div>
        <div class="level-name">${lvl.name}</div>
        <div class="level-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      `;
      if (unlocked) {
        card.addEventListener('click', () => {
          Audio.playClick();
          startLevel(idx);
        });
      }
      els.levelsGrid.appendChild(card);
    });
  }

  function showComms(text, isStory = false, duration = 4200) {
    if (!text) return;
    commsBanner.textContent = text;
    commsBanner.classList.toggle('story-mode', isStory);
    commsBanner.classList.remove('hidden');
    if (commsTimer) clearTimeout(commsTimer);
    commsTimer = setTimeout(() => commsBanner.classList.add('hidden'), duration);
  }

  function renderStoryLogs() {
    els.storyLogsList.innerHTML = '';
    LEVELS.forEach((lvl) => {
      if (!lvl.chipStory) return;
      const unlocked = Boolean(save.chips[lvl.id]);
      const item = document.createElement('div');
      item.className = 'log-item' + (unlocked ? '' : ' locked');
      item.textContent = unlocked
        ? `[SECTOR ${String(lvl.id).padStart(2, '0')}] ${lvl.chipStory}`
        : `[SECTOR ${String(lvl.id).padStart(2, '0')}] ??? (Recover Holo-Chip in Sector ${lvl.id} to decrypt)`;
      els.storyLogsList.appendChild(item);
    });
  }

  const loggedEvents = new Set();

  function clearStoryFeed() {
    loggedEvents.clear();
    storyFeed.innerHTML = '';
  }

  function appendStoryEntry(key, tag, text, isChip = false) {
    if (!text || loggedEvents.has(key)) return;
    loggedEvents.add(key);
    const entry = document.createElement('div');
    entry.className = 'story-entry' + (isChip ? ' chip' : '');
    entry.innerHTML = `<span class="entry-tag">${tag}</span>${text}`;
    storyFeed.appendChild(entry);
    storyFeed.scrollTop = storyFeed.scrollHeight;
  }

  function startLevel(idx) {
    Audio.unlock();
    Audio.startMusic();
    Game.loadLevel(idx);
    showScreen(null);
    const lvl = LEVELS[idx];
    document.querySelector('.sidebar-callsign').textContent = 'COURIER // ' + Game.getCharacter().toUpperCase();
    sidebarStatus.textContent = Game.isOverdrive() ? 'OVERDRIVE ACTIVE' : 'ANCHOR: STABLE';
    sidebarStatus.classList.toggle('overdrive', Game.isOverdrive());
    if (lvl && lvl.story) {
      appendStoryEntry(`sector-${lvl.id}`, `SECTOR ${String(lvl.id).padStart(2, '0')} // ${lvl.name}`, lvl.story, false);
      showComms(lvl.story, true, 5200);
    }
  }

  function handleLevelComplete(result) {
    const num = result.levelIndex + 1;
    if (num >= save.unlocked && num < LEVELS.length) {
      save.unlocked = num + 1;
    }
    save.stars[num] = Math.max(save.stars[num] || 0, result.stars);
    save.scores[num] = Math.max(save.scores[num] || 0, result.score);
    persistSave();

    if (result.levelIndex >= LEVELS.length - 1) {
      els.victoryScore.textContent = String(getTotalScore());
      els.victoryStars.textContent = getTotalStars() + ' / ' + LEVELS.length * 3;
      els.victoryChips.textContent = Object.keys(save.chips).length + ' / 6';
      showScreen('victory');
      return;
    }

    els.completeTitle.textContent = result.level.name;
    els.completeStars.textContent = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
    els.completeTime.textContent = result.time.toFixed(1) + 's';
    els.completeEchoes.textContent = String(result.echoesUsed);
    els.completeScore.textContent = String(result.score);
    showScreen('complete');
  }

  // Initialize Game Engine
  Game.setCharacter(save.character);
  document.querySelectorAll('.char-card').forEach((card) => {
    card.classList.toggle('active', card.dataset.char === save.character);
    card.addEventListener('click', () => {
      Audio.playClick();
      const ch = card.dataset.char;
      save.character = ch;
      persistSave();
      Game.setCharacter(ch);
      document.querySelectorAll('.char-card').forEach((c) => c.classList.toggle('active', c === card));
    });
  });

  Game.init(canvas, {
    onHudUpdate: updateHud,
    onTimerUpdate: updateTimerHud,
    onHazardHit: showRageQuip,
    onChipCollected: (levelId, chipStory) => {
      save.chips[levelId] = true;
      persistSave();
      els.hudScore.textContent = String(getTotalScore());
      appendStoryEntry(`chip-${levelId}`, `HOLO-CHIP // SECTOR ${String(levelId).padStart(2, '0')}`, chipStory, true);
      showComms('HOLO-CHIP (+300) // ' + chipStory, false, 5200);
    },
    onLevelComplete: handleLevelComplete,
  });
  Game.loadLevel(0);
  Game.setPaused(true);

  // Touch detection
  els.toggleTouch.checked = touchEnabled;
  syncTouchVisibility(false);

  // Menu & Modal Buttons
  document.getElementById('btn-play').addEventListener('click', () => {
    Audio.playClick();
    const targetIdx = Math.min(save.unlocked - 1, LEVELS.length - 1);
    if (targetIdx === 0 && !save.stars[1]) {
      showScreen('intro');
    } else {
      startLevel(targetIdx);
    }
  });

  document.getElementById('btn-intro-start').addEventListener('click', () => {
    Audio.playClick();
    startLevel(0);
  });

  els.btnOverdrive.addEventListener('click', () => {
    Audio.playClick();
    const next = !Game.isOverdrive();
    Game.setOverdrive(next);
    els.btnOverdrive.classList.toggle('active', next);
    els.btnOverdrive.setAttribute('aria-pressed', String(next));
    els.overdriveLabel.textContent = next ? 'ON (2× SCORE)' : 'OFF';
  });

  document.getElementById('btn-levels').addEventListener('click', () => {
    Audio.playClick();
    renderLevelGrid();
    showScreen('levels');
  });

  document.getElementById('btn-story').addEventListener('click', () => {
    Audio.playClick();
    renderStoryLogs();
    showScreen('story');
  });

  document.getElementById('btn-story-back').addEventListener('click', () => {
    Audio.playClick();
    showScreen('menu');
  });

  document.getElementById('btn-how').addEventListener('click', () => {
    Audio.playClick();
    showScreen('how');
  });

  document.getElementById('btn-levels-back').addEventListener('click', () => {
    Audio.playClick();
    showScreen('menu');
  });

  document.getElementById('btn-how-back').addEventListener('click', () => {
    Audio.playClick();
    showScreen('menu');
  });

  document.getElementById('btn-how-start').addEventListener('click', () => {
    Audio.playClick();
    startLevel(0);
  });

  // HUD Buttons
  document.getElementById('btn-pause').addEventListener('click', () => {
    Audio.playClick();
    showScreen('pause');
  });

  els.btnEcho.addEventListener('click', () => Game.deployEcho());
  document.getElementById('btn-clear-echo').addEventListener('click', () => Game.clearEchoes());
  document.getElementById('btn-restart').addEventListener('click', () => {
    Audio.playClick();
    if (Game.getCurrentLevelIndex() === 0) clearStoryFeed();
    Game.restartLevel();
    const lvl = LEVELS[Game.getCurrentLevelIndex()];
    if (lvl && lvl.story) {
      appendStoryEntry(`sector-${lvl.id}`, `SECTOR ${String(lvl.id).padStart(2, '0')} // ${lvl.name}`, lvl.story, false);
    }
  });

  document.getElementById('btn-mute').addEventListener('click', () => {
    const next = !Audio.isMuted();
    Audio.setMuted(next);
    els.muteIcon.textContent = next ? '🔇' : '🔊';
  });

  // Pause Menu
  document.getElementById('btn-resume').addEventListener('click', () => {
    Audio.playClick();
    showScreen(null);
  });

  document.getElementById('btn-pause-restart').addEventListener('click', () => {
    Audio.playClick();
    if (Game.getCurrentLevelIndex() === 0) clearStoryFeed();
    Game.restartLevel();
    showScreen(null);
    const lvl = LEVELS[Game.getCurrentLevelIndex()];
    if (lvl && lvl.story) {
      appendStoryEntry(`sector-${lvl.id}`, `SECTOR ${String(lvl.id).padStart(2, '0')} // ${lvl.name}`, lvl.story, false);
    }
  });

  document.getElementById('btn-pause-levels').addEventListener('click', () => {
    Audio.playClick();
    renderLevelGrid();
    showScreen('levels');
  });

  document.getElementById('btn-pause-menu').addEventListener('click', () => {
    Audio.playClick();
    clearStoryFeed();
    showScreen('menu');
  });

  els.toggleMusic.addEventListener('change', (e) => Audio.setMusicEnabled(e.target.checked));
  els.toggleSfx.addEventListener('change', (e) => Audio.setSfxEnabled(e.target.checked));
  els.toggleTouch.addEventListener('change', (e) => {
    touchEnabled = e.target.checked;
    const inGameplay = !hud.classList.contains('hidden');
    syncTouchVisibility(inGameplay);
  });

  // Complete & Victory Modals
  document.getElementById('btn-next-level').addEventListener('click', () => {
    Audio.playClick();
    startLevel(Game.getCurrentLevelIndex() + 1);
  });

  document.getElementById('btn-replay-level').addEventListener('click', () => {
    Audio.playClick();
    startLevel(Game.getCurrentLevelIndex());
  });

  document.getElementById('btn-victory-levels').addEventListener('click', () => {
    Audio.playClick();
    renderLevelGrid();
    showScreen('levels');
  });

  document.getElementById('btn-victory-menu').addEventListener('click', () => {
    Audio.playClick();
    clearStoryFeed();
    showScreen('menu');
  });

  // Keyboard Controls
  const KEY_MAP = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
  };

  window.addEventListener('keydown', (e) => {
    if (e.code in KEY_MAP) {
      if (!Game.isPaused()) e.preventDefault();
      Game.setInput(KEY_MAP[e.code], true);
      return;
    }

    if (e.code === 'Space' || e.code === 'KeyE') {
      if (!Game.isPaused()) {
        e.preventDefault();
        Game.deployEcho();
      }
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!Game.isPaused()) {
        e.preventDefault();
        Game.dash();
      }
    } else if (e.code === 'KeyC') {
      if (!Game.isPaused()) Game.clearEchoes();
    } else if (e.code === 'KeyR') {
      if (!Game.isPaused()) Game.restartLevel();
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screens.pause.classList.contains('active')) {
        showScreen(null);
      } else if (hud && !hud.classList.contains('hidden')) {
        showScreen('pause');
      }
    } else if (e.code === 'KeyM') {
      const next = !Audio.isMuted();
      Audio.setMuted(next);
      els.muteIcon.textContent = next ? '🔇' : '🔊';
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code in KEY_MAP) {
      Game.setInput(KEY_MAP[e.code], false);
    }
  });

  window.addEventListener('blur', () => {
    Game.clearInputs();
  });

  // Touch D-pad & Action Buttons
  document.querySelectorAll('.dpad-btn').forEach((btn) => {
    const dir = btn.dataset.dir;
    const press = (ev) => {
      ev.preventDefault();
      btn.classList.add('pressed');
      Game.setInput(dir, true);
    };
    const release = (ev) => {
      ev.preventDefault();
      btn.classList.remove('pressed');
      Game.setInput(dir, false);
    };
    btn.addEventListener('touchstart', press, { passive: false });
    btn.addEventListener('touchend', release, { passive: false });
    btn.addEventListener('touchcancel', release, { passive: false });
    btn.addEventListener('mousedown', press);
    btn.addEventListener('mouseup', release);
    btn.addEventListener('mouseleave', release);
  });

  document.getElementById('touch-echo').addEventListener('click', () => Game.deployEcho());
  document.getElementById('touch-dash').addEventListener('click', () => Game.dash());
  document.getElementById('touch-clear').addEventListener('click', () => Game.clearEchoes());
  document.getElementById('touch-restart').addEventListener('click', () => Game.restartLevel());
})();
