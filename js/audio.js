window.EchoCourier = window.EchoCourier || {};

window.EchoCourier.Audio = (function () {
  let ctx = null;
  let musicEnabled = true;
  let sfxEnabled = true;
  let muted = false;
  let musicTimer = null;
  let stepIndex = 0;

  // Ambient sci-fi minor pentatonic arpeggio notes (Hz)
  const ARP_NOTES = [110, 130.81, 164.81, 196.0, 220, 261.63, 220, 196.0];
  const BASS_NOTES = [55, 55, 65.41, 49.0];

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type = 'sine', gainVal = 0.12, slideTo = null) {
    if (muted || !sfxEnabled) return;
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playMusicStep() {
    if (muted || !musicEnabled) return;
    const ac = ensureContext();
    if (!ac || ac.state !== 'running') return;

    const now = ac.currentTime;
    const note = ARP_NOTES[stepIndex % ARP_NOTES.length];
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const filter = ac.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(note * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.45);

    if (stepIndex % 4 === 0) {
      const bass = BASS_NOTES[Math.floor(stepIndex / 4) % BASS_NOTES.length];
      const bOsc = ac.createOscillator();
      const bGain = ac.createGain();
      bOsc.type = 'sine';
      bOsc.frequency.setValueAtTime(bass, now);
      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.linearRampToValueAtTime(0.055, now + 0.06);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      bOsc.connect(bGain);
      bGain.connect(ac.destination);
      bOsc.start(now);
      bOsc.stop(now + 0.95);
    }

    stepIndex++;
  }

  function startMusic() {
    ensureContext();
    if (musicTimer) return;
    musicTimer = setInterval(playMusicStep, 420);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  return {
    unlock: ensureContext,
    startMusic,
    stopMusic,
    setMusicEnabled(val) {
      musicEnabled = Boolean(val);
    },
    setSfxEnabled(val) {
      sfxEnabled = Boolean(val);
    },
    setMuted(val) {
      muted = Boolean(val);
    },
    isMuted() {
      return muted;
    },
    playClick() {
      playTone(620, 0.06, 'square', 0.05, 420);
    },
    playPickup() {
      playTone(587.33, 0.09, 'triangle', 0.14, 880);
      setTimeout(() => playTone(880, 0.14, 'sine', 0.12, 1174.66), 65);
    },
    playChip() {
      playTone(523.25, 0.08, 'sine', 0.13, 783.99);
      setTimeout(() => playTone(783.99, 0.1, 'sine', 0.13, 1046.5), 70);
      setTimeout(() => playTone(1046.5, 0.18, 'triangle', 0.14, 1567.98), 140);
    },
    playEcho() {
      playTone(320, 0.22, 'sawtooth', 0.09, 640);
      setTimeout(() => playTone(640, 0.24, 'triangle', 0.1, 480), 90);
    },
    playClearEcho() {
      playTone(440, 0.14, 'triangle', 0.08, 220);
    },
    playSwitch(on) {
      playTone(on ? 520 : 340, 0.08, 'square', 0.07, on ? 720 : 240);
    },
    playCrate() {
      playTone(130, 0.07, 'triangle', 0.08, 95);
    },
    playHit() {
      playTone(180, 0.24, 'sawtooth', 0.14, 55);
    },
    playDash() {
      playTone(420, 0.11, 'sine', 0.09, 860);
    },
    playCollapse() {
      playTone(260, 0.16, 'sawtooth', 0.13, 120);
      setTimeout(() => playTone(160, 0.22, 'sawtooth', 0.13, 60), 110);
    },
    playWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        setTimeout(() => playTone(n, 0.22, 'triangle', 0.13), i * 85);
      });
    },
  };
})();
