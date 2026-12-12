(() => {
  "use strict";

  const DEFAULT_TIMER_VALUE = 15;
  const TIMER_MIN_SECONDS = 3;
  const TIMER_MAX_SECONDS = 600;
  const TIMER_MIN_MINUTES = 1;
  const TIMER_MAX_MINUTES = 10;
  const TIMER_URGENT_SECONDS = 5;
  const CUSTOM_FUSE_MIN = 1;
  const CUSTOM_FUSE_MAX = 99;
  const FUSE_DOT_DISPLAY_MAX = 12;
  const QUICK_PILL_THRESHOLD = 11;
  const TENSION_REMAIN_THRESHOLD = 5;
  const MAX_CUSTOM_BOUND = 1_000_000_000;
  const CALL_LOCK_MS = 400;

  const els = {
    statusChip: document.getElementById("statusChip"),
    btnHall: document.getElementById("btnHall"),
    btnFullscreen: document.getElementById("btnFullscreen"),
    btnMute: document.getElementById("btnMute"),
    lobbyView: document.getElementById("lobbyView"),
    gameView: document.getElementById("gameView"),
    endView: document.getElementById("endView"),
    lobbyForm: document.getElementById("lobbyForm"),
    passOptions: document.getElementById("passOptions"),
    nameRow: document.getElementById("nameRow"),
    player1Name: document.getElementById("player1Name"),
    player2Name: document.getElementById("player2Name"),
    player2Label: document.getElementById("player2Label"),
    customRange: document.getElementById("customRange"),
    customMin: document.getElementById("customMin"),
    customMax: document.getElementById("customMax"),
    customHint: document.getElementById("customHint"),
    fuseBlock: document.getElementById("fuseBlock"),
    fusePreview: document.getElementById("fusePreview"),
    fuseHint: document.getElementById("fuseHint"),
    fuseCustom: document.getElementById("fuseCustom"),
    customFuse: document.getElementById("customFuse"),
    customFuseHint: document.getElementById("customFuseHint"),
    timerCustom: document.getElementById("timerCustom"),
    timerValue: document.getElementById("timerValue"),
    timerHint: document.getElementById("timerHint"),
    lobbyError: document.getElementById("lobbyError"),
    turnBanner: document.getElementById("turnBanner"),
    ornamentStage: document.getElementById("ornamentStage"),
    bombFace: document.getElementById("bombFace"),
    confetti: document.getElementById("confetti"),
    fuseDots: document.getElementById("fuseDots"),
    timerWrap: document.getElementById("timerWrap"),
    timerText: document.getElementById("timerText"),
    timerFill: document.getElementById("timerFill"),
    callHistory: document.getElementById("callHistory"),
    feedbackBanner: document.getElementById("feedbackBanner"),
    liveRange: document.getElementById("liveRange"),
    rangeAlive: document.getElementById("rangeAlive"),
    remainCount: document.getElementById("remainCount"),
    callCount: document.getElementById("callCount"),
    inputDisplay: document.getElementById("inputDisplay"),
    inputHint: document.getElementById("inputHint"),
    quickPills: document.getElementById("quickPills"),
    pillRow: document.getElementById("pillRow"),
    keypad: document.getElementById("keypad"),
    endCard: document.getElementById("endCard"),
    endEyebrow: document.getElementById("endEyebrow"),
    endTitle: document.getElementById("endTitle"),
    endSecret: document.getElementById("endSecret"),
    endCalls: document.getElementById("endCalls"),
    endCallsLabel: document.getElementById("endCallsLabel"),
    endStreak: document.getElementById("endStreak"),
    endStreakItem: document.getElementById("endStreakItem"),
    endLoserItem: document.getElementById("endLoserItem"),
    endLoser: document.getElementById("endLoser"),
    btnReplay: document.getElementById("btnReplay"),
    btnEndHall: document.getElementById("btnEndHall"),
    snowLayer: document.getElementById("snowLayer"),
    lightBulbs: document.getElementById("lightBulbs"),
  };

  /** @type {{
   *  view: 'lobby'|'game'|'end',
   *  muted: boolean,
   *  streak: number,
   *  settings: object|null,
   *  secret: number|null,
   *  low: number,
   *  high: number,
   *  originalLow: number,
   *  originalHigh: number,
   *  fuseLeft: number|null,
   *  fuseMax: number|null,
   *  calls: number,
   *  safeCalls: number,
   *  history: Array<object>,
   *  input: string,
   *  turnIndex: number,
   *  players: string[],
   *  ended: boolean,
   *  winner: boolean|null,
   *  loserName: string|null,
   *  endReason: string|null,
   *  timerEnabled: boolean,
   *  timerSeconds: number,
   *  timerLeft: number,
   *  timerId: number|null,
   *  tensionTickId: number|null,
   * }} */
  const state = {
    view: "lobby",
    muted: true,
    streak: Number(localStorage.getItem("fuseChristmasStreak") || 0) || 0,
    settings: null,
    secret: null,
    low: 1,
    high: 100,
    originalLow: 1,
    originalHigh: 100,
    fuseLeft: null,
    fuseMax: null,
    calls: 0,
    safeCalls: 0,
    history: [],
    input: "",
    turnIndex: 0,
    players: [],
    ended: false,
    winner: null,
    loserName: null,
    endReason: null,
    timerEnabled: false,
    timerSeconds: DEFAULT_TIMER_VALUE,
    timerLeft: DEFAULT_TIMER_VALUE,
    timerId: null,
    tensionTickId: null,
    roundId: 0,
    endTimerId: null,
    dealerTimerId: null,
    callLockUntil: 0,
  };

  /* ========== Audio (MP3 + Web Audio fallback) ========== */
  /** Relative paths so GitHub Pages serves ./sounds/ from the site root. */
  const SOUND_FILES = {
    tap: "./sounds/tap.mp3",
    higher: "./sounds/higher.mp3",
    lower: "./sounds/lower.mp3",
    invalid: "./sounds/invalid.mp3",
    tick: "./sounds/tick.mp3",
    defuseWin: "./sounds/defuse-win.mp3",
    boom: "./sounds/boom.mp3",
    timeoutBoom: "./sounds/timeout-boom.mp3",
  };

  let audioCtx = null;
  /** @type {Array<{ source: AudioScheduledSourceNode, gain: GainNode }>} */
  const activeSfxNodes = [];
  /** @type {Record<string, { audio: HTMLAudioElement, failed: boolean }>} */
  const mp3Entries = {};
  let mp3Primed = false;

  /**
   * Create / resume AudioContext. Must be called synchronously inside a
   * user gesture (tap) so iOS Safari unlocks playback.
   */
  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      // Fire resume inside the gesture stack — do not await.
      void audioCtx.resume();
    }
    return audioCtx;
  }

  function preloadMp3s() {
    for (const [key, src] of Object.entries(SOUND_FILES)) {
      if (mp3Entries[key]) continue;
      const audio = new Audio();
      audio.preload = "auto";
      audio.volume = 1.0;
      audio.src = src;
      const entry = { audio, failed: false };
      audio.addEventListener(
        "error",
        () => {
          entry.failed = true;
        },
        { once: true }
      );
      try {
        audio.load();
      } catch {
        entry.failed = true;
      }
      mp3Entries[key] = entry;
    }
  }

  /**
   * Mute-play-pause each clip once inside a user gesture so iOS Safari
   * allows later unmuted playback without another gesture.
   */
  function primeMp3s() {
    if (mp3Primed) return;
    mp3Primed = true;
    for (const entry of Object.values(mp3Entries)) {
      if (!entry || entry.failed || !entry.audio) continue;
      const a = entry.audio;
      try {
        a.muted = true;
        a.currentTime = 0;
        const p = a.play();
        const finish = () => {
          try {
            a.pause();
            a.currentTime = 0;
          } catch {
            /* ignore */
          }
          a.muted = false;
          a.volume = 1.0;
        };
        if (p && typeof p.then === "function") {
          p.then(finish).catch(() => {
            a.muted = false;
            a.volume = 1.0;
            // Allow another gesture to retry priming if unlock failed.
            mp3Primed = false;
          });
        } else {
          finish();
        }
      } catch {
        a.muted = false;
        a.volume = 1.0;
        mp3Primed = false;
      }
    }
  }

  function unlockAudio() {
    ensureAudio();
    preloadMp3s();
    primeMp3s();
    return audioCtx;
  }

  function trackSfx(source, gain) {
    const entry = { source, gain };
    activeSfxNodes.push(entry);
    source.addEventListener(
      "ended",
      () => {
        const i = activeSfxNodes.indexOf(entry);
        if (i >= 0) activeSfxNodes.splice(i, 1);
      },
      { once: true }
    );
  }

  function stopMp3Elements() {
    for (const entry of Object.values(mp3Entries)) {
      const a = entry?.audio;
      if (!a) continue;
      try {
        if (!a.paused) a.pause();
        a.currentTime = 0;
        a.volume = 1.0;
        a.muted = false;
      } catch {
        /* ignore teardown races */
      }
    }
  }

  /** Fade out / stop any in-flight end-of-round (or other) SFX. */
  function stopAllSfx(fadeMs = 70) {
    stopMp3Elements();
    if (!activeSfxNodes.length) return;
    const ctx = audioCtx;
    const now = ctx ? ctx.currentTime : 0;
    const fade = Math.max(0.02, fadeMs / 1000);
    const nodes = activeSfxNodes.splice(0, activeSfxNodes.length);
    for (const { source, gain } of nodes) {
      try {
        if (ctx && gain) {
          const cur = Math.max(gain.gain.value, 0.0001);
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(cur, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + fade);
        }
        if (source) {
          try {
            source.stop(ctx ? now + fade + 0.03 : 0);
          } catch {
            /* already stopped */
          }
        }
      } catch {
        /* ignore teardown races */
      }
    }
  }

  /**
   * Prefer MP3; on missing/failed file (or rejected play()), run the
   * Web Audio synthesizer fallback. Pass restart:true for rapid re-triggers
   * (tap) so currentTime resets to 0.
   */
  function playWithFallback(key, fallbackFn, { restart = false } = {}) {
    if (state.muted) return;
    const entry = mp3Entries[key];
    if (!entry || entry.failed || !entry.audio) {
      if (typeof fallbackFn === "function") fallbackFn();
      return;
    }
    const a = entry.audio;
    try {
      a.volume = 1.0;
      a.muted = false;
      if (restart || !a.paused) {
        a.currentTime = 0;
      }
      const p = a.play();
      if (p && typeof p.then === "function") {
        p.catch(() => {
          // Autoplay / unlock misses are transient — keep the clip for later taps.
          if (state.muted) return;
          if (typeof fallbackFn === "function") fallbackFn();
        });
      }
    } catch {
      if (typeof fallbackFn === "function") fallbackFn();
    }
  }

  function tone({
    freq = 440,
    type = "sine",
    duration = 0.12,
    gain = 0.08,
    when = 0,
    slideTo = null,
    attack = 0.015,
    detune = 0,
  }) {
    if (state.muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (detune) osc.detune.setValueAtTime(detune, t0);
    if (slideTo != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + duration);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(attack, duration * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    trackSfx(osc, g);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  function noiseBurst({
    duration = 0.05,
    gain = 0.04,
    when = 0,
    filterFreq = 1800,
    filterType = "bandpass",
    q = 1.2,
    slideFilterTo = null,
  }) {
    if (state.muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.Q.value = q;
    if (slideFilterTo != null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, slideFilterTo), t0 + duration);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    trackSfx(src, g);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  /** Soft cork / party pop 「輕輕啵一聲」 */
  function playGentlePop({ when = 0, punch = 1 } = {}) {
    const g = 0.05 * punch;
    tone({ freq: 240, type: "sine", duration: 0.07, gain: g, when, slideTo: 95, attack: 0.008 });
    noiseBurst({ duration: 0.085, gain: 0.05 * punch, when: when + 0.015, filterFreq: 950, q: 0.9 });
    tone({
      freq: 170,
      type: "triangle",
      duration: 0.14,
      gain: 0.032 * punch,
      when: when + 0.04,
      slideTo: 68,
    });
  }

  /** Dramatic-yet-fun 3-note reveal sting 「dun-dun-dunnn」 */
  function playRevealSting({ when = 0 } = {}) {
    tone({ freq: 196, type: "triangle", duration: 0.12, gain: 0.07, when });
    tone({ freq: 196, type: "square", duration: 0.1, gain: 0.025, when, detune: -8 });
    tone({ freq: 175, type: "triangle", duration: 0.12, gain: 0.075, when: when + 0.14 });
    tone({ freq: 175, type: "square", duration: 0.1, gain: 0.028, when: when + 0.14, detune: 6 });
    tone({ freq: 131, type: "triangle", duration: 0.42, gain: 0.09, when: when + 0.3, attack: 0.02 });
    tone({ freq: 98, type: "sine", duration: 0.48, gain: 0.05, when: when + 0.3 });
  }

  function isDealerLoser(name) {
    if (!name) return false;
    if (state.settings?.opponent === "dealer" && state.players[1] && name === state.players[1]) {
      return true;
    }
    return /莊家|Dealer/i.test(String(name));
  }

  function playEndRoundSfx({ win, loserName = null, reason = null }) {
    if (state.muted) return;
    unlockAudio();
    // Timer-expiry boom is shared across modes (distinct clip from secret-hit boom).
    if (reason === "timeout") {
      SFX.timeoutBoom();
      return;
    }
    const mode = state.settings?.mode;
    if (mode === "defuse") {
      if (win) SFX.defuseWin();
      else SFX.boom({ synth: "defuseLose" });
      return;
    }
    if (mode === "pass") {
      if (isDealerLoser(loserName)) SFX.defuseWin({ synth: "passDealerWin" });
      else SFX.boom({ synth: "passPlayerLose" });
      return;
    }
    if (mode === "trigger") {
      SFX.boom({ synth: "triggerBoom" });
      return;
    }
    if (win) SFX.defuseWin();
    else SFX.boom({ synth: "defuseLose" });
  }

  /** Mode-specific Web Audio synthesizer cues kept as automatic MP3 fallbacks. */
  const Synth = {
    tap() {
      tone({ freq: 880, type: "triangle", duration: 0.05, gain: 0.05 });
      tone({ freq: 1320, type: "sine", duration: 0.04, gain: 0.025, when: 0.01 });
    },
    higher() {
      tone({ freq: 392, type: "sine", duration: 0.12, gain: 0.07 });
      tone({ freq: 523, type: "sine", duration: 0.14, gain: 0.07, when: 0.09 });
      tone({ freq: 659, type: "triangle", duration: 0.18, gain: 0.06, when: 0.18 });
    },
    lower() {
      tone({ freq: 587, type: "sine", duration: 0.12, gain: 0.07 });
      tone({ freq: 466, type: "sine", duration: 0.14, gain: 0.07, when: 0.1 });
      tone({ freq: 349, type: "triangle", duration: 0.2, gain: 0.055, when: 0.2 });
    },
    invalid() {
      tone({ freq: 120, type: "sine", duration: 0.14, gain: 0.07, slideTo: 80 });
      noiseBurst({ duration: 0.06, gain: 0.03, filterFreq: 220 });
    },
    tick() {
      tone({ freq: 760, type: "triangle", duration: 0.04, gain: 0.035 });
    },
    defuseWin() {
      // Ascending major arpeggio fanfare (C–E–G–C)
      const arpeggio = [523.25, 659.25, 783.99, 1046.5];
      arpeggio.forEach((f, i) => {
        tone({ freq: f, type: "triangle", duration: 0.26, gain: 0.072, when: i * 0.085 });
        tone({ freq: f * 2, type: "sine", duration: 0.2, gain: 0.02, when: i * 0.085 + 0.02 });
      });
      // Shimmering Christmas bell / chime chord
      const bellAt = 0.38;
      const chord = [1046.5, 1318.5, 1568, 2093];
      chord.forEach((f, i) => {
        tone({
          freq: f,
          type: "sine",
          duration: 0.55 + i * 0.05,
          gain: 0.045 - i * 0.005,
          when: bellAt + i * 0.03,
          attack: 0.008,
        });
      });
      noiseBurst({ duration: 0.1, gain: 0.028, when: bellAt + 0.02, filterFreq: 4200, q: 0.8 });
      noiseBurst({ duration: 0.08, gain: 0.02, when: bellAt + 0.14, filterFreq: 5200, q: 0.7 });
    },
    defuseLose() {
      // Descending fuse fizzle
      noiseBurst({
        duration: 0.22,
        gain: 0.05,
        when: 0,
        filterFreq: 2800,
        filterType: "lowpass",
        q: 0.7,
        slideFilterTo: 280,
      });
      tone({ freq: 420, type: "sawtooth", duration: 0.2, gain: 0.028, when: 0.02, slideTo: 90 });
      playGentlePop({ when: 0.2, punch: 0.95 });
      tone({ freq: 349, type: "triangle", duration: 0.16, gain: 0.06, when: 0.36 });
      tone({ freq: 262, type: "triangle", duration: 0.28, gain: 0.055, when: 0.5 });
    },
    passPlayerLose() {
      noiseBurst({ duration: 0.045, gain: 0.045, when: 0, filterFreq: 3200, q: 1.4 });
      noiseBurst({ duration: 0.035, gain: 0.04, when: 0.04, filterFreq: 2600, q: 1.1 });
      tone({ freq: 1100, type: "square", duration: 0.03, gain: 0.018, when: 0.02 });
      playGentlePop({ when: 0.1, punch: 1 });
      tone({
        freq: 311,
        type: "triangle",
        duration: 0.22,
        gain: 0.06,
        when: 0.28,
        slideTo: 247,
        attack: 0.03,
      });
      tone({
        freq: 247,
        type: "triangle",
        duration: 0.32,
        gain: 0.05,
        when: 0.48,
        slideTo: 196,
        attack: 0.04,
      });
    },
    passDealerWin() {
      playGentlePop({ when: 0, punch: 1.05 });
      const flourish = [784, 988, 1175, 1568];
      flourish.forEach((f, i) => {
        tone({
          freq: f,
          type: i % 2 ? "sine" : "triangle",
          duration: 0.2 + i * 0.04,
          gain: 0.055,
          when: 0.12 + i * 0.07,
        });
      });
      tone({ freq: 2093, type: "sine", duration: 0.35, gain: 0.03, when: 0.42 });
      noiseBurst({ duration: 0.07, gain: 0.022, when: 0.2, filterFreq: 3800 });
    },
    triggerBoom() {
      tone({ freq: 90, type: "sine", duration: 0.1, gain: 0.08, when: 0, slideTo: 55, attack: 0.005 });
      playGentlePop({ when: 0.02, punch: 1.35 });
      noiseBurst({ duration: 0.12, gain: 0.07, when: 0.03, filterFreq: 700, filterType: "bandpass", q: 0.6 });
      playRevealSting({ when: 0.2 });
    },
    timeoutBoom() {
      // Urgent short double-beep alarm into party pop + reveal sting
      tone({ freq: 920, type: "square", duration: 0.08, gain: 0.055, when: 0, attack: 0.005 });
      tone({ freq: 920, type: "square", duration: 0.08, gain: 0.055, when: 0.12, attack: 0.005 });
      tone({ freq: 90, type: "sine", duration: 0.1, gain: 0.075, when: 0.26, slideTo: 55, attack: 0.005 });
      playGentlePop({ when: 0.28, punch: 1.3 });
      noiseBurst({ duration: 0.11, gain: 0.065, when: 0.29, filterFreq: 700, q: 0.6 });
      playRevealSting({ when: 0.46 });
    },
  };

  const SFX = {
    tap() {
      playWithFallback("tap", Synth.tap, { restart: true });
    },
    /** Soft confirmation when host switches Muted → Sound On (synth only). */
    unmuteConfirm() {
      tone({ freq: 659, type: "sine", duration: 0.14, gain: 0.055, attack: 0.01 });
      tone({ freq: 988, type: "triangle", duration: 0.22, gain: 0.045, when: 0.09 });
      tone({ freq: 1319, type: "sine", duration: 0.28, gain: 0.03, when: 0.18 });
    },
    higher() {
      playWithFallback("higher", Synth.higher);
    },
    lower() {
      playWithFallback("lower", Synth.lower);
    },
    invalid() {
      playWithFallback("invalid", Synth.invalid);
    },
    tension() {
      noiseBurst({ duration: 0.04, gain: 0.035, filterFreq: 2400 });
      tone({ freq: 980, type: "square", duration: 0.03, gain: 0.02 });
    },
    tick() {
      playWithFallback("tick", Synth.tick, { restart: true });
    },
    defuseWin({ synth = "defuseWin" } = {}) {
      const fallback = Synth[synth] || Synth.defuseWin;
      playWithFallback("defuseWin", fallback);
    },
    boom({ synth = "defuseLose" } = {}) {
      const fallback = Synth[synth] || Synth.defuseLose;
      playWithFallback("boom", fallback);
    },
    timeoutBoom() {
      playWithFallback("timeoutBoom", Synth.timeoutBoom);
    },
  };

  /* ========== Helpers ========== */
  function ceilLog2(n) {
    if (n <= 1) return 0;
    return Math.ceil(Math.log2(n));
  }

  function rangeSize(min, max) {
    return max - min + 1;
  }

  function standardFuse(min, max) {
    return Math.max(1, ceilLog2(rangeSize(min, max)));
  }

  function shortFuse(min, max) {
    return Math.max(1, standardFuse(min, max) - 2);
  }

  function midpoint(low, high) {
    return Math.floor((low + high) / 2);
  }

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function selectedValue(name) {
    const el = document.querySelector(`input[name="${name}"]:checked`);
    return el ? el.value : null;
  }

  function parseRangeSettings() {
    const preset = selectedValue("range");
    if (preset === "custom") {
      const min = Number(els.customMin.value);
      const max = Number(els.customMax.value);
      return { min, max, label: `${min}–${max}`, custom: true };
    }
    const [a, b] = preset.split("-").map(Number);
    return { min: a, max: b, label: `${a}–${b}`, custom: false };
  }

  function validateCustomRange(min, max) {
    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      return "請輸入整數 Enter whole numbers";
    }
    if (min < 1) return "最小須 ≥ 1 · Min must be ≥ 1";
    if (!(max > min)) return "最大須大於最小 · Max must be > Min";
    if (rangeSize(min, max) < 2) return "範圍至少要有 2 個數字 · Need at least 2 numbers";
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
      return "數字太大 Number is too large";
    }
    if (max > MAX_CUSTOM_BOUND) {
      return `最大不可超過 ${MAX_CUSTOM_BOUND} · Max cannot exceed ${MAX_CUSTOM_BOUND}`;
    }
    return null;
  }

  function parseTimerSettings() {
    const enabled = selectedValue("timer") === "on";
    const unit = selectedValue("timerUnit") || "seconds";
    const raw = Number(els.timerValue.value);
    return { enabled, unit, value: raw };
  }

  function validateTimerSettings({ enabled, unit, value }) {
    if (!enabled) return null;
    if (!Number.isInteger(value)) {
      return "請輸入整數時間 Enter a whole-number duration";
    }
    if (unit === "minutes") {
      if (value < TIMER_MIN_MINUTES || value > TIMER_MAX_MINUTES) {
        return `分鐘須為 ${TIMER_MIN_MINUTES}–${TIMER_MAX_MINUTES} · Minutes must be ${TIMER_MIN_MINUTES}–${TIMER_MAX_MINUTES}`;
      }
      return null;
    }
    if (value < TIMER_MIN_SECONDS || value > TIMER_MAX_SECONDS) {
      return `秒數須為 ${TIMER_MIN_SECONDS}–${TIMER_MAX_SECONDS} · Seconds must be ${TIMER_MIN_SECONDS}–${TIMER_MAX_SECONDS}`;
    }
    return null;
  }

  function timerDurationSeconds({ enabled, unit, value }) {
    if (!enabled) return 0;
    if (unit === "minutes") return value * 60;
    return value;
  }

  function formatTimerDisplay(totalSeconds) {
    const secs = Math.max(0, Math.ceil(totalSeconds));
    if (secs < 60) return `${secs}s`;
    const mm = Math.floor(secs / 60);
    const ss = secs % 60;
    return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  }

  function updateTimerHint() {
    const timer = parseTimerSettings();
    const err = validateTimerSettings(timer);
    if (!timer.enabled) {
      els.timerHint.textContent = `秒 ${TIMER_MIN_SECONDS}–${TIMER_MAX_SECONDS} · 分鐘 ${TIMER_MIN_MINUTES}–${TIMER_MAX_MINUTES} · Seconds ${TIMER_MIN_SECONDS}–${TIMER_MAX_SECONDS} · Minutes ${TIMER_MIN_MINUTES}–${TIMER_MAX_MINUTES}`;
      els.timerHint.classList.remove("is-error");
      return err;
    }
    if (err) {
      els.timerHint.textContent = err;
      els.timerHint.classList.add("is-error");
    } else {
      const total = timerDurationSeconds(timer);
      els.timerHint.textContent =
        timer.unit === "minutes"
          ? `共 ${total} 秒 · ${formatTimerDisplay(total)} total`
          : `秒 ${TIMER_MIN_SECONDS}–${TIMER_MAX_SECONDS} · 分鐘 ${TIMER_MIN_MINUTES}–${TIMER_MAX_MINUTES}`;
      els.timerHint.classList.remove("is-error");
    }
    return err;
  }

  function maxInputDigits() {
    const hi = Math.max(1, Math.trunc(state.originalHigh || state.high || 1));
    return Math.max(1, String(hi).length);
  }

  function callLocked() {
    return Date.now() < state.callLockUntil;
  }

  function lockCalls() {
    state.callLockUntil = Date.now() + CALL_LOCK_MS;
  }

  function clearPendingCallbacks() {
    if (state.endTimerId != null) {
      clearTimeout(state.endTimerId);
      state.endTimerId = null;
    }
    if (state.dealerTimerId != null) {
      clearTimeout(state.dealerTimerId);
      state.dealerTimerId = null;
    }
  }

  function parseCustomFuseValue() {
    const raw = String(els.customFuse.value ?? "").trim();
    if (raw === "") return { raw, value: NaN, blank: true };
    return { raw, value: Number(raw), blank: false };
  }

  function validateCustomFuse(value, { blank = false } = {}) {
    if (blank || value === "" || value == null || Number.isNaN(value)) {
      return "請輸入 1–99 的整數 Enter a whole number from 1–99";
    }
    if (!Number.isInteger(value)) {
      return "請輸入整數 Enter a whole number";
    }
    if (value < CUSTOM_FUSE_MIN || value > CUSTOM_FUSE_MAX) {
      return `引線須為 ${CUSTOM_FUSE_MIN}–${CUSTOM_FUSE_MAX} · Fuse must be ${CUSTOM_FUSE_MIN}–${CUSTOM_FUSE_MAX}`;
    }
    return null;
  }

  function fuseForSettings(min, max, fuseMode, customCount) {
    if (fuseMode === "none") return null;
    if (fuseMode === "short") return shortFuse(min, max);
    if (fuseMode === "custom") return customCount;
    return standardFuse(min, max);
  }

  function syncCustomFuseDefault() {
    const range = parseRangeSettings();
    if (!Number.isFinite(range.min) || !Number.isFinite(range.max) || range.max <= range.min) {
      return;
    }
    els.customFuse.value = String(standardFuse(range.min, range.max));
  }

  function updateCustomFuseHint() {
    const fuseMode = selectedValue("fuse");
    if (fuseMode !== "custom") {
      els.customFuseHint.textContent = `整數 ${CUSTOM_FUSE_MIN}–${CUSTOM_FUSE_MAX} · Whole numbers ${CUSTOM_FUSE_MIN}–${CUSTOM_FUSE_MAX}`;
      els.customFuseHint.classList.remove("is-error");
      return null;
    }
    const parsed = parseCustomFuseValue();
    const err = validateCustomFuse(parsed.value, { blank: parsed.blank });
    if (err) {
      els.customFuseHint.textContent = err;
      els.customFuseHint.classList.add("is-error");
    } else {
      els.customFuseHint.textContent = `整數 ${CUSTOM_FUSE_MIN}–${CUSTOM_FUSE_MAX} · Whole numbers ${CUSTOM_FUSE_MIN}–${CUSTOM_FUSE_MAX}`;
      els.customFuseHint.classList.remove("is-error");
    }
    return err;
  }

  function updateFusePreview() {
    const mode = selectedValue("mode");
    const fuseMode = selectedValue("fuse");
    const range = parseRangeSettings();
    if (mode !== "defuse") {
      els.fusePreview.textContent = "";
      return;
    }
    if (!Number.isFinite(range.min) || !Number.isFinite(range.max) || range.max <= range.min) {
      els.fusePreview.textContent = "";
      return;
    }
    const std = standardFuse(range.min, range.max);
    if (fuseMode === "none") {
      els.fusePreview.textContent = "· 無限 Unlimited";
    } else if (fuseMode === "short") {
      els.fusePreview.textContent = `· ${shortFuse(range.min, range.max)} 次 guesses`;
    } else if (fuseMode === "custom") {
      const parsed = parseCustomFuseValue();
      if (parsed.blank || !Number.isInteger(parsed.value)) {
        els.fusePreview.textContent = "· —";
      } else {
        els.fusePreview.textContent = `· ${parsed.value} 次 guesses`;
      }
    } else {
      els.fusePreview.textContent = `· ${std} 次 guesses`;
    }
  }

  function updateLobbyVisibility() {
    const mode = selectedValue("mode");
    const opponent = selectedValue("opponent");
    const range = selectedValue("range");
    const timerOn = selectedValue("timer") === "on";
    const fuseMode = selectedValue("fuse");
    // Trigger mode: open party play — hide fuse + opponent/name selectors.
    const fuseCustomOn = mode === "defuse" && fuseMode === "custom";
    els.passOptions.hidden = mode !== "pass";
    els.fuseBlock.hidden = mode !== "defuse";
    if (els.fuseHint) {
      els.fuseHint.hidden = mode !== "defuse" || fuseMode !== "standard";
    }
    els.fuseCustom.hidden = !fuseCustomOn;
    els.customFuse.disabled = !fuseCustomOn;
    const customOn = range === "custom";
    els.customRange.hidden = !customOn;
    els.customMin.disabled = !customOn;
    els.customMax.disabled = !customOn;
    els.timerCustom.hidden = !timerOn;
    els.timerValue.disabled = !timerOn;
    if (mode === "pass") {
      const vsDealer = opponent === "dealer";
      els.player2Label.hidden = vsDealer;
      if (vsDealer) {
        els.player2Name.value = "莊家 Dealer";
      } else if (els.player2Name.value === "莊家 Dealer") {
        els.player2Name.value = "玩家二 P2";
      }
    }
    updateFusePreview();
    updateCustomFuseHint();
    updateTimerHint();
  }

  function setMuteUI() {
    els.btnMute.classList.toggle("is-active", state.muted);
    els.btnMute.setAttribute("aria-pressed", String(state.muted));
    els.btnMute.title = state.muted ? "靜音 Muted" : "音效開啟 Sound On";
    els.btnMute.querySelector(".btn-zh").textContent = state.muted ? "靜音" : "音效開啟";
    els.btnMute.querySelector(".btn-en").textContent = state.muted ? "Muted" : "Sound On";
  }

  function modeLabel(mode) {
    if (mode === "defuse") return "拆彈模式 Defuse";
    if (mode === "pass") return "傳炸彈 Pass";
    if (mode === "trigger") return "中招就輸 Trigger";
    return mode || "";
  }

  function endModeEyebrow(mode) {
    if (mode === "defuse") return "拆彈模式 • DEFUSE";
    if (mode === "pass") return "傳炸彈 • PASS THE BOMB";
    if (mode === "trigger") return "中招就輸 • TRIGGER THE BOMB";
    return modeLabel(mode);
  }

  function updateStatusChip() {
    if (state.view === "lobby") {
      els.statusChip.textContent = "主頁 Home";
      return;
    }
    const s = state.settings;
    if (!s) return;
    let extra = "";
    if (s.mode === "defuse") {
      if (s.fuseMax == null) extra = " · 無限次 No fuse";
      else extra = ` · 引線 Fuse ${state.fuseLeft ?? s.fuseMax}/${s.fuseMax}`;
    } else if (s.mode === "pass") {
      extra = ` · ${s.opponent === "dealer" ? "vs 莊家 Dealer" : "雙人 2P"}`;
    } else if (s.mode === "trigger") {
      extra = ` · 安全過關 Safe ${state.safeCalls}`;
    }
    els.statusChip.textContent = `${modeLabel(s.mode)} · ${s.rangeLabel}${extra}`;
  }

  function showView(view) {
    state.view = view;
    els.lobbyView.hidden = view !== "lobby";
    els.gameView.hidden = view !== "game";
    els.endView.hidden = view !== "end";
    updateStatusChip();
  }

  function clearTimers() {
    if (state.timerId != null) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
    if (state.tensionTickId != null) {
      clearInterval(state.tensionTickId);
      state.tensionTickId = null;
    }
  }

  /* ========== Decor ========== */
  function buildFairyLights() {
    const colors = ["#c41e3a", "#d4af37", "#2f8f4e", "#ff6b6b", "#f0d78c"];
    const frag = document.createDocumentFragment();
    const count = 24;
    for (let i = 0; i < count; i++) {
      const x = (i + 0.5) * (1200 / count);
      const y = 18 + Math.sin(i * 0.9) * 8;
      const color = colors[i % colors.length];
      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", String(x));
      circle.setAttribute("cy", String(y + 6));
      circle.setAttribute("r", "5");
      circle.setAttribute("fill", color);
      circle.setAttribute("class", "bulb");
      circle.style.color = color;
      circle.style.animationDelay = `${(i % 7) * 0.22}s`;
      frag.appendChild(circle);
    }
    els.lightBulbs.appendChild(frag);
  }

  function buildSnow() {
    const count = window.matchMedia("(max-width: 560px)").matches ? 28 : 48;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const flake = document.createElement("span");
      flake.className = "snowflake";
      const size = 2 + Math.random() * 4;
      flake.style.width = `${size}px`;
      flake.style.height = `${size}px`;
      flake.style.left = `${Math.random() * 100}%`;
      flake.style.setProperty("--drift", `${(Math.random() - 0.5) * 80}px`);
      flake.style.animationDuration = `${8 + Math.random() * 12}s`;
      flake.style.animationDelay = `${-Math.random() * 16}s`;
      flake.style.opacity = String(0.35 + Math.random() * 0.5);
      frag.appendChild(flake);
    }
    els.snowLayer.appendChild(frag);
  }

  function burstConfetti() {
    els.confetti.innerHTML = "";
    const colors = ["#c41e3a", "#d4af37", "#2f8f4e", "#f7f0dd", "#ff6b6b"];
    for (let i = 0; i < 36; i++) {
      const bit = document.createElement("span");
      const angle = (Math.PI * 2 * i) / 36 + Math.random() * 0.3;
      const dist = 60 + Math.random() * 120;
      bit.style.background = colors[i % colors.length];
      bit.style.setProperty("--x", `${Math.cos(angle) * dist}px`);
      bit.style.setProperty("--y", `${Math.sin(angle) * dist - 40}px`);
      bit.style.setProperty("--r", `${Math.random() * 480}deg`);
      bit.style.animationDelay = `${Math.random() * 0.12}s`;
      els.confetti.appendChild(bit);
    }
  }

  /* ========== Game UI ========== */
  function setFeedback(zh, en, kind = "") {
    els.feedbackBanner.classList.remove("is-higher", "is-lower", "is-invalid");
    if (kind) els.feedbackBanner.classList.add(`is-${kind}`);
    els.feedbackBanner.innerHTML = `<span class="feedback-zh">${zh}</span><span class="feedback-en">${en}</span>`;
  }

  function renderFuseDots() {
    els.fuseDots.innerHTML = "";
    if (state.settings?.mode !== "defuse") return;
    if (state.fuseMax == null) {
      const dot = document.createElement("span");
      dot.className = "fuse-dot unlimited";
      dot.textContent = "無限次 No fuse";
      els.fuseDots.appendChild(dot);
      return;
    }
    if (state.fuseMax > FUSE_DOT_DISPLAY_MAX) {
      const badge = document.createElement("span");
      const spent = state.fuseLeft <= 0;
      badge.className = "fuse-dot count-badge" + (spent ? " spent" : "");
      badge.textContent = `剩餘引線 ${state.fuseLeft} / ${state.fuseMax}`;
      els.fuseDots.appendChild(badge);
      return;
    }
    for (let i = 0; i < state.fuseMax; i++) {
      const dot = document.createElement("span");
      dot.className = "fuse-dot" + (i >= state.fuseLeft ? " spent" : "");
      els.fuseDots.appendChild(dot);
    }
  }

  function renderRangeBar() {
    const span = state.originalHigh - state.originalLow;
    if (span <= 0) {
      els.rangeAlive.style.left = "0%";
      els.rangeAlive.style.width = "100%";
      return;
    }
    const leftPct = ((state.low - state.originalLow) / span) * 100;
    const widthPct = ((state.high - state.low) / span) * 100;
    els.rangeAlive.style.left = `${Math.max(0, leftPct)}%`;
    els.rangeAlive.style.width = `${Math.max(2, widthPct)}%`;
  }

  function renderStats() {
    const remain = rangeSize(state.low, state.high);
    els.liveRange.textContent = `${state.low} – ${state.high}`;
    els.remainCount.innerHTML = `<em>仲有</em> ${remain} <em>個</em>`;
    if (state.settings?.mode === "trigger") {
      els.callCount.innerHTML = `<em>安全過關</em> Safe calls: ${state.safeCalls}`;
    } else {
      els.callCount.innerHTML = `<em>已估</em> ${state.calls} <em>次</em>`;
    }
    renderRangeBar();
  }

  function renderInput() {
    els.inputDisplay.textContent = state.input === "" ? "—" : state.input;
  }

  function renderHistory() {
    els.callHistory.innerHTML = "";
    const frag = document.createDocumentFragment();
    state.history.forEach((item) => {
      const li = document.createElement("li");
      li.className = "call-chip";
      const who = item.who ? ` · ${item.who}` : "";
      li.innerHTML = `
        <span class="call-num">${item.value}</span>
        <span class="call-note">${item.note}${who}</span>
      `;
      frag.appendChild(li);
    });
    els.callHistory.appendChild(frag);
  }

  function renderQuickPills() {
    const remain = rangeSize(state.low, state.high);
    if (remain > QUICK_PILL_THRESHOLD || state.ended) {
      els.quickPills.hidden = true;
      els.pillRow.innerHTML = "";
      return;
    }
    els.quickPills.hidden = false;
    els.pillRow.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (let n = state.low; n <= state.high; n++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pill";
      btn.textContent = String(n);
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", (ev) => {
        if (state.ended || state.view !== "game") return;
        if (ev.detail > 1 || callLocked()) return;
        if (isDealerTurn()) return;
        unlockAudio();
        const y = window.scrollY;
        state.input = String(n);
        renderInput();
        els.inputHint.textContent = "";
        SFX.tap();
        submitCall();
        window.scrollTo(0, y);
      });
      frag.appendChild(btn);
    }
    els.pillRow.appendChild(frag);
  }

  function renderTurnBanner() {
    if (state.settings?.mode !== "pass") {
      els.turnBanner.hidden = true;
      return;
    }
    els.turnBanner.hidden = false;
    const name = state.players[state.turnIndex] || "—";
    els.turnBanner.innerHTML = `<em>輪到</em> ${name} <em>Turn</em>`;
  }

  function updateTensionVisual() {
    const mode = state.settings?.mode;
    const fuseTense =
      mode === "defuse" &&
      state.fuseLeft != null &&
      state.fuseLeft <= 2 &&
      !state.ended;
    const narrowTense =
      (mode === "pass" || mode === "trigger") &&
      rangeSize(state.low, state.high) <= TENSION_REMAIN_THRESHOLD &&
      !state.ended;
    const timerTense =
      !!state.timerEnabled &&
      !state.ended &&
      state.view === "game" &&
      !els.timerWrap.hidden &&
      state.timerLeft <= TIMER_URGENT_SECONDS &&
      state.timerLeft > 0;
    els.ornamentStage.classList.toggle("is-tension", fuseTense || narrowTense || timerTense);
  }

  function hideBombReveal() {
    els.bombFace.hidden = true;
    els.bombFace.setAttribute("aria-hidden", "true");
    els.bombFace.textContent = "";
  }

  function showBombReveal(secret) {
    els.bombFace.textContent = String(secret);
    els.bombFace.hidden = false;
    els.bombFace.setAttribute("aria-hidden", "false");
  }

  function wireBombPngFallbacks() {
    document.querySelectorAll(".bomb-png").forEach((img) => {
      const fallback = img.parentElement?.querySelector(".bomb-fallback");
      if (!fallback) return;
      const showFallback = () => {
        img.hidden = true;
        fallback.hidden = false;
      };
      img.addEventListener("error", showFallback);
      if (img.complete && img.naturalWidth === 0) showFallback();
    });
  }

  function startTensionLoop() {
    if (state.tensionTickId != null) {
      clearInterval(state.tensionTickId);
      state.tensionTickId = null;
    }
    const tense =
      state.settings?.mode === "defuse" &&
      state.fuseLeft != null &&
      state.fuseLeft <= 2 &&
      !state.ended;
    if (!tense) return;
    state.tensionTickId = window.setInterval(() => {
      if (state.ended || state.view !== "game") return;
      SFX.tension();
    }, 1400);
  }

  function stopGuessTimer() {
    if (state.timerId != null) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function clearGuessTimerDisplay() {
    stopGuessTimer();
    els.timerWrap.hidden = true;
    updateTensionVisual();
    els.timerWrap.classList.remove("is-urgent");
    els.timerFill.style.width = "100%";
    els.timerText.textContent = formatTimerDisplay(state.timerSeconds || DEFAULT_TIMER_VALUE);
  }

  function startGuessTimer() {
    stopGuessTimer();
    if (!state.timerEnabled || state.ended || state.view !== "game") {
      clearGuessTimerDisplay();
      return;
    }
    // Dealer AI does not use the human timer while thinking — pause cleanly.
    if (isDealerTurn()) {
      els.timerWrap.hidden = true;
      els.timerWrap.classList.remove("is-urgent");
      updateTensionVisual();
      return;
    }
    const duration = Math.max(1, state.timerSeconds || DEFAULT_TIMER_VALUE);
    els.timerWrap.hidden = false;
    state.timerLeft = duration;
    els.timerText.textContent = formatTimerDisplay(state.timerLeft);
    els.timerFill.style.width = "100%";
    els.timerWrap.classList.toggle("is-urgent", state.timerLeft <= TIMER_URGENT_SECONDS);
    updateTensionVisual();

    state.timerId = window.setInterval(() => {
      if (state.ended || state.view !== "game") {
        clearGuessTimerDisplay();
        return;
      }
      if (isDealerTurn()) {
        stopGuessTimer();
        els.timerWrap.hidden = true;
        updateTensionVisual();
        return;
      }
      state.timerLeft -= 1;
      const pct = Math.max(0, (state.timerLeft / duration) * 100);
      els.timerFill.style.width = `${pct}%`;
      els.timerText.textContent = formatTimerDisplay(Math.max(0, state.timerLeft));
      if (state.timerLeft <= TIMER_URGENT_SECONDS && state.timerLeft > 0) {
        els.timerWrap.classList.add("is-urgent");
        updateTensionVisual();
        SFX.tick();
      }
      if (state.timerLeft <= 0) {
        stopGuessTimer();
        onTimerExpired();
      }
    }, 1000);
  }

  function isDealerTurn() {
    return (
      state.settings?.mode === "pass" &&
      state.settings?.opponent === "dealer" &&
      state.turnIndex === 1
    );
  }

  function currentPlayerName() {
    if (state.settings?.mode !== "pass") return "";
    return state.players[state.turnIndex] || "";
  }

  /* ========== Core game ========== */
  function collectSettings() {
    const mode = selectedValue("mode");
    const range = parseRangeSettings();
    if (range.custom) {
      const err = validateCustomRange(range.min, range.max);
      if (err) return { error: err };
    } else if (!Number.isInteger(range.min) || !Number.isInteger(range.max) || range.max <= range.min) {
      return { error: "範圍無效 Invalid range" };
    }

    const fuseMode = selectedValue("fuse") || "standard";
    let customFuseCount = null;
    if (mode === "defuse" && fuseMode === "custom") {
      const parsed = parseCustomFuseValue();
      const fuseError = validateCustomFuse(parsed.value, { blank: parsed.blank });
      if (fuseError) return { error: fuseError };
      customFuseCount = parsed.value;
    }
    const timer = parseTimerSettings();
    const timerError = validateTimerSettings(timer);
    if (timerError) return { error: timerError };
    const opponent = selectedValue("opponent") || "pvp";
    const p1 = (els.player1Name.value || "玩家一 P1").trim() || "玩家一 P1";
    let p2 = (els.player2Name.value || "玩家二 P2").trim() || "玩家二 P2";
    if (mode === "pass" && opponent === "dealer") p2 = "莊家 Dealer";

    const fuseMax =
      mode === "defuse" ? fuseForSettings(range.min, range.max, fuseMode, customFuseCount) : null;
    const timerSeconds = timerDurationSeconds(timer);

    return {
      settings: {
        mode,
        opponent: mode === "pass" ? opponent : null,
        rangeLabel: range.label,
        min: range.min,
        max: range.max,
        fuseMode: mode === "defuse" ? fuseMode : "none",
        fuseMax,
        customFuseCount,
        timer: timer.enabled,
        timerSeconds,
        timerUnit: timer.unit,
        timerValue: timer.value,
        players: mode === "pass" ? [p1, p2] : [],
      },
    };
  }

  function startGame(settings) {
    stopAllSfx();
    clearTimers();
    clearPendingCallbacks();
    state.roundId += 1;
    state.callLockUntil = 0;
    state.settings = settings;
    state.secret = randomInt(settings.min, settings.max);
    state.low = settings.min;
    state.high = settings.max;
    state.originalLow = settings.min;
    state.originalHigh = settings.max;
    state.fuseMax = settings.fuseMax;
    state.fuseLeft = settings.fuseMax;
    state.calls = 0;
    state.safeCalls = 0;
    state.history = [];
    state.input = "";
    state.turnIndex = 0;
    state.players = settings.players.slice();
    state.ended = false;
    state.winner = null;
    state.loserName = null;
    state.endReason = null;
    state.timerEnabled = !!settings.timer;
    state.timerSeconds = settings.timerSeconds || DEFAULT_TIMER_VALUE;
    state.timerLeft = state.timerSeconds;

    els.ornamentStage.classList.remove("is-win", "is-lose", "is-tension");
    els.confetti.innerHTML = "";
    hideBombReveal();
    els.inputHint.textContent = "";
    els.keypad.classList.add("is-ready");

    showView("game");
    setFeedback("準備好未？", "開始估數字 Start guessing");
    renderFuseDots();
    renderStats();
    renderInput();
    renderHistory();
    renderQuickPills();
    renderTurnBanner();
    updateTensionVisual();
    startTensionLoop();
    startGuessTimer();
    updateStatusChip();
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });

    // If somehow dealer starts first (shouldn't), handle it.
    maybeDealerMove();
  }

  function appendHistory(value, note, who) {
    state.history.unshift({ value, note, who });
    renderHistory();
  }

  function advanceTurn() {
    if (state.settings?.mode !== "pass") return;
    state.turnIndex = (state.turnIndex + 1) % state.players.length;
    renderTurnBanner();
  }

  function burnFuse() {
    if (state.settings?.mode !== "defuse") return false;
    if (state.fuseLeft == null) return false;
    state.fuseLeft -= 1;
    renderFuseDots();
    updateTensionVisual();
    startTensionLoop();
    updateStatusChip();
    return state.fuseLeft <= 0;
  }

  function endGame({ win, loserName = null, reason = null }) {
    clearTimers();
    clearGuessTimerDisplay();
    state.ended = true;
    state.winner = win;
    state.loserName = loserName;
    state.endReason = reason;
    showBombReveal(state.secret);
    els.ornamentStage.classList.remove("is-tension");

    playEndRoundSfx({ win, loserName, reason });

    if (win) {
      els.ornamentStage.classList.add("is-win");
      burstConfetti();
      if (state.settings.mode === "defuse") {
        state.streak += 1;
        localStorage.setItem("fuseChristmasStreak", String(state.streak));
      }
    } else {
      els.ornamentStage.classList.add("is-lose");
      if (state.settings.mode === "defuse") {
        state.streak = 0;
        localStorage.setItem("fuseChristmasStreak", "0");
      }
    }

    const endedRound = state.roundId;
    // Brief reveal then end screen
    state.endTimerId = window.setTimeout(() => {
      state.endTimerId = null;
      if (state.roundId !== endedRound || !state.ended || state.view !== "game") return;
      renderEndScreen();
      showView("end");
    }, 700);
  }

  function renderEndScreen() {
    const s = state.settings;
    els.endCard.classList.toggle("is-win", !!state.winner);
    els.endCard.classList.toggle("is-lose", !state.winner);

    if (els.endCallsLabel) {
      els.endCallsLabel.innerHTML =
        s.mode === "trigger"
          ? "<em>安全過關次數</em> Safe calls before boom"
          : "<em>總共估咗</em> Calls";
    }

    els.endEyebrow.textContent = endModeEyebrow(s.mode);

    if (s.mode === "defuse") {
      if (state.winner) {
        els.endTitle.textContent = "拆彈成功！ Defused!";
      } else {
        els.endTitle.textContent = "引線燒晒！下次再嚟 Soft pop — try again";
      }
      els.endStreakItem.hidden = false;
      els.endLoserItem.hidden = true;
      els.endStreak.textContent = String(state.streak);
      els.endCalls.textContent = String(state.calls);
    } else if (s.mode === "trigger") {
      if (state.endReason === "timeout") {
        els.endTitle.textContent = "時間到！炸彈爆咗！ Time's up · Boom!";
      } else {
        els.endTitle.textContent = "中招！炸彈爆咗！ Boom!";
      }
      els.endStreakItem.hidden = true;
      els.endLoserItem.hidden = true;
      // Calls made before the bomb went off = safe calls only.
      els.endCalls.textContent = String(state.safeCalls);
    } else {
      if (state.endReason === "timeout") {
        els.endTitle.textContent = "時間到！炸彈爆咗！ Time's up · Boom!";
      } else {
        els.endTitle.textContent = `${state.loserName || "—"} 中招！炸彈爆咗！ Boom!`;
      }
      els.endStreakItem.hidden = true;
      els.endLoserItem.hidden = false;
      els.endLoser.textContent = state.loserName || "—";
      els.endCalls.textContent = String(state.calls);
    }

    els.endSecret.textContent = String(state.secret);
  }

  function onTimerExpired() {
    if (state.ended || state.view !== "game") return;
    els.inputHint.textContent = "時間到 Time's up";
    state.input = "";
    renderInput();

    if (state.settings.mode === "defuse") {
      const dead = burnFuse();
      appendHistory("⏱", "時間到 Time's up", "");
      if (dead) {
        setFeedback("引線燒盡", "Fuse burned out", "invalid");
        endGame({ win: false, reason: "timeout" });
        return;
      }
      SFX.invalid();
      setFeedback("時間到", "Time's up — fuse burns", "invalid");
      startGuessTimer();
      return;
    }

    if (state.settings.mode === "trigger") {
      // Open party: timer out = current caller triggers the bomb.
      appendHistory("⏱", "時間到 · 引爆 Time's up · Boom", "");
      setFeedback("時間到！炸彈爆咗！", "Time's up · Boom!", "invalid");
      endGame({ win: false, reason: "timeout" });
      return;
    }

    // Pass the bomb: timeout gently pops the bomb — current player loses.
    const who = currentPlayerName();
    appendHistory("⏱", "時間到 Time's up", who);
    setFeedback("時間到！炸彈爆咗！", "Time's up · Boom!", "invalid");
    endGame({ win: false, loserName: who, reason: "timeout" });
  }

  function submitCall(forcedValue) {
    if (state.ended || state.view !== "game") return;
    if (isDealerTurn() && forcedValue == null) return;
    if (forcedValue == null && callLocked()) return;

    let value;
    if (forcedValue != null) {
      value = forcedValue;
    } else {
      if (state.input === "") {
        els.inputHint.textContent = "請輸入數字 Enter a number";
        setFeedback("空白", "Type a number first", "invalid");
        SFX.invalid();
        return;
      }
      value = Number(state.input);
      if (!Number.isInteger(value)) {
        els.inputHint.textContent = "請輸入整數 Whole numbers only";
        setFeedback("非整數", "Integers only", "invalid");
        SFX.invalid();
        return;
      }
    }

    if (value < state.low || value > state.high) {
      els.inputHint.textContent = `超出範圍 Out of range · ${state.low}–${state.high}`;
      setFeedback("超出範圍", `${state.low} – ${state.high}`, "invalid");
      SFX.invalid();
      return;
    }

    els.inputHint.textContent = "";
    lockCalls();
    const who = currentPlayerName();
    state.calls += 1;
    state.input = "";
    renderInput();
    stopGuessTimer();

    if (value === state.secret) {
      if (state.settings.mode === "defuse") {
        appendHistory(value, "拆彈成功 Defused!", who);
        setFeedback("拆彈成功！", "Defused!", "higher");
        endGame({ win: true });
      } else if (state.settings.mode === "trigger") {
        appendHistory(value, "中招！炸彈爆咗！ Boom!", who);
        setFeedback("中招！炸彈爆咗！", "Boom!", "invalid");
        renderStats();
        updateStatusChip();
        endGame({ win: false });
      } else {
        appendHistory(value, "中招！炸彈爆咗！ Boom!", who);
        setFeedback("中招！炸彈爆咗！", "Boom!", "invalid");
        endGame({ win: false, loserName: who });
      }
      return;
    }

    // Safe guess — shrink the live window.
    if (state.settings.mode === "trigger") {
      state.safeCalls += 1;
    }

    if (value < state.secret) {
      state.low = value + 1;
      appendHistory(value, "再大啲 Higher", who);
      setFeedback("再大啲", "Higher", "higher");
      SFX.higher();
    } else {
      state.high = value - 1;
      appendHistory(value, "再細啲 Lower", who);
      setFeedback("再細啲", "Lower", "lower");
      SFX.lower();
    }

    renderStats();
    renderQuickPills();
    updateStatusChip();
    updateTensionVisual();

    if (state.settings.mode === "defuse") {
      const dead = burnFuse();
      if (dead) {
        setFeedback("引線燒盡", "Fuse burned out", "invalid");
        endGame({ win: false });
        return;
      }
      // Edge: window collapsed incorrectly shouldn't happen; still guard.
      if (state.low > state.high) {
        endGame({ win: false });
        return;
      }
      startGuessTimer();
      return;
    }

    if (state.settings.mode === "trigger") {
      // No fuse, no fixed roster — just reset the per-guess timer for the next caller.
      startGuessTimer();
      return;
    }

    // Pass the bomb
    advanceTurn();
    startGuessTimer();
    maybeDealerMove();
  }

  function maybeDealerMove() {
    if (!isDealerTurn() || state.ended) return;
    // Dealer always guesses exact midpoint of live window; does not know secret.
    const dealerRound = state.roundId;
    if (state.dealerTimerId != null) clearTimeout(state.dealerTimerId);
    state.dealerTimerId = window.setTimeout(() => {
      state.dealerTimerId = null;
      if (state.roundId !== dealerRound) return;
      if (!isDealerTurn() || state.ended || state.view !== "game") return;
      const guess = midpoint(state.low, state.high);
      setFeedback("莊家估數", `Dealer calls ${guess}`);
      submitCall(guess);
    }, 750);
  }

  function handleKeypad(key) {
    if (state.view !== "game" || state.ended) return;
    if (isDealerTurn()) return;

    if (key === "delete") {
      state.input = state.input.slice(0, -1);
      renderInput();
      SFX.tap();
      return;
    }
    if (key === "call") {
      submitCall();
      return;
    }
    if (/^\d$/.test(key)) {
      if (state.input.length >= maxInputDigits()) return;
      state.input += key;
      renderInput();
      SFX.tap();
    }
  }

  function goHall() {
    stopAllSfx();
    clearTimers();
    clearPendingCallbacks();
    clearGuessTimerDisplay();
    state.roundId += 1;
    state.ended = true;
    state.timerEnabled = false;
    els.ornamentStage.classList.remove("is-win", "is-lose", "is-tension");
    hideBombReveal();
    els.keypad.classList.remove("is-ready");
    showView("lobby");
    updateLobbyVisibility();
  }

  function replaySameRules() {
    stopAllSfx();
    if (!state.settings) {
      goHall();
      return;
    }
    startGame({ ...state.settings, players: state.settings.players.slice() });
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore — some browsers block without gesture or support.
    }
  }

  /* ========== Events ========== */
  function bind() {
    document
      .querySelectorAll(
        'input[name="mode"], input[name="opponent"], input[name="range"], input[name="fuse"], input[name="timer"], input[name="timerUnit"]'
      )
      .forEach((el) => {
        el.addEventListener("change", () => {
          if (el.name === "fuse" && el.value === "custom" && el.checked) {
            syncCustomFuseDefault();
          }
          updateLobbyVisibility();
          els.lobbyError.hidden = true;
        });
      });

    els.customMin.addEventListener("input", () => {
      updateFusePreview();
      updateCustomFuseHint();
    });
    els.customMax.addEventListener("input", () => {
      updateFusePreview();
      updateCustomFuseHint();
    });
    els.customFuse.addEventListener("input", () => {
      updateFusePreview();
      updateCustomFuseHint();
      els.lobbyError.hidden = true;
    });
    els.timerValue.addEventListener("input", () => {
      updateTimerHint();
      els.lobbyError.hidden = true;
    });

    els.lobbyForm.addEventListener("submit", (e) => {
      e.preventDefault();
      unlockAudio();
      updateCustomFuseHint();
      updateTimerHint();
      const result = collectSettings();
      if (result.error) {
        els.lobbyError.hidden = false;
        els.lobbyError.textContent = result.error;
        SFX.invalid();
        return;
      }
      els.lobbyError.hidden = true;
      startGame(result.settings);
    });

    els.btnHall.addEventListener("click", () => {
      unlockAudio();
      goHall();
    });
    els.btnEndHall.addEventListener("click", () => {
      unlockAudio();
      goHall();
    });
    els.btnReplay.addEventListener("click", () => {
      unlockAudio();
      replaySameRules();
    });
    els.btnFullscreen.addEventListener("click", () => {
      unlockAudio();
      toggleFullscreen();
    });
    els.btnMute.addEventListener("click", () => {
      // Unlock/resume synchronously in the tap handler (iOS Safari).
      unlockAudio();
      state.muted = !state.muted;
      setMuteUI();
      if (state.muted) {
        stopAllSfx();
      } else {
        SFX.unmuteConfirm();
      }
    });

    // Prevent keypad focus from scrolling the page on click (hall / short viewports).
    els.keypad.addEventListener("mousedown", (e) => {
      const btn = e.target.closest("[data-key]");
      if (!btn) return;
      e.preventDefault();
    });

    els.keypad.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-key]");
      if (!btn) return;
      unlockAudio();
      const y = window.scrollY;
      handleKeypad(btn.getAttribute("data-key"));
      window.scrollTo(0, y);
    });

    window.addEventListener("keydown", (e) => {
      if (state.view !== "game" || state.ended) return;
      const target = e.target;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }

      if (e.key === "Enter") {
        const control = target && target.closest && target.closest("button, a, summary, [role='button']");
        if (control && !control.closest("#keypad")) return;
        e.preventDefault();
        handleKeypad("call");
        return;
      }

      if (e.key >= "0" && e.key <= "9") {
        e.preventDefault();
        handleKeypad(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleKeypad("delete");
      }
    });
  }

  function init() {
    buildFairyLights();
    buildSnow();
    wireBombPngFallbacks();
    hideBombReveal();
    preloadMp3s();
    setMuteUI();
    updateLobbyVisibility();
    showView("lobby");
    bind();
  }

  init();
})();
