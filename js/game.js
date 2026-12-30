window.EchoCourier = window.EchoCourier || {};

window.EchoCourier.Game = (function () {
  const { TILE, COLS, ROWS, render } = window.EchoCourier.Renderer;
  const LEVELS = window.EchoCourier.LEVELS;
  const Audio = window.EchoCourier.Audio;

  const PLAYER_SPEED = 115; // px/sec
  const PLAYER_RADIUS = 9;

  let canvas = null;
  let ctx = null;
  let rafId = null;
  let lastTime = 0;
  let paused = true;
  let overdrive = false;
  let character = 'spectre';
  let currentLevelIndex = 0;
  let callbacks = {};
  let totalFails = 0;

  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
  };

  let state = null;

  function createEmptyState(level) {
    const grid = level.grid.map((row) => row.split(''));
    let spawn = { x: 48, y: 48 };
    const fragments = [];
    const chips = [];
    const crates = [];

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = grid[r][c];
        const cx = c * TILE + TILE / 2;
        const cy = r * TILE + TILE / 2;
        if (ch === 'S') {
          spawn = { x: cx, y: cy };
        } else if (ch === '*') {
          fragments.push({ x: c, y: r, collected: false });
          grid[r][c] = '.';
        } else if (ch === '+') {
          chips.push({ x: c, y: r, collected: false });
          grid[r][c] = '.';
        } else if (ch === 'O') {
          crates.push({
            tx: c,
            ty: r,
            px: cx,
            py: cy,
            targetPx: cx,
            targetPy: cy,
            moving: false,
          });
          grid[r][c] = '.';
        }
      }
    }

    const drones = (level.drones || []).map((d) => {
      const first = d.waypoints[0];
      return {
        type: d.type || 'patrol',
        waypoints: d.waypoints,
        speed: (d.speed || 2.2) * TILE * (overdrive ? 1.35 : 1),
        wpIndex: d.waypoints.length > 1 ? 1 : 0,
        px: first.x * TILE + TILE / 2,
        py: first.y * TILE + TILE / 2,
        chasing: false,
        stunTime: 0,
        fireCooldown: 0.8 + Math.random() * 0.6,
        blinkTimer: d.speed || 2.5,
        taunt: '',
        tauntTimer: 0,
      };
    });

    const lasers = (level.lasers || []).map((l) => ({
      x: l.x,
      y: l.y,
      dir: l.dir,
      pulse: l.pulse ? l.pulse / (overdrive ? 1.35 : 1) : 0,
      active: true,
      endPx: null,
    }));

    const timeLimit = overdrive ? Math.max(10, Math.round((level.parTime || 25) * 1.15)) : 0;

    const effectiveMaxEchoes =
      character === 'spectre' && level.maxEchoes > 0 ? level.maxEchoes + 1 : level.maxEchoes;

    return {
      level,
      character,
      maxEchoes: effectiveMaxEchoes,
      overdrive,
      timeLimit,
      timeRemaining: timeLimit,
      grid,
      spawn,
      player: {
        x: spawn.x,
        y: spawn.y,
        facing: 'down',
        walkTime: 0,
        hitCooldown: 0,
        dashTime: 0,
        dashCooldown: 0,
        shield: character === 'aegis' ? 1 : 0,
      },
      currentRecording: [],
      echoes: [],
      echoesUsed: 0,
      plates: { a: false, b: false, c: false },
      prevPlates: { a: false, b: false, c: false },
      toggleState: false,
      toggleOccupants: new Set(),
      fragments,
      totalFragments: fragments.length,
      fragmentsCollected: 0,
      chips,
      chipsCollected: 0,
      crates,
      drones,
      lasers,
      projectiles: [],
      particles: [],
      afterimages: [],
      deathMarker: null,
      flash: 0,
      levelTime: 0,
      shake: 0,
      won: false,
    };
  }

  function spawnParticles(x, y, color, count = 10, speed = 70) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.7) * speed;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2 + Math.floor(Math.random() * 3),
        color,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
      });
    }
  }

  function isTileSolidForEntity(tx, ty, ignoreCrates = false) {
    if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return true;
    const ch = state.grid[ty][tx];
    if (ch === '#') return true;
    if (ch === 'A' && !state.plates.a) return true;
    if (ch === 'B' && !state.plates.b) return true;
    if (ch === 'C' && !state.plates.c) return true;
    if (ch === 'T' && !state.toggleState) return true;
    if (!ignoreCrates) {
      for (const cr of state.crates) {
        if (cr.tx === tx && cr.ty === ty) return true;
      }
    }
    return false;
  }

  function tryPushCrate(crate, dx, dy) {
    if (crate.moving) return false;
    const ntx = crate.tx + dx;
    const nty = crate.ty + dy;
    if (isTileSolidForEntity(ntx, nty, false)) return false;
    // Do not push crates onto Shock Floors or Exit
    const destCh = state.grid[nty][ntx];
    if (destCh === 'X' || destCh === 'E') return false;

    crate.tx = ntx;
    crate.ty = nty;
    crate.targetPx = ntx * TILE + TILE / 2;
    crate.targetPy = nty * TILE + TILE / 2;
    crate.moving = true;
    Audio.playCrate();
    return true;
  }

  function canOccupy(px, py, allowPush = false, moveDx = 0, moveDy = 0) {
    const left = Math.floor((px - PLAYER_RADIUS) / TILE);
    const right = Math.floor((px + PLAYER_RADIUS) / TILE);
    const top = Math.floor((py - PLAYER_RADIUS) / TILE);
    const bottom = Math.floor((py + PLAYER_RADIUS) / TILE);

    for (let ty = top; ty <= bottom; ty++) {
      for (let tx = left; tx <= right; tx++) {
        // Check crate push
        for (const cr of state.crates) {
          if (cr.tx === tx && cr.ty === ty) {
            if (allowPush && (moveDx !== 0 || moveDy !== 0)) {
              if (tryPushCrate(cr, moveDx, moveDy)) {
                return true;
              }
            }
            return false;
          }
        }
        if (isTileSolidForEntity(tx, ty, true)) {
          return false;
        }
      }
    }
    return true;
  }

  function movePlayer(dt) {
    if (state.player.dashCooldown > 0) {
      state.player.dashCooldown = Math.max(0, state.player.dashCooldown - dt);
    }
    if (state.player.dashTime > 0) {
      state.player.dashTime = Math.max(0, state.player.dashTime - dt);
      state.afterimages.push({
        x: state.player.x,
        y: state.player.y,
        life: 0.2,
        maxLife: 0.2,
      });
    }

    if (state.player.hitCooldown > 0) {
      state.player.hitCooldown = Math.max(0, state.player.hitCooldown - dt);
      return;
    }

    let vx = 0;
    let vy = 0;
    if (input.left) vx -= 1;
    if (input.right) vx += 1;
    if (input.up) vy -= 1;
    if (input.down) vy += 1;

    if (vx !== 0 && vy !== 0) {
      const inv = 1 / Math.SQRT2;
      vx *= inv;
      vy *= inv;
    }

    if (vx !== 0 || vy !== 0) {
      if (Math.abs(vx) >= Math.abs(vy)) {
        state.player.facing = vx > 0 ? 'right' : 'left';
      } else {
        state.player.facing = vy > 0 ? 'down' : 'up';
      }
      state.player.walkTime += dt;
    } else if (state.player.dashTime > 0) {
      // Dash forward in facing direction even if no directional key is held
      if (state.player.facing === 'left') vx = -1;
      else if (state.player.facing === 'right') vx = 1;
      else if (state.player.facing === 'up') vy = -1;
      else vy = 1;
    }

    const charMult = state.character === 'volt' ? 1.2 : 1;
    const speedMult = (state.player.dashTime > 0 ? 2.6 : 1) * charMult;
    const stepX = vx * PLAYER_SPEED * speedMult * dt;
    const stepY = vy * PLAYER_SPEED * speedMult * dt;

    if (stepX !== 0) {
      const nextX = state.player.x + stepX;
      if (canOccupy(nextX, state.player.y, true, Math.sign(stepX), 0)) {
        state.player.x = nextX;
      } else {
        // Corner slide assist
        const centerTileY = Math.floor(state.player.y / TILE) * TILE + TILE / 2;
        const diffY = centerTileY - state.player.y;
        if (Math.abs(diffY) > 1 && Math.abs(diffY) < 12) {
          const slideY = state.player.y + Math.sign(diffY) * PLAYER_SPEED * 0.7 * dt;
          if (canOccupy(state.player.x, slideY)) state.player.y = slideY;
        }
      }
    }

    if (stepY !== 0) {
      const nextY = state.player.y + stepY;
      if (canOccupy(state.player.x, nextY, true, 0, Math.sign(stepY))) {
        state.player.y = nextY;
      } else {
        // Corner slide assist
        const centerTileX = Math.floor(state.player.x / TILE) * TILE + TILE / 2;
        const diffX = centerTileX - state.player.x;
        if (Math.abs(diffX) > 1 && Math.abs(diffX) < 12) {
          const slideX = state.player.x + Math.sign(diffX) * PLAYER_SPEED * 0.7 * dt;
          if (canOccupy(slideX, state.player.y)) state.player.x = slideX;
        }
      }
    }

    // Record frame for Echo Ghost
    state.currentRecording.push({
      x: state.player.x,
      y: state.player.y,
      facing: state.player.facing,
      walkTime: state.player.walkTime,
    });
  }

  function updateCrates(dt) {
    const speed = 160;
    for (const cr of state.crates) {
      if (!cr.moving) continue;
      const dx = cr.targetPx - cr.px;
      const dy = cr.targetPy - cr.py;
      const dist = Math.hypot(dx, dy);
      if (dist <= speed * dt) {
        cr.px = cr.targetPx;
        cr.py = cr.targetPy;
        cr.moving = false;
      } else {
        cr.px += (dx / dist) * speed * dt;
        cr.py += (dy / dist) * speed * dt;
      }
    }
  }

  function updateEchoes() {
    for (const echo of state.echoes) {
      if (echo.frames.length === 0) continue;
      const idx = Math.min(echo.cursor, echo.frames.length - 1);
      const f = echo.frames[idx];
      echo.x = f.x;
      echo.y = f.y;
      echo.facing = f.facing;
      echo.walkTime = f.walkTime;
      if (echo.cursor < echo.frames.length - 1) {
        echo.cursor++;
      }
    }
  }

  function updateSwitches() {
    state.prevPlates = { ...state.plates };
    state.plates = { a: false, b: false, c: false };

    const actors = [
      { id: 'player', x: state.player.x, y: state.player.y },
      ...state.echoes.map((e, i) => ({ id: 'echo-' + i, x: e.x, y: e.y })),
      ...state.crates.map((c, i) => ({ id: 'crate-' + i, x: c.px, y: c.py })),
    ];

    const currentOnToggle = new Set();

    for (const act of actors) {
      const tx = Math.floor(act.x / TILE);
      const ty = Math.floor(act.y / TILE);
      if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) continue;
      const ch = state.grid[ty][tx];
      if (ch === 'a' || ch === 'b' || ch === 'c') {
        state.plates[ch] = true;
      }
      if (ch === 't') {
        currentOnToggle.add(act.id);
        if (!state.toggleOccupants.has(act.id)) {
          state.toggleState = !state.toggleState;
          Audio.playSwitch(state.toggleState);
          spawnParticles(tx * TILE + TILE / 2, ty * TILE + TILE / 2, '#c084fc', 8, 50);
        }
      }
    }

    state.toggleOccupants = currentOnToggle;

    for (const k of ['a', 'b', 'c']) {
      if (state.plates[k] !== state.prevPlates[k]) {
        Audio.playSwitch(state.plates[k]);
      }
    }
  }

  function updateDrones(dt) {
    const TROLL_TAUNTS = ['LOL', 'NOPE', 'TOO SLOW', 'EZ', 'CATCH ME'];
    for (const d of state.drones) {
      if (d.stunTime > 0) {
        d.stunTime = Math.max(0, d.stunTime - dt);
        continue;
      }

      if (d.type === 'troll') {
        const distToPlayer = Math.hypot(state.player.x - d.px, state.player.y - d.py);
        if (d.tauntTimer > 0) {
          d.tauntTimer -= dt;
          if (d.tauntTimer <= 0) d.taunt = '';
        } else if (distToPlayer < 4 * TILE) {
          d.taunt = TROLL_TAUNTS[Math.floor(Math.random() * TROLL_TAUNTS.length)];
          d.tauntTimer = 1.1;
        }
      }

      if (d.type === 'hunter') {
        const dxp = state.player.x - d.px;
        const dyp = state.player.y - d.py;
        const distP = Math.hypot(dxp, dyp);
        d.chasing = distP < 4.5 * TILE;

        if (d.chasing && distP > 2) {
          const step = d.speed * dt;
          const mx = (dxp / distP) * step;
          const my = (dyp / distP) * step;
          const nextTx = Math.floor((d.px + mx) / TILE);
          const curTy = Math.floor(d.py / TILE);
          if (!isTileSolidForEntity(nextTx, curTy, false)) d.px += mx;
          const curTx = Math.floor(d.px / TILE);
          const nextTy = Math.floor((d.py + my) / TILE);
          if (!isTileSolidForEntity(curTx, nextTy, false)) d.py += my;
        } else if (d.waypoints.length > 1) {
          const target = d.waypoints[d.wpIndex];
          const tx = target.x * TILE + TILE / 2;
          const ty = target.y * TILE + TILE / 2;
          const dx = tx - d.px;
          const dy = ty - d.py;
          const dist = Math.hypot(dx, dy);
          if (dist <= d.speed * dt) {
            d.px = tx;
            d.py = ty;
            d.wpIndex = (d.wpIndex + 1) % d.waypoints.length;
          } else {
            d.px += (dx / dist) * d.speed * dt;
            d.py += (dy / dist) * d.speed * dt;
          }
        }

        // Echoes stun Hunter Bots for 1.8s
        for (const e of state.echoes) {
          if (Math.hypot(e.x - d.px, e.y - d.py) < 16) {
            d.stunTime = 1.8;
            d.chasing = false;
            spawnParticles(d.px, d.py, '#c084fc', 10, 60);
            break;
          }
        }
      } else if (d.type === 'blinker') {
        d.blinkTimer -= dt;
        if (d.blinkTimer <= 0 && d.waypoints.length > 1) {
          d.blinkTimer = overdrive ? 1.8 : 2.5;
          spawnParticles(d.px, d.py, '#c084fc', 8, 50);
          const next = d.waypoints[d.wpIndex];
          d.px = next.x * TILE + TILE / 2;
          d.py = next.y * TILE + TILE / 2;
          d.wpIndex = (d.wpIndex + 1) % d.waypoints.length;
          spawnParticles(d.px, d.py, '#e879f9', 8, 50);
        }
      } else {
        const target = d.waypoints[d.wpIndex];
        const tx = target.x * TILE + TILE / 2;
        const ty = target.y * TILE + TILE / 2;
        const dx = tx - d.px;
        const dy = ty - d.py;
        const dist = Math.hypot(dx, dy);

        if (dist <= d.speed * dt) {
          d.px = tx;
          d.py = ty;
          d.wpIndex = (d.wpIndex + 1) % d.waypoints.length;
        } else {
          d.px += (dx / dist) * d.speed * dt;
          d.py += (dy / dist) * d.speed * dt;
        }
      }

      if (d.type === 'shooter') {
        d.fireCooldown -= dt;
        const distP = Math.hypot(state.player.x - d.px, state.player.y - d.py);
        if (d.fireCooldown <= 0 && distP < 6.5 * TILE) {
          d.fireCooldown = overdrive ? 1.3 : 1.85;
          const speed = overdrive ? 160 : 130;
          state.projectiles.push({
            x: d.px,
            y: d.py,
            vx: ((state.player.x - d.px) / distP) * speed,
            vy: ((state.player.y - d.py) / distP) * speed,
          });
        }
      }

      if (Math.hypot(state.player.x - d.px, state.player.y - d.py) < 16) {
        const reason =
          d.type === 'troll' ? 'TROLL' :
          d.type === 'hunter' ? 'HUNTER' :
          d.type === 'blinker' ? 'BLINKER' :
          d.type === 'shooter' ? 'TURRET' : 'DRONE';
        triggerHazardHit(reason);
      }
    }
  }

  function updateProjectiles(dt) {
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const tx = Math.floor(p.x / TILE);
      const ty = Math.floor(p.y / TILE);
      if (isTileSolidForEntity(tx, ty, false)) {
        spawnParticles(p.x, p.y, '#fb923c', 5, 45);
        state.projectiles.splice(i, 1);
        continue;
      }

      // Echoes block plasma projectiles!
      let blockedByEcho = false;
      for (const e of state.echoes) {
        if (Math.hypot(p.x - e.x, p.y - e.y) < 12) {
          blockedByEcho = true;
          spawnParticles(p.x, p.y, '#c084fc', 7, 55);
          break;
        }
      }
      if (blockedByEcho) {
        state.projectiles.splice(i, 1);
        continue;
      }

      if (Math.hypot(p.x - state.player.x, p.y - state.player.y) < 10) {
        state.projectiles.splice(i, 1);
        triggerHazardHit('PLASMA');
      }
    }
  }

  function updateLasers() {
    for (const l of state.lasers) {
      if (l.pulse > 0) {
        l.active = Math.floor(state.levelTime / l.pulse) % 2 === 0;
      } else {
        l.active = true;
      }

      if (!l.active) {
        l.endPx = null;
        continue;
      }

      const dirVec = {
        right: { x: 1, y: 0 },
        left: { x: -1, y: 0 },
        up: { x: 0, y: -1 },
        down: { x: 0, y: 1 },
      }[l.dir];

      let cx = l.x * TILE + TILE / 2 + dirVec.x * (TILE / 2 + 2);
      let cy = l.y * TILE + TILE / 2 + dirVec.y * (TILE / 2 + 2);

      const maxSteps = 200;
      const stepSize = 3;
      let hitEnd = { x: cx, y: cy };

      for (let i = 0; i < maxSteps; i++) {
        const tx = Math.floor(cx / TILE);
        const ty = Math.floor(cy / TILE);
        if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) break;

        if (isTileSolidForEntity(tx, ty, true)) {
          break;
        }

        // Blocked by Crates
        let blocked = false;
        for (const cr of state.crates) {
          if (Math.abs(cx - cr.px) < 12 && Math.abs(cy - cr.py) < 12) {
            blocked = true;
            break;
          }
        }
        if (blocked) break;

        // Blocked by Echo Ghosts
        for (const e of state.echoes) {
          if (Math.abs(cx - e.x) < 10 && Math.abs(cy - e.y) < 10) {
            blocked = true;
            if (Math.random() < 0.25) {
              spawnParticles(cx, cy, '#c084fc', 1, 35);
            }
            break;
          }
        }
        if (blocked) break;

        // Check Player Hit
        if (Math.abs(cx - state.player.x) < 8 && Math.abs(cy - state.player.y) < 8) {
          triggerHazardHit('LASER');
          break;
        }

        hitEnd = { x: cx, y: cy };
        cx += dirVec.x * stepSize;
        cy += dirVec.y * stepSize;
      }

      l.endPx = hitEnd;
    }
  }

  function triggerHazardHit(reason = 'HAZARD') {
    if (state.player.hitCooldown > 0 || state.won) return;

    // Aegis Armor Shield absorbs 1 hit per sector
    if (state.player.shield > 0) {
      state.player.shield = 0;
      state.player.hitCooldown = 0.9;
      state.shake = 5;
      Audio.playClearEcho();
      spawnParticles(state.player.x, state.player.y, '#34d399', 18, 95);
      state.deathMarker = {
        x: state.player.x,
        y: state.player.y,
        label: 'SHIELD SAVED!',
        life: 0.9,
      };
      return;
    }

    const LABELS = {
      DRONE: 'DRONE HIT!',
      TROLL: 'TROLL-BOT!',
      HUNTER: 'HUNTER BOT!',
      BLINKER: 'PHASE-BLINKER!',
      TURRET: 'TURRET HIT!',
      PLASMA: 'PLASMA BOLT!',
      LASER: 'LASER BEAM!',
      SHOCK: 'SHOCK FLOOR!',
      HAZARD: 'ELIMINATED!',
    };
    state.deathMarker = {
      x: state.player.x,
      y: state.player.y,
      label: LABELS[reason] || 'ELIMINATED!',
      life: 1.2,
    };
    state.flash = 0.35;
    state.projectiles = [];
    totalFails++;
    Audio.playHit();
    state.shake = 10;
    spawnParticles(state.player.x, state.player.y, '#f43f5e', 16, 110);
    // Rewind player to spawn & reset echoes' cursors so puzzle remains fair
    state.player.x = state.spawn.x;
    state.player.y = state.spawn.y;
    state.player.hitCooldown = 0.4;
    state.player.dashTime = 0;
    state.currentRecording = [];
    for (const e of state.echoes) {
      e.cursor = 0;
    }
    spawnParticles(state.spawn.x, state.spawn.y, '#00f0ff', 12, 70);
    if (callbacks.onHazardHit) callbacks.onHazardHit(reason, totalFails);
    if (callbacks.onHudUpdate) callbacks.onHudUpdate(getHudSnapshot());
  }

  function checkTilesAndPickups() {
    const ptx = Math.floor(state.player.x / TILE);
    const pty = Math.floor(state.player.y / TILE);

    // Shock floor
    if (
      ptx >= 0 &&
      ptx < COLS &&
      pty >= 0 &&
      pty < ROWS &&
      state.grid[pty][ptx] === 'X'
    ) {
      triggerHazardHit('SHOCK');
      return;
    }

    // Energy Fragments
    for (const frag of state.fragments) {
      if (frag.collected) continue;
      const fx = frag.x * TILE + TILE / 2;
      const fy = frag.y * TILE + TILE / 2;
      if (Math.hypot(state.player.x - fx, state.player.y - fy) < 16) {
        frag.collected = true;
        state.fragmentsCollected++;
        Audio.playPickup();
        spawnParticles(fx, fy, '#fbbf24', 14, 90);
        if (callbacks.onHudUpdate) callbacks.onHudUpdate(getHudSnapshot());
      }
    }

    // Bonus Holo-Chips
    for (const chip of state.chips) {
      if (chip.collected) continue;
      const cx = chip.x * TILE + TILE / 2;
      const cy = chip.y * TILE + TILE / 2;
      if (Math.hypot(state.player.x - cx, state.player.y - cy) < 16) {
        chip.collected = true;
        state.chipsCollected++;
        Audio.playChip();
        spawnParticles(cx, cy, '#34d399', 16, 95);
        if (callbacks.onChipCollected) {
          callbacks.onChipCollected(state.level.id, state.level.chipStory || 'BONUS HOLO-CHIP ACQUIRED (+300)');
        }
      }
    }

    // Exit Portal
    if (
      state.fragmentsCollected >= state.totalFragments &&
      ptx >= 0 &&
      ptx < COLS &&
      pty >= 0 &&
      pty < ROWS &&
      state.grid[pty][ptx] === 'E'
    ) {
      completeLevel();
    }
  }

  function completeLevel() {
    if (state.won) return;
    state.won = true;
    Audio.playWin();
    spawnParticles(state.player.x, state.player.y, '#00f0ff', 28, 130);

    const time = state.levelTime;
    const parTime = state.level.parTime || 30;
    const parEchoes = state.level.parEchoes ?? 1;

    let stars = 1;
    if (time <= parTime * 1.4 && state.echoesUsed <= parEchoes + 1) stars = 2;
    if (time <= parTime && state.echoesUsed <= parEchoes) stars = 3;

    const timeBonus = Math.max(0, Math.round((parTime * 2 - time) * 20));
    const echoBonus = Math.max(0, (state.maxEchoes - state.echoesUsed) * 150);
    const chipBonus = state.chipsCollected * 300;
    const mult = state.overdrive ? 2 : 1;
    const score = (500 + state.fragmentsCollected * 150 + timeBonus + echoBonus + chipBonus) * mult;

    setTimeout(() => {
      if (callbacks.onLevelComplete) {
        callbacks.onLevelComplete({
          levelIndex: currentLevelIndex,
          level: state.level,
          time,
          echoesUsed: state.echoesUsed,
          score,
          stars,
        });
      }
    }, 550);
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
      }
    }
    for (let i = state.afterimages.length - 1; i >= 0; i--) {
      state.afterimages[i].life -= dt;
      if (state.afterimages[i].life <= 0) state.afterimages.splice(i, 1);
    }
    if (state.deathMarker && state.deathMarker.life > 0) {
      state.deathMarker.life = Math.max(0, state.deathMarker.life - dt);
    }
    if (state.flash > 0) {
      state.flash = Math.max(0, state.flash - dt * 1.4);
    }
    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 28);
    }
  }

  function tick(dt) {
    if (!state) return;
    if (!paused && !state.won) {
      state.levelTime += dt;
      if (state.overdrive) {
        state.timeRemaining = Math.max(0, state.timeRemaining - dt);
        if (state.timeRemaining <= 0) {
          totalFails++;
          Audio.playCollapse();
          if (callbacks.onHazardHit) callbacks.onHazardHit('COLLAPSE', totalFails);
          state = createEmptyState(LEVELS[currentLevelIndex]);
          if (callbacks.onHudUpdate) callbacks.onHudUpdate(getHudSnapshot());
          return;
        }
      }
      movePlayer(dt);
      updateCrates(dt);
      updateEchoes();
      updateSwitches();
      updateDrones(dt);
      updateProjectiles(dt);
      updateLasers();
      checkTilesAndPickups();
      if (callbacks.onTimerUpdate) {
        callbacks.onTimerUpdate(state.overdrive ? state.timeRemaining : state.levelTime, state.overdrive);
      }
    }
    updateParticles(dt);
  }

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    tick(dt);
    if (ctx && state) {
      render(ctx, state, timestamp / 1000);
    }
    rafId = requestAnimationFrame(loop);
  }

  function getHudSnapshot() {
    if (!state) return null;
    return {
      levelNum: currentLevelIndex + 1,
      totalLevels: LEVELS.length,
      levelName: state.level.name,
      fragmentsCollected: state.fragmentsCollected,
      totalFragments: state.totalFragments,
      echoesRemaining: state.maxEchoes - state.echoes.length,
      maxEchoes: state.maxEchoes,
      fails: totalFails,
      overdrive: state.overdrive,
      hint: state.level.hint,
    };
  }

  return {
    init(canvasEl, cb = {}) {
      canvas = canvasEl;
      ctx = canvas.getContext('2d');
      callbacks = cb;
      lastTime = 0;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    },
    loadLevel(index) {
      currentLevelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
      state = createEmptyState(LEVELS[currentLevelIndex]);
      paused = false;
      if (callbacks.onHudUpdate) callbacks.onHudUpdate(getHudSnapshot());
    },
    restartLevel() {
      this.loadLevel(currentLevelIndex);
    },
    deployEcho() {
      if (!state || paused || state.won) return false;
      if (state.echoes.length >= state.maxEchoes) return false;
      if (state.currentRecording.length < 3) return false;

      state.echoes.push({
        frames: state.currentRecording.slice(),
        cursor: 0,
        x: state.spawn.x,
        y: state.spawn.y,
        facing: 'down',
        walkTime: 0,
      });
      state.echoesUsed++;
      state.currentRecording = [];

      // Rewind all echoes to frame 0 so they stay synchronized
      for (const e of state.echoes) {
        e.cursor = 0;
      }

      // Rewind player to spawn
      spawnParticles(state.player.x, state.player.y, '#a855f7', 16, 80);
      state.player.x = state.spawn.x;
      state.player.y = state.spawn.y;
      state.player.facing = 'down';
      spawnParticles(state.spawn.x, state.spawn.y, '#00f0ff', 14, 70);

      Audio.playEcho();
      if (callbacks.onHudUpdate) callbacks.onHudUpdate(getHudSnapshot());
      return true;
    },
    clearEchoes() {
      if (!state || paused || state.won) return;
      state.echoes = [];
      state.currentRecording = [];
      state.player.x = state.spawn.x;
      state.player.y = state.spawn.y;
      state.player.facing = 'down';
      Audio.playClearEcho();
      spawnParticles(state.spawn.x, state.spawn.y, '#3b82f6', 12, 60);
      if (callbacks.onHudUpdate) callbacks.onHudUpdate(getHudSnapshot());
    },
    dash() {
      if (!state || paused || state.won) return false;
      if (state.player.dashCooldown > 0 || state.player.hitCooldown > 0) return false;
      state.player.dashTime = 0.14;
      state.player.dashCooldown = state.character === 'volt' ? 0.4 : 0.85;
      Audio.playDash();
      spawnParticles(state.player.x, state.player.y, '#00f0ff', 8, 65);
      return true;
    },
    setCharacter(id) {
      if (id === 'spectre' || id === 'volt' || id === 'aegis') {
        character = id;
      }
    },
    getCharacter() {
      return character;
    },
    setOverdrive(val) {
      overdrive = Boolean(val);
    },
    isOverdrive() {
      return overdrive;
    },
    setInput(dir, pressed) {
      if (dir in input) input[dir] = pressed;
    },
    clearInputs() {
      input.up = input.down = input.left = input.right = false;
    },
    setPaused(val) {
      paused = Boolean(val);
      if (paused) this.clearInputs();
    },
    isPaused() {
      return paused;
    },
    getCurrentLevelIndex() {
      return currentLevelIndex;
    },
    getTotalLevels() {
      return LEVELS.length;
    },
  };
})();
