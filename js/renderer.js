window.EchoCourier = window.EchoCourier || {};

window.EchoCourier.Renderer = (function () {
  const TILE = 32;
  const COLS = 16;
  const ROWS = 10;

  const CHANNEL_COLORS = {
    a: '#00f0ff',
    A: '#00f0ff',
    b: '#3b82f6',
    B: '#3b82f6',
    c: '#10b981',
    C: '#10b981',
    t: '#c084fc',
    T: '#c084fc',
  };

  function drawPixelRect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  const CHAR_PALETTES = {
    spectre: { visor: '#00f0ff', trim: '#38bdf8' },
    volt: { visor: '#fde047', trim: '#f59e0b' },
    aegis: { visor: '#34d399', trim: '#10b981' },
  };

  function drawCourier(ctx, px, py, facing, walkTime, isEcho, echoIndex, charId = 'spectre') {
    const bob = Math.sin(walkTime * 10) * 1.5;
    const x = Math.round(px - 10);
    const y = Math.round(py - 12 + bob);

    ctx.save();
    if (isEcho) {
      ctx.globalAlpha = 0.65 + Math.sin(performance.now() * 0.012 + echoIndex) * 0.12;
    }

    // Shadow
    ctx.fillStyle = isEcho ? 'rgba(168, 85, 247, 0.35)' : 'rgba(0, 240, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(Math.round(px), Math.round(py + 10), 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    const pal = CHAR_PALETTES[charId] || CHAR_PALETTES.spectre;
    const bodyMain = isEcho ? '#6b21a8' : '#1e293b';
    const bodyLight = isEcho ? '#a855f7' : '#334155';
    const visor = isEcho ? '#e9d5ff' : pal.visor;
    const trim = isEcho ? '#c084fc' : pal.trim;

    // Legs (animated)
    const legOffset = Math.sin(walkTime * 12) * 2;
    drawPixelRect(ctx, x + 5, y + 17 + legOffset * 0.5, 4, 5, bodyMain);
    drawPixelRect(ctx, x + 11, y + 17 - legOffset * 0.5, 4, 5, bodyMain);

    // Torso / Courier Jacket
    drawPixelRect(ctx, x + 4, y + 9, 12, 9, bodyMain);
    drawPixelRect(ctx, x + 5, y + 10, 10, 7, bodyLight);
    // Glowing core stripe
    drawPixelRect(ctx, x + 9, y + 11, 2, 5, trim);

    // Hood / Helmet
    drawPixelRect(ctx, x + 3, y + 1, 14, 9, bodyMain);
    drawPixelRect(ctx, x + 4, y + 2, 12, 7, bodyLight);

    // Visor oriented by facing
    let vx = x + 6;
    let vy = y + 4;
    if (facing === 'left') vx = x + 4;
    else if (facing === 'right') vx = x + 8;
    else if (facing === 'up') vy = y + 2;
    drawPixelRect(ctx, vx, vy, 8, 3, visor);

    // Echo badge
    if (isEcho) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#f3e8ff';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('E' + (echoIndex + 1), Math.round(px), y - 2);
    }

    ctx.restore();
  }

  function render(ctx, state, time) {
    ctx.imageSmoothingEnabled = false;

    // Screen shake offset
    let sx = 0;
    let sy = 0;
    if (state.shake > 0) {
      sx = (Math.random() - 0.5) * state.shake;
      sy = (Math.random() - 0.5) * state.shake;
    }

    ctx.save();
    ctx.translate(sx, sy);

    // Clear background
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);

    // 1. Floor & Walls
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = state.grid[r][c];
        const x = c * TILE;
        const y = r * TILE;

        if (ch === '#') {
          // Wall bulkhead
          drawPixelRect(ctx, x, y, TILE, TILE, '#0f172a');
          drawPixelRect(ctx, x + 2, y + 2, TILE - 4, TILE - 4, '#1e293b');
          drawPixelRect(ctx, x + 4, y + 4, TILE - 8, TILE - 8, '#172033');
          // Neon edge accent if adjacent to floor
          ctx.fillStyle = 'rgba(59, 130, 246, 0.25)';
          if (r + 1 < ROWS && state.grid[r + 1][c] !== '#') {
            ctx.fillRect(x, y + TILE - 2, TILE, 2);
          }
          if (r - 1 >= 0 && state.grid[r - 1][c] !== '#') {
            ctx.fillRect(x, y, TILE, 1);
          }
        } else {
          // Facility floor tile
          const checker = (r + c) % 2 === 0;
          drawPixelRect(ctx, x, y, TILE, TILE, checker ? '#0a101d' : '#0c1322');
          ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
          // Corner rivet
          drawPixelRect(ctx, x + 2, y + 2, 2, 2, '#1e293b');
        }
      }
    }

    // 2. Floor Mechanics (Spawn, Plates, Toggles, Shock Floors, Doors, Exit)
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = state.grid[r][c];
        const x = c * TILE;
        const y = r * TILE;
        const cx = x + TILE / 2;
        const cy = y + TILE / 2;

        if (ch === 'S') {
          ctx.strokeStyle = 'rgba(168, 85, 247, 0.65)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(168, 85, 247, 0.16)';
          ctx.fill();
        } else if (ch === 'a' || ch === 'b' || ch === 'c') {
          const active = state.plates[ch];
          const col = CHANNEL_COLORS[ch];
          drawPixelRect(ctx, x + 5, y + 5, TILE - 10, TILE - 10, '#0f172a');
          ctx.strokeStyle = col;
          ctx.lineWidth = active ? 2 : 1;
          ctx.strokeRect(x + 5.5, y + 5.5, TILE - 11, TILE - 11);
          if (active) {
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.35;
            ctx.fillRect(x + 7, y + 7, TILE - 14, TILE - 14);
            ctx.globalAlpha = 1;
          }
          ctx.fillStyle = col;
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ch.toUpperCase(), cx, cy);
        } else if (ch === 't') {
          const on = state.toggleState;
          const col = CHANNEL_COLORS.t;
          ctx.fillStyle = '#1e1b4b';
          ctx.beginPath();
          ctx.arc(cx, cy, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.stroke();
          if (on) {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(cx, cy, 5, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (ch === 'X') {
          // Shock floor
          drawPixelRect(ctx, x + 2, y + 2, TILE - 4, TILE - 4, '#181024');
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.5)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 2.5, y + 2.5, TILE - 5, TILE - 5);
          // Animated electric arc
          const phase = Math.floor(time * 10 + r * 3 + c * 5) % 2;
          ctx.strokeStyle = phase ? '#fb7185' : '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(x + 5, y + 10);
          ctx.lineTo(x + 14, y + 18 + (phase ? 3 : -3));
          ctx.lineTo(x + 27, y + 12);
          ctx.stroke();
        } else if (ch === 'A' || ch === 'B' || ch === 'C' || ch === 'T') {
          const isOpen = ch === 'T' ? state.toggleState : state.plates[ch.toLowerCase()];
          const col = CHANNEL_COLORS[ch];
          if (!isOpen) {
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.25;
            ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
            ctx.globalAlpha = 0.9;
            drawPixelRect(ctx, x + 13, y + 2, 6, TILE - 4, col);
            drawPixelRect(ctx, x + 2, y + 13, TILE - 4, 6, col);
            ctx.globalAlpha = 1;
          } else if (dtype === 'blinker') {
        // Phase-Blinker Bot (teleports between spots)
        const shimmer = drone.blinkTimer < 0.45 ? (Math.floor(time * 24) % 2 === 0 ? 0.35 : 0.95) : 1;
        ctx.save();
        ctx.globalAlpha = shimmer;
        ctx.fillStyle = 'rgba(192, 132, 252, 0.24)';
        ctx.beginPath();
        ctx.arc(dx, dy, 14, 0, Math.PI * 2);
        ctx.fill();

        drawPixelRect(ctx, dx - 8, dy - 8, 16, 16, '#2e1065');
        drawPixelRect(ctx, dx - 6, dy - 6, 12, 12, '#6d28d9');
        drawPixelRect(ctx, dx - 3, dy - 3, 6, 6, '#e879f9');
        ctx.restore();
      } else if (dtype === 'shooter') {
        // Plasma Shooter Bot (dark teal + glowing orange cannon)
        ctx.fillStyle = 'rgba(251, 146, 60, 0.2)';
        ctx.beginPath();
        ctx.arc(dx, dy, 14, 0, Math.PI * 2);
        ctx.fill();

        drawPixelRect(ctx, dx - 9, dy - 9, 18, 18, '#0f172a');
        drawPixelRect(ctx, dx - 7, dy - 7, 14, 14, '#1e3a5f');
        drawPixelRect(ctx, dx - 4, dy - 4, 8, 8, '#f97316');
        drawPixelRect(ctx, dx - 2, dy - 2, 4, 4, '#fef08a');
      } else {
            // Open gate emitters
            drawPixelRect(ctx, x + 2, y + 2, 4, 4, col);
            drawPixelRect(ctx, x + TILE - 6, y + TILE - 6, 4, 4, col);
          }
        } else if (ch === 'E') {
          const unlocked = state.fragmentsCollected >= state.totalFragments;
          const pulse = Math.sin(time * 5) * 2;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, 11 + (unlocked ? pulse * 0.5 : 0), 0, Math.PI * 2);
          ctx.fillStyle = unlocked ? 'rgba(0, 240, 255, 0.28)' : 'rgba(100, 116, 139, 0.15)';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = unlocked ? '#00f0ff' : '#475569';
          ctx.stroke();

          if (unlocked) {
            ctx.beginPath();
            ctx.arc(cx, cy, 6, time * 3, time * 3 + Math.PI * 1.4);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    // 3. Energy Fragments & Bonus Holo-Chips
    for (const frag of state.fragments) {
      if (frag.collected) continue;
      const fx = frag.x * TILE + TILE / 2;
      const fy = frag.y * TILE + TILE / 2 + Math.sin(time * 4 + frag.x) * 2.5;

      ctx.save();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
      ctx.beginPath();
      ctx.arc(fx, fy, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(fx, fy);
      ctx.rotate(time * 1.8);
      drawPixelRect(ctx, -5, -5, 10, 10, '#f59e0b');
      drawPixelRect(ctx, -3, -3, 6, 6, '#fde047');
      ctx.restore();
    }

    if (state.chips) {
      for (const chip of state.chips) {
        if (chip.collected) continue;
        const cx = chip.x * TILE + TILE / 2;
        const cy = chip.y * TILE + TILE / 2 + Math.cos(time * 4.5) * 2;
        ctx.save();
        ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.beginPath();
        ctx.arc(cx, cy, 10, 0, Math.PI * 2);
        ctx.fill();
        drawPixelRect(ctx, cx - 5, cy - 6, 10, 12, '#059669');
        drawPixelRect(ctx, cx - 3, cy - 4, 6, 8, '#34d399');
        drawPixelRect(ctx, cx - 1, cy - 2, 2, 4, '#ecfdf5');
        ctx.restore();
      }
    }

    // 4. Pushable Crates
    for (const crate of state.crates) {
      const cx = Math.round(crate.px);
      const cy = Math.round(crate.py);
      drawPixelRect(ctx, cx - 12, cy - 12, 24, 24, '#1e293b');
      drawPixelRect(ctx, cx - 10, cy - 10, 20, 20, '#334155');
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 10.5, cy - 10.5, 21, 21);
      drawPixelRect(ctx, cx - 4, cy - 4, 8, 8, '#00f0ff');
    }

    // 5. Laser Emitters & Beams
    for (const laser of state.lasers) {
      const ex = laser.x * TILE + TILE / 2;
      const ey = laser.y * TILE + TILE / 2;
      drawPixelRect(ctx, ex - 6, ey - 6, 12, 12, '#334155');
      drawPixelRect(ctx, ex - 3, ey - 3, 6, 6, laser.active ? '#f43f5e' : '#64748b');

      if (laser.active && laser.endPx) {
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(laser.endPx.x, laser.endPx.y);
        ctx.stroke();

        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(laser.endPx.x, laser.endPx.y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(laser.endPx.x, laser.endPx.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Echo Ghosts
    state.echoes.forEach((echo, idx) => {
      // Draw faint trail
      if (echo.frames.length > 1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.2)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const step = Math.max(1, Math.floor(echo.frames.length / 40));
        for (let i = 0; i < echo.frames.length; i += step) {
          const f = echo.frames[i];
          if (i === 0) ctx.moveTo(f.x, f.y);
          else ctx.lineTo(f.x, f.y);
        }
        ctx.stroke();
        ctx.restore();
      }
      drawCourier(ctx, echo.x, echo.y, echo.facing, echo.walkTime, true, idx);
    });

    // 7. Security Drones, Hunter Bots & Troll Bots
    for (const drone of state.drones) {
      const dx = Math.round(drone.px);
      const dy = Math.round(drone.py + Math.sin(time * 6) * 2);
      const dtype = drone.type || 'patrol';

      if (dtype === 'troll') {
        // Cheeky Troll-Bot (purple + neon yellow)
        ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
        ctx.beginPath();
        ctx.arc(dx, dy, 14, 0, Math.PI * 2);
        ctx.fill();

        drawPixelRect(ctx, dx - 9, dy - 8, 18, 16, '#3b0764');
        drawPixelRect(ctx, dx - 7, dy - 6, 14, 12, '#7e22ce');
        // Mischievous eyes + grin
        drawPixelRect(ctx, dx - 5, dy - 3, 3, 3, '#fde047');
        drawPixelRect(ctx, dx + 2, dy - 3, 3, 3, '#fde047');
        drawPixelRect(ctx, dx - 4, dy + 2, 8, 2, '#fde047');

        if (drone.taunt) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fillRect(dx - 18, dy - 22, 36, 11);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1;
          ctx.strokeRect(dx - 18.5, dy - 22.5, 37, 12);
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 7px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(drone.taunt, dx, dy - 14);
        }
      } else if (dtype === 'hunter') {
        // Hunter Chaser Bot (crimson/orange)
        const alert = drone.chasing && !(drone.stunTime > 0);
        ctx.fillStyle = alert ? 'rgba(249, 115, 22, 0.25)' : 'rgba(244, 63, 94, 0.16)';
        ctx.beginPath();
        ctx.arc(dx, dy, alert ? 16 : 13, 0, Math.PI * 2);
        ctx.fill();

        drawPixelRect(ctx, dx - 10, dy - 8, 20, 16, '#450a0a');
        drawPixelRect(ctx, dx - 8, dy - 6, 16, 12, '#991b1b');
        // Angry slanted visor
        const eyeCol = drone.stunTime > 0 ? '#94a3b8' : alert ? '#fb923c' : '#f43f5e';
        drawPixelRect(ctx, dx - 5, dy - 2, 4, 3, eyeCol);
        drawPixelRect(ctx, dx + 1, dy - 2, 4, 3, eyeCol);
        drawPixelRect(ctx, dx - 3, dy + 2, 6, 2, '#fecdd3');

        if (alert) {
          ctx.fillStyle = '#fb923c';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('!', dx, dy - 12);
        } else if (drone.stunTime > 0) {
          ctx.fillStyle = '#cbd5e1';
          ctx.font = 'bold 8px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('ZZZ', dx, dy - 12);
        }
      } else if (dtype === 'blinker') {
        // Phase-Blinker Bot (teleports between spots)
        const shimmer = drone.blinkTimer < 0.45 ? (Math.floor(time * 24) % 2 === 0 ? 0.35 : 0.95) : 1;
        ctx.save();
        ctx.globalAlpha = shimmer;
        ctx.fillStyle = 'rgba(192, 132, 252, 0.24)';
        ctx.beginPath();
        ctx.arc(dx, dy, 14, 0, Math.PI * 2);
        ctx.fill();

        drawPixelRect(ctx, dx - 8, dy - 8, 16, 16, '#2e1065');
        drawPixelRect(ctx, dx - 6, dy - 6, 12, 12, '#6d28d9');
        drawPixelRect(ctx, dx - 3, dy - 3, 6, 6, '#e879f9');
        ctx.restore();
      } else if (dtype === 'shooter') {
        // Plasma Shooter Bot (dark teal + glowing orange cannon)
        ctx.fillStyle = 'rgba(251, 146, 60, 0.2)';
        ctx.beginPath();
        ctx.arc(dx, dy, 14, 0, Math.PI * 2);
        ctx.fill();

        drawPixelRect(ctx, dx - 9, dy - 9, 18, 18, '#0f172a');
        drawPixelRect(ctx, dx - 7, dy - 7, 14, 14, '#1e3a5f');
        drawPixelRect(ctx, dx - 4, dy - 4, 8, 8, '#f97316');
        drawPixelRect(ctx, dx - 2, dy - 2, 4, 4, '#fef08a');
      } else {
        // Classic Patrol Drone
        ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
        ctx.beginPath();
        ctx.arc(dx, dy, 14, 0, Math.PI * 2);
        ctx.fill();

        drawPixelRect(ctx, dx - 9, dy - 8, 18, 16, '#1e293b');
        drawPixelRect(ctx, dx - 7, dy - 6, 14, 12, '#4c0519');
        const eyeOffset = Math.sin(time * 4) * 3;
        drawPixelRect(ctx, dx - 3 + eyeOffset, dy - 2, 6, 4, '#f43f5e');
        drawPixelRect(ctx, dx - 1 + eyeOffset, dy - 1, 2, 2, '#fff1f2');
      }
    }

    // 7.5 Enemy Plasma Projectiles
    if (state.projectiles) {
      for (const proj of state.projectiles) {
        ctx.save();
        ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 8. Afterimages & Player
    if (state.afterimages) {
      for (const a of state.afterimages) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, a.life / a.maxLife) * 0.45;
        ctx.fillStyle = '#00f0ff';
        ctx.fillRect(Math.round(a.x - 7), Math.round(a.y - 10), 14, 20);
        ctx.restore();
      }
    }
    if (!state.won) {
      if (state.player.shield > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(Math.round(state.player.x), Math.round(state.player.y), 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      drawCourier(
        ctx,
        state.player.x,
        state.player.y,
        state.player.facing,
        state.player.walkTime,
        false,
        0,
        state.character
      );
    }

    // 9. Particles & Death Marker
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      drawPixelRect(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, p.color);
      ctx.restore();
    }

    if (state.deathMarker && state.deathMarker.life > 0) {
      const dm = state.deathMarker;
      ctx.save();
      ctx.globalAlpha = Math.min(1, dm.life * 1.4);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(dm.x - 7, dm.y - 7);
      ctx.lineTo(dm.x + 7, dm.y + 7);
      ctx.moveTo(dm.x + 7, dm.y - 7);
      ctx.lineTo(dm.x - 7, dm.y + 7);
      ctx.stroke();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(dm.x - 36, dm.y - 24, 72, 13);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 1;
      ctx.strokeRect(dm.x - 36.5, dm.y - 24.5, 73, 14);
      ctx.fillStyle = '#ffe4e6';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(dm.label, dm.x, dm.y - 15);
      ctx.restore();
    }

    ctx.restore();

    if (state.flash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(244, 63, 94, ${state.flash * 0.45})`;
      ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
      ctx.restore();
    }

    // Overdrive vignette
    if (state.overdrive) {
      const urgent = state.timeRemaining <= 5;
      const pulse = urgent ? 0.14 + Math.sin(time * 12) * 0.08 : 0.08;
      ctx.save();
      ctx.strokeStyle = `rgba(244, 63, 94, ${pulse * 3})`;
      ctx.lineWidth = urgent ? 6 : 3;
      ctx.strokeRect(1.5, 1.5, COLS * TILE - 3, ROWS * TILE - 3);
      ctx.restore();
    }
  }

  return {
    TILE,
    COLS,
    ROWS,
    render,
  };
})();
