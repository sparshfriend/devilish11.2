(() => {
  "use strict";

  // DEVILISH - 20 Trials of Flame & Steel
  // HTML5 Canvas + Web Audio API platformer with visible hazards, persistent level order, & Hand Cam.

  const State = { TITLE: 0, PLAY: 1, DEAD: 2, WON: 3, END: 4, BOSS: 5, SCENE: 6, EDITOR: 7 };

  const TS = 32;
  const COLS = 40;
  const ROWS = 22;
  const W = 1280.0;
  const H = 704.0;
  const LEVEL_COUNT = 20;
  const TIME_LIMIT = 600.0; // 10 minutes
  const LOCK_PASSCODE = "0000";
  const PLAY_PASSCODE = "0000";

  const STORAGE_TIME_KEY = "devilish_session_time";
  const STORAGE_LOCK_KEY = "devilish_session_locked";
  const STORAGE_ORDER_KEY = "devilish_level_order";
  const STORAGE_CLOAK_KEY = "devilish_cloak_idx";
  const STORAGE_MUTE_KEY = "devilish_muted";
  const STORAGE_CLEARS_KEY = "devilish_clears";
  const STORAGE_CHALLENGE_KEY = "devilish_challenge_cfg";

  // Gesture controls (Webcam + MediaPipe HandLandmarker + local fallback)
  const GESTURE_RAMP = 0.06;
  const GESTURE_HOLD_GRACE = 0.10;
  const GESTURE_TIMEOUT = 0.35;
  const GESTURE_ALPHA_FAST = 0.90;
  const GESTURE_ALPHA_STEADY = 0.65;

  // Player tuning (bigger hero + consistent full-height jump on every tap)
  const PW = 25.0;
  const PH = 35.0;
  const PLAYER_SCALE = 1.25;
  const RUN = 240.0;
  const ACC_G = 2800.0;
  const ACC_A = 1900.0;
  const FRIC_G = 3200.0;
  const FRIC_A = 700.0;
  const GRAV = 1700.0;
  const MAX_FALL = 900.0;
  const JUMP_V = -685.0;
  const SPRING_V = -960.0;

  // Crumbling platform timings (clearly telegraphed, never instant)
  const SOLID_TILES = "#fi<>";
  const ICE_ACC = 620.0;
  const ICE_FRIC = 230.0;
  const BELT_SPEED = 95.0;
  let underTile = ".";
  const CRUMBLE_DELAY = 0.75;
  const CRUMBLE_RESPAWN = 1.8;

  const CLOAK_THEMES = [
    { name: "Crimson", cloak: [0.86, 0.22, 0.34], trim: [1.0, 0.82, 0.35], visor: [0.38, 0.95, 1.0], armor: [0.22, 0.28, 0.46] },
    { name: "Abyssal Cyan", cloak: [0.12, 0.68, 0.88], trim: [0.75, 0.96, 1.0], visor: [1.0, 0.82, 0.35], armor: [0.16, 0.22, 0.36] },
    { name: "Royal Gold", cloak: [0.92, 0.68, 0.16], trim: [1.0, 0.96, 0.72], visor: [1.0, 0.35, 0.45], armor: [0.26, 0.18, 0.36] },
    { name: "Shadow Violet", cloak: [0.56, 0.26, 0.88], trim: [0.92, 0.65, 1.0], visor: [0.35, 1.0, 0.65], armor: [0.18, 0.14, 0.30] },
  ];

  const canvas = document.getElementById("game");
  const stage = document.getElementById("stage");
  const ctx = canvas.getContext("2d");

  const mainMenu = document.getElementById("main-menu");
  const playBtn = document.getElementById("play-btn");
  const challengesBtn = document.getElementById("challenges-btn");
  const challengeOverlay = document.getElementById("challenge-overlay");
  const challengeResetBtn = document.getElementById("challenge-reset-btn");
  const challengeCloseBtn = document.getElementById("challenge-close-btn");
  const settingsOpenBtn = document.getElementById("settings-open-btn");
  const controlsOpenBtn = document.getElementById("controls-open-btn");
  const menuCamBtn = document.getElementById("menu-cam-btn");
  const menuOrderSummary = document.getElementById("menu-order-summary");
  const menuCloakSummary = document.getElementById("menu-cloak-summary");
  const menuClearsSummary = document.getElementById("menu-clears-summary");
  const menuTimeSummary = document.getElementById("menu-time-summary");

  const pauseBtn = document.getElementById("pause-btn");
  const pauseOverlay = document.getElementById("pause-overlay");
  const pauseResumeBtn = document.getElementById("pause-resume-btn");
  const pauseRestartBtn = document.getElementById("pause-restart-btn");
  const pauseMenuBtn = document.getElementById("pause-menu-btn");

  const playPassOverlay = document.getElementById("play-pass-overlay");
  const playPassInput = document.getElementById("play-pass-input");
  const playPassCancel = document.getElementById("play-pass-cancel");
  const playPassSubmit = document.getElementById("play-pass-submit");
  const playPassError = document.getElementById("play-pass-error");

  const lockOverlay = document.getElementById("lock-overlay");
  const passcodeInput = document.getElementById("passcode-input");
  const unlockBtn = document.getElementById("unlock-btn");
  const lockError = document.getElementById("lock-error");

  const orderOverlay = document.getElementById("order-overlay");
  const orderGrid = document.getElementById("order-grid");
  const orderPreview = document.getElementById("order-preview");
  const orderInput = document.getElementById("order-input");
  const orderClearBtn = document.getElementById("order-clear-btn");
  const orderResetBtn = document.getElementById("order-reset-btn");
  const orderCloseBtn = document.getElementById("order-close-btn");
  const orderPlayBtn = document.getElementById("order-play-btn");
  const orderError = document.getElementById("order-error");

  const settingsOverlay = document.getElementById("settings-overlay");
  const settingsOrderSub = document.getElementById("settings-order-sub");
  const settingsEditOrder = document.getElementById("settings-edit-order");
  const settingsCloakSub = document.getElementById("settings-cloak-sub");
  const settingsCloakBtn = document.getElementById("settings-cloak-btn");
  const settingsSoundSub = document.getElementById("settings-sound-sub");
  const settingsSoundBtn = document.getElementById("settings-sound-btn");
  const settingsResetStats = document.getElementById("settings-reset-stats");
  const settingsCloseBtn = document.getElementById("settings-close-btn");

  const controlsOverlay = document.getElementById("controls-overlay");
  const controlsCloseBtn = document.getElementById("controls-close-btn");

  const camPreview = document.getElementById("cam-preview");
  const camCtx = camPreview.getContext("2d");
  const camBtn = document.getElementById("cam-btn");
  const camVideo = document.getElementById("cam-video");

  // --------------------------------------------------------------------------
  // Math / Color helpers
  // --------------------------------------------------------------------------
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const randRange = (lo, hi) => lo + Math.random() * (hi - lo);
  const moveToward = (cur, target, maxDelta) => {
    if (Math.abs(target - cur) <= maxDelta) return target;
    return cur + Math.sign(target - cur) * maxDelta;
  };
  const cellKey = (x, y) => `${x},${y}`;
  const rgba = (r, g, b, a = 1) =>
    `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${clamp(a, 0, 1)})`;
  const lerpColor = (c1, c2, t, a = 1) =>
    rgba(lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t), a);

  function fmtTime(t) {
    const mins = Math.floor(t / 60.0);
    const secs = Math.floor(t) % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  }

  function loadSavedOrder() {
    try {
      const raw = localStorage.getItem(STORAGE_ORDER_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length > 0 && arr.every((n) => Number.isInteger(n) && n >= 0 && n < LEVEL_COUNT)) {
          return arr;
        }
      }
    } catch (_) {}
    return Array.from({ length: LEVEL_COUNT }, (_, idx) => idx);
  }

  function saveOrder(arr) {
    try {
      localStorage.setItem(STORAGE_ORDER_KEY, JSON.stringify(arr));
    } catch (_) {}
  }

  let state = State.TITLE;
  let levelOrder = loadSavedOrder();
  let orderPos = 0;
  let levelIdx = 0;
  let level = null;
  let grid = [];
  let startCell = { x: 2, y: 19 };
  let crumbles = new Map();
  let ents = [];
  let springAnim = new Map();
  let standingPlat = null;

  let pos = { x: 0, y: 0 };
  let vel = { x: 0, y: 0 };
  let onGround = false;
  let coyote = 0.0;
  let jumpBuf = 0.0;
  let face = 1;
  let squash = { x: 1, y: 1 };
  let animT = 0.0;

  let deaths = 0;
  let totalTime = 0.0;
  let limitTime = Number(localStorage.getItem(STORAGE_TIME_KEY)) || 0.0;
  let isLocked = localStorage.getItem(STORAGE_LOCK_KEY) === "1" || limitTime >= TIME_LIMIT;
  let cloakIdx = clamp(parseInt(localStorage.getItem(STORAGE_CLOAK_KEY) || "0", 10) || 0, 0, CLOAK_THEMES.length - 1);
  let isMuted = localStorage.getItem(STORAGE_MUTE_KEY) === "1";
  let totalClears = parseInt(localStorage.getItem(STORAGE_CLEARS_KEY) || "0", 10) || 0;

  let savedLimitTime = limitTime;
  function saveSessionTime() {
    savedLimitTime = limitTime;
    localStorage.setItem(STORAGE_TIME_KEY, limitTime.toFixed(2));
  }

  let gDeadzone = 0.055;
  let speedMul = 1;
  let jumpMul = 1;

  let isPaused = false;
  let lockShown = false;
  let playPassOpen = false;
  let orderModalOpen = false;
  let challengeModalOpen = false;
  let orderContext = "play"; // "play" | "settings"
  let settingsModalOpen = false;
  let controlsModalOpen = false;
  let tuningOverlay = null;

  // Challenge mode state (Easy / Medium / Hard with customizable lives & timer)
  const CHALLENGE_DEFS = {
    easy: { key: "easy", label: "EASY", levels: [0, 1, 2, 3, 4, 5], defaultLives: 5, defaultTimer: 180, color: [0.35, 0.95, 0.58] },
    medium: { key: "medium", label: "MEDIUM", levels: [6, 7, 8, 9, 10, 11, 12], defaultLives: 3, defaultTimer: 120, color: [1.0, 0.82, 0.35] },
    hard: { key: "hard", label: "HARD", levels: [13, 14, 15, 16, 17, 18, 19], defaultLives: 1, defaultTimer: 60, color: [1.0, 0.38, 0.45] },
  };
  let challengeCfg = loadChallengeCfg();
  let activeChallenge = null; // { key, label, levels, maxLives, livesLeft, totalTimer, timeLeft, failedReason, color }

  function defaultChallengeCfg() {
    return {
      easy: { lives: CHALLENGE_DEFS.easy.defaultLives, timer: CHALLENGE_DEFS.easy.defaultTimer },
      medium: { lives: CHALLENGE_DEFS.medium.defaultLives, timer: CHALLENGE_DEFS.medium.defaultTimer },
      hard: { lives: CHALLENGE_DEFS.hard.defaultLives, timer: CHALLENGE_DEFS.hard.defaultTimer },
    };
  }

  function loadChallengeCfg() {
    const def = defaultChallengeCfg();
    try {
      const raw = localStorage.getItem(STORAGE_CHALLENGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        for (const k of ["easy", "medium", "hard"]) {
          if (parsed && parsed[k]) {
            const lives = clamp(parseInt(parsed[k].lives, 10) || def[k].lives, 1, 99);
            const timer = clamp(parseInt(parsed[k].timer, 10) || def[k].timer, 10, 3600);
            def[k] = { lives, timer };
          }
        }
      }
    } catch (_) {}
    return def;
  }

  function saveChallengeCfg() {
    try {
      localStorage.setItem(STORAGE_CHALLENGE_KEY, JSON.stringify(challengeCfg));
    } catch (_) {}
  }

  let levelTime = 0.0;
  let shake = 0.0;
  let flash = 0.0;
  let stateT = 0.0;
  let bannerT = 0.0;
  let fadeIn = 0.0;
  let clock = 0.0;
  let taunt = "";
  let camOff = { x: 0, y: 0 };

  let fpsFrames = 0;
  let fpsTimer = 0.0;
  let fpsValue = 60;

  let gEnabled = false;
  let gCamActive = false;
  let gCamStarting = false;
  let gHand = false;
  let gX = 0.5;
  let gCenter = 0.5;
  let gPalm = false;
  let gPrevPalm = false;
  let gAge = 999.0;
  let gJumpCooldown = 0.0;
  let gSmoothedX = null;
  let gLastLms = null;
  let gLastVideoTime = -1;
  let gLastDetectVideoTime = -1;
  let gLastFrameAdvanceAt = 0;
  let gLastDetectAt = 0;
  let gLastDetectTs = 0;
  let gDetectErrors = 0;
  let gForceCpu = true;
  let gFallbackMode = false;
  let gFallbackY = 0.6;
  let gPrevGrayFrame = null;
  let gRecreatingLandmarker = false;
  let gRestartingCam = false;
  let gPumpRafId = 0;
  let handLandmarker = null;
  let visionFileset = null;
  let visionModule = null;
  let camStream = null;
  const camProcCanvas = document.createElement("canvas");
  camProcCanvas.width = 256;
  camProcCanvas.height = 192;
  const camProcCtx = camProcCanvas.getContext("2d", { willReadFrequently: true });

  let parts = [];
  let embers = [];

  const taunts = [
    "Ouch! Watch your step.",
    "Too hot to handle!",
    "Mind the steel!",
    "So close!",
    "Almost had it!",
    "Sharp landing.",
    "Try again!",
    "Timing is everything.",
    "Steady now...",
    "Dust off your cloak!",
  ];

  // --------------------------------------------------------------------------
  // Audio (synthesized via Web Audio API)
  // --------------------------------------------------------------------------
  let audioCtx = null;
  let masterGain = null;
  const sfxBuffers = {};

  function makeSfxBuffer(ac, f0, f1, dur, vol, wave, noise) {
    const rate = 22050;
    const n = Math.floor(rate * dur);
    const buf = ac.createBuffer(1, n, rate);
    const ch = buf.getChannelData(0);
    let phase = 0.0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const f = lerp(f0, f1, t);
      phase += f / rate;
      let s = 0.0;
      if (wave === 0) {
        s = Math.sign(Math.sin(Math.PI * 2 * phase));
      } else if (wave === 1) {
        s = Math.sin(Math.PI * 2 * phase);
      } else {
        s = 2.0 * (phase - Math.floor(phase + 0.5));
      }
      s = s * (1.0 - noise) + (Math.random() * 2 - 1) * noise;
      const env = (1.0 - t) * Math.min(1.0, t * 40.0);
      ch[i] = clamp(s * env * vol, -1.0, 1.0);
    }
    return buf;
  }

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = isMuted ? 0.0 : 0.5;
      masterGain.connect(audioCtx.destination);

      sfxBuffers.jump = makeSfxBuffer(audioCtx, 260, 620, 0.14, 0.28, 0, 0.0);
      sfxBuffers.land = makeSfxBuffer(audioCtx, 120, 60, 0.06, 0.3, 1, 0.5);
      sfxBuffers.die = makeSfxBuffer(audioCtx, 520, 40, 0.45, 0.5, 2, 0.35);
      sfxBuffers.win = makeSfxBuffer(audioCtx, 440, 1320, 0.45, 0.35, 1, 0.0);
      sfxBuffers.boing = makeSfxBuffer(audioCtx, 180, 900, 0.3, 0.35, 1, 0.0);
      sfxBuffers.vanish = makeSfxBuffer(audioCtx, 300, 90, 0.15, 0.25, 1, 0.6);
      sfxBuffers.respawn = makeSfxBuffer(audioCtx, 420, 760, 0.14, 0.2, 1, 0.0);
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playSfx(name) {
    if (isMuted || !audioCtx || !sfxBuffers[name]) return;
    const src = audioCtx.createBufferSource();
    src.buffer = sfxBuffers[name];
    src.connect(masterGain);
    src.start();
  }

  // --------------------------------------------------------------------------
  // Level building helpers
  // --------------------------------------------------------------------------
  function blankGrid() {
    const g = [];
    for (let y = 0; y < ROWS; y++) {
      g.push(new Array(COLS).fill("."));
    }
    return g;
  }

  function rectTile(g, ch, x, y, w = 1, h = 1) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (xx >= 0 && xx < COLS && yy >= 0 && yy < ROWS) {
          g[yy][xx] = ch;
        }
      }
    }
  }

  function hSaw(x0, x1, y, speed = 90, startT = 0.0) {
    const minX = Math.min(x0, x1) * TS + 16;
    const maxX = Math.max(x0, x1) * TS + 16;
    return {
      type: "saw",
      axis: "x",
      min: minX,
      max: maxX,
      x: lerp(minX, maxX, startT),
      y: y * TS + 16,
      speed,
      dir: 1,
      rot: 0.0,
    };
  }

  function vSaw(x, y0, y1, speed = 85, startT = 0.0) {
    const minY = Math.min(y0, y1) * TS + 16;
    const maxY = Math.max(y0, y1) * TS + 16;
    return {
      type: "saw",
      axis: "y",
      min: minY,
      max: maxY,
      x: x * TS + 16,
      y: lerp(minY, maxY, startT),
      speed,
      dir: 1,
      rot: 0.0,
    };
  }

  function mShooter(x, y, dir, kind, period = 2.2, delay = 0.6) {
    return { type: "shooter", dir, kind, x: x * TS + TS / 2, y: y * TS + TS / 2, period, cd: delay };
  }

  function mPlat(x0, y0, x1, y1, tilesW = 3, speed = 85) {
    return {
      type: "plat",
      x0: x0 * TS,
      y0: y0 * TS,
      x1: x1 * TS,
      y1: y1 * TS,
      x: x0 * TS,
      y: y0 * TS,
      dx: 0,
      dy: 0,
      w: tilesW * TS,
      h: 18,
      speed,
      t: 0.0,
      dir: 1,
    };
  }

  // --------------------------------------------------------------------------
  // 20 Progressive Levels (Level 1 = Tutorial -> Level 20 = Hardest)
  // --------------------------------------------------------------------------
  function makeLevel(i) {
    if (i === -1) return buildCustomLevel(customLevels[edIndex]);
    const builders = [
      lvl1, lvl2, lvl3, lvl4, lvl5,
      lvl6, lvl7, lvl8, lvl9, lvl10,
      lvl11, lvl12, lvl13, lvl14, lvl15,
      lvl16, lvl17, lvl18, lvl19, lvl20,
    ];
    return (builders[i] || lvl1)();
  }

  function lvl1() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 40, 2);
    rectTile(g, "^", 12, 19, 1, 1);
    rectTile(g, "#", 18, 19, 4, 1);
    rectTile(g, "^", 27, 19, 1, 1);
    rectTile(g, "E", 36, 19);
    return {
      name: "The Entrance Hall",
      sub: "Room 1: you slip inside the Devil's castle",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: ["Jump over each spike, hop onto the stone step, and enter the golden portal!"],
    };
  }

  function lvl2() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 11, 2);
    rectTile(g, "~", 11, 21, 3, 1);
    rectTile(g, "#", 14, 20, 9, 2);
    rectTile(g, "^", 18, 19, 1, 1);
    rectTile(g, "~", 23, 21, 5, 1);
    rectTile(g, "#", 24, 19, 3, 1);
    rectTile(g, "#", 28, 20, 12, 2);
    rectTile(g, "E", 36, 19);
    return {
      name: "The Flooded Cellar",
      sub: "Room 2: lava has filled the cellar",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: ["Leap across the glowing lava pits and land on the middle stone island!"],
    };
  }

  function lvl3() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 7, 2);
    rectTile(g, "~", 7, 21, 25, 1);
    rectTile(g, "#", 9, 18, 4, 1);
    rectTile(g, "#", 15, 16, 4, 1);
    rectTile(g, "#", 21, 17, 4, 1);
    rectTile(g, "#", 27, 18, 4, 1);
    rectTile(g, "#", 32, 20, 8, 2);
    rectTile(g, "E", 36, 19);
    return {
      name: "The Lava Gallery",
      sub: "Room 3: your brother's scarf lies across the lake",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: [],
    };
  }

  function lvl4() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 14, 2);
    rectTile(g, "~", 14, 21, 14, 1);
    rectTile(g, "=", 11, 19);
    rectTile(g, "#", 16, 14, 7, 1);
    rectTile(g, "^", 20, 13, 1, 1);
    rectTile(g, "#", 25, 16, 4, 1);
    rectTile(g, "#", 28, 18, 12, 4);
    rectTile(g, "E", 36, 17);
    return {
      name: "The Watchtower",
      sub: "Room 4: climb up and look for him",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: ["Touch the cyan spring pad to launch up to the high ledge!"],
    };
  }

  function lvl5() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 8, 2);
    rectTile(g, "~", 8, 21, 23, 1);
    rectTile(g, "#", 10, 19, 3, 1);
    rectTile(g, "f", 15, 18, 3, 1);
    rectTile(g, "#", 20, 17, 4, 1);
    rectTile(g, "f", 26, 18, 3, 1);
    rectTile(g, "#", 31, 19, 9, 3);
    rectTile(g, "E", 36, 18);
    return {
      name: "The Cracked Library",
      sub: "Room 5: the old floors are giving way",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: ["Cracked amber stone shakes for 0.75s before breaking, then reforms!"],
    };
  }

  function lvl6() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 40, 2);
    rectTile(g, "#", 10, 17, 12, 1);
    rectTile(g, "^", 27, 19, 2, 1);
    rectTile(g, "E", 36, 19);
    return {
      name: "The Sawmill",
      sub: "Room 6: the Devil's traps wake up",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [hSaw(11, 20.5, 16, 75, 0.5)],
      tips: [],
    };
  }

  function lvl7() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 40, 2);
    rectTile(g, "#", 9, 13, 10, 1);
    rectTile(g, "v", 11, 14, 6, 1);
    rectTile(g, "#", 22, 18, 4, 1);
    rectTile(g, "^", 29, 19, 2, 1);
    rectTile(g, "E", 36, 19);
    return {
      name: "The Spiked Passage",
      sub: "Room 7: stay low and keep moving",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: ["Run calmly right beneath the ceiling spikes — save your jump for after!"],
    };
  }

  function lvl8() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 7, 2);
    rectTile(g, "~", 7, 21, 25, 1);
    rectTile(g, "#", 19, 18, 4, 4);
    rectTile(g, "#", 32, 19, 8, 3);
    rectTile(g, "E", 36, 18);
    return {
      name: "The Boiler Room",
      sub: "Room 8: ride across the furnace",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        mPlat(8, 19, 14, 19, 4, 75),
        mPlat(24, 18, 28, 18, 4, 80),
      ],
      tips: ["Ride the moving obsidian platforms across the magma!"],
    };
  }

  function lvl9() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 9, 2);
    rectTile(g, "~", 9, 21, 24, 1);
    rectTile(g, "#", 16, 13, 7, 1);
    rectTile(g, "^", 19, 12, 1, 1);
    rectTile(g, "f", 25, 15, 3, 1);
    rectTile(g, "#", 30, 17, 3, 1);
    rectTile(g, "#", 33, 19, 7, 3);
    rectTile(g, "E", 36, 18);
    return {
      name: "The Old Lift Shaft",
      sub: "Room 9: you hear your brother calling",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [mPlat(10, 19, 10, 13, 4, 75)],
      tips: [],
    };
  }

  function lvl10() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 12, 2);
    rectTile(g, "~", 12, 21, 14, 1);
    rectTile(g, "f", 14, 18, 3, 1);
    rectTile(g, "f", 19, 17, 3, 1);
    rectTile(g, "#", 26, 18, 14, 4);
    rectTile(g, "E", 36, 17);
    return {
      name: "The Throne Gate",
      sub: "Room 10: the Devil waits beyond this door",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        hSaw(5, 10.5, 19, 85, 0.2),
        hSaw(27, 33, 17, 90, 0.7),
      ],
      tips: [],
    };
  }

  function lvl11() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 8, 2);
    rectTile(g, "~", 8, 21, 24, 1);
    rectTile(g, "#", 10, 18, 4, 1);
    rectTile(g, "#", 17, 17, 5, 1);
    rectTile(g, "#", 25, 16, 5, 1);
    rectTile(g, "#", 32, 18, 8, 4);
    rectTile(g, "E", 36, 17);
    return {
      name: "The Escape Tunnel",
      sub: "Room 11: chase the Devil as he flees",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        vSaw(15.5, 13, 19, 85, 0.0),
        vSaw(23.5, 12, 18, 90, 0.5),
      ],
      tips: [],
    };
  }

  function lvl12() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 7, 2);
    rectTile(g, "~", 7, 21, 26, 1);
    rectTile(g, "#", 9, 18, 4, 1);
    rectTile(g, "#", 15, 15, 5, 1);
    rectTile(g, "^", 17, 14, 1, 1);
    rectTile(g, "#", 22, 17, 4, 1);
    rectTile(g, "=", 24, 16);
    rectTile(g, "#", 27, 11, 5, 1);
    rectTile(g, "#", 33, 13, 7, 9);
    rectTile(g, "E", 36, 12);
    return {
      name: "The Burning Stairs",
      sub: "Room 12: follow his trail upward",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [],
      tips: [],
    };
  }

  function lvl13() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 6, 2);
    rectTile(g, "~", 6, 21, 28, 1);
    rectTile(g, "f", 8, 19, 3, 1);
    rectTile(g, "f", 13, 17, 3, 1);
    rectTile(g, "#", 18, 16, 5, 1);
    rectTile(g, "f", 25, 15, 3, 1);
    rectTile(g, "f", 30, 17, 3, 1);
    rectTile(g, "#", 34, 19, 6, 3);
    rectTile(g, "E", 37, 18);
    return {
      name: "The Broken Bridge",
      sub: "Room 13: he smashed the bridge behind him",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [hSaw(18.5, 22, 15, 85, 0.5)],
      tips: [],
    };
  }

  function lvl14() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 8, 2);
    rectTile(g, "~", 8, 21, 26, 1);
    rectTile(g, "=", 6, 19);
    rectTile(g, "#", 10, 13, 5, 1);
    rectTile(g, "#", 28, 13, 5, 1);
    rectTile(g, "#", 34, 15, 6, 7);
    rectTile(g, "E", 37, 14);
    return {
      name: "The Bell Tower",
      sub: "Room 14: leap high to catch up",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        mPlat(17, 13, 22, 13, 3, 90),
        vSaw(26.5, 8, 15, 90, 0.3),
      ],
      tips: [],
    };
  }

  function lvl15() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 11, 2);
    rectTile(g, "#", 6, 14, 4, 1);
    rectTile(g, "v", 6, 15, 4, 1);
    rectTile(g, "~", 11, 21, 4, 1);
    rectTile(g, "#", 15, 20, 10, 2);
    rectTile(g, "~", 25, 21, 4, 1);
    rectTile(g, "#", 29, 20, 11, 2);
    rectTile(g, "#", 31, 14, 3, 1);
    rectTile(g, "v", 31, 15, 3, 1);
    rectTile(g, "E", 37, 19);
    return {
      name: "The Iron Hall",
      sub: "Room 15: his deadliest corridor yet",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [hSaw(16, 23.5, 19, 95, 0.4)],
      tips: [],
    };
  }

  function lvl16() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 7, 2);
    rectTile(g, "~", 7, 21, 27, 1);
    rectTile(g, "#", 9, 18, 4, 1);
    rectTile(g, "f", 16, 17, 3, 1);
    rectTile(g, "#", 22, 16, 5, 1);
    rectTile(g, "^", 24, 15, 1, 1);
    rectTile(g, "f", 30, 17, 3, 1);
    rectTile(g, "#", 34, 18, 6, 4);
    rectTile(g, "E", 37, 17);
    return {
      name: "The Clock Room",
      sub: "Room 16: time your every step",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        vSaw(14.5, 11, 19, 95, 0.0),
        vSaw(20.5, 10, 18, 100, 0.6),
        vSaw(28.5, 11, 18, 100, 0.2),
      ],
      tips: [],
    };
  }

  function lvl17() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 11, 2);
    rectTile(g, "~", 11, 21, 28, 1);
    rectTile(g, "#", 12, 18, 4, 1);
    rectTile(g, "=", 14, 17);
    rectTile(g, "#", 6, 12, 5, 1);
    rectTile(g, "^", 8, 11, 1, 1);
    rectTile(g, "#", 22, 11, 5, 1);
    rectTile(g, "=", 25, 10);
    rectTile(g, "#", 28, 7, 11, 1);
    rectTile(g, "E", 36, 6);
    return {
      name: "The Black Spire",
      sub: "Room 17: climb to the top of the castle",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        mPlat(12, 11, 18, 11, 3, 95),
        hSaw(28.6, 34, 6, 105, 0.0),
      ],
      tips: [],
    };
  }

  function lvl18() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 7, 2);
    rectTile(g, "~", 7, 21, 27, 1);
    rectTile(g, "#", 13, 13, 5, 1);
    rectTile(g, "f", 20, 14, 3, 1);
    rectTile(g, "#", 30, 11, 4, 1);
    rectTile(g, "#", 35, 13, 5, 9);
    rectTile(g, "E", 37, 12);
    return {
      name: "The Deep Furnace",
      sub: "Room 18: down into the heart of fire",
      palette: 2,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        mPlat(8, 19, 8, 13, 3, 95),
        hSaw(13.5, 17.5, 12, 95, 0.3),
        mPlat(25, 16, 25, 10, 3, 100),
      ],
      tips: [],
    };
  }

  function lvl19() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 6, 2);
    rectTile(g, "~", 6, 21, 28, 1);
    rectTile(g, "f", 7, 19, 3, 1);
    rectTile(g, "f", 12, 18, 3, 1);
    rectTile(g, "#", 17, 18, 3, 4);
    rectTile(g, "=", 18, 17);
    rectTile(g, "#", 27, 11, 6, 1);
    rectTile(g, "#", 34, 14, 6, 8);
    rectTile(g, "E", 37, 13);
    return {
      name: "The Ash Prison",
      sub: "Room 19: empty cells... he is near",
      palette: 0,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        vSaw(21.5, 8, 16, 105, 0.2),
        mPlat(23, 15, 23, 10, 3, 95),
        hSaw(27.6, 32.4, 10, 110, 0.6),
      ],
      tips: [],
    };
  }

  function lvl20() {
    const g = blankGrid();
    rectTile(g, "#", 0, 20, 6, 2);
    rectTile(g, "~", 6, 21, 28, 1);
    rectTile(g, "f", 7, 18, 2, 1);
    rectTile(g, "#", 11, 16, 4, 1);
    rectTile(g, "=", 13, 15);
    rectTile(g, "#", 24, 12, 5, 1);
    rectTile(g, "f", 30, 13, 2, 1);
    rectTile(g, "#", 34, 11, 6, 11);
    rectTile(g, "E", 37, 10);
    return {
      name: "The Devil's Door",
      sub: "Room 20: one last room before the final fight",
      palette: 1,
      grid: g,
      start: { x: 2, y: 19 },
      entities: [
        mPlat(16, 11, 21, 11, 3, 110),
        vSaw(19.5, 6, 15, 115, 0.4),
        hSaw(24.6, 28.4, 11, 120, 0.0),
        vSaw(32.8, 7, 14, 110, 0.2),
      ],
      tips: ["Final trial! Cross the moving lift, blades, and amber stone to the portal!"],
    };
  }

  // --------------------------------------------------------------------------
  // UI & Overlay Helpers
  // --------------------------------------------------------------------------
  function isAnyModalOpen() {
    return lockShown || isPaused || playPassOpen || orderModalOpen || challengeModalOpen || settingsModalOpen || controlsModalOpen || tuningOverlay !== null;
  }

  function isDefaultOrder() {
    if (levelOrder.length !== LEVEL_COUNT) return false;
    for (let i = 0; i < LEVEL_COUNT; i++) {
      if (levelOrder[i] !== i) return false;
    }
    return true;
  }

  function formatOrderShort(arr) {
    if (arr.length === LEVEL_COUNT && arr.every((v, i) => v === i)) return "1 - 20";
    const s = arr.map((i) => i + 1).join(" → ");
    return s.length > 28 ? `${arr.length} levels (${arr[0] + 1}→...→${arr[arr.length - 1] + 1})` : s;
  }

  function syncMenuChrome() {
    const showMenu = state === State.TITLE && !isAnyModalOpen();
    mainMenu.classList.toggle("active", showMenu);

    const inGame = state === State.PLAY || state === State.DEAD || state === State.WON || state === State.BOSS;
    pauseBtn.classList.toggle("visible", inGame && !isLocked);

    menuOrderSummary.textContent = formatOrderShort(levelOrder);
    menuCloakSummary.textContent = CLOAK_THEMES[cloakIdx].name;
    menuClearsSummary.textContent = String(totalClears);
    menuTimeSummary.textContent = fmtTime(Math.ceil(Math.max(0.0, TIME_LIMIT - limitTime)));

    settingsOrderSub.textContent = formatOrderShort(levelOrder);
    settingsCloakSub.textContent = CLOAK_THEMES[cloakIdx].name;
    settingsSoundSub.textContent = isMuted ? "Muted" : "Enabled";
  }

  // --------------------------------------------------------------------------
  // Level loading & Custom Level Order
  // --------------------------------------------------------------------------
  function loadLevel(i, keepStats = false) {
    levelIdx = i;
    level = makeLevel(i);
    if (!keepStats) {
      bannerT = 2.4;
      levelTime = 0.0;
    }
    grid = level.grid;
    for (let y = 0; y < ROWS; y++) {
      grid[y][0] = "#";
      grid[y][COLS - 1] = "#";
    }
    for (let x = 0; x < COLS; x++) {
      grid[0][x] = "#";
    }
    startCell = level.start;
    blocksDirty = true;
    crumbles.clear();
    ents = [];
    fx = [];
    underTile = ".";
    springAnim.clear();
    standingPlat = null;

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] === "f") {
          crumbles.set(cellKey(x, y), { x, y, state: 0, t: 0.0 });
        }
      }
    }
    for (const e of level.entities) {
      ents.push({ ...e });
    }

    pos = { x: startCell.x * TS + TS / 2.0, y: (startCell.y + 1) * TS };
    vel = { x: 0, y: 0 };
  }

  function beginPlay() {
    state = State.PLAY;
    isPaused = false;
    fadeIn = 1.0;
    jumpBuf = 0.0;
    coyote = 0.0;
    onGround = false;
    standingPlat = null;
    squash = { x: 1, y: 1 };
    face = 1;
    syncMenuChrome();
  }

  function startRunFromOrder() {
    activeChallenge = null;
    deaths = 0;
    totalTime = 0.0;
    orderPos = 0;
    rescued = false;
    boss = null;
    startScene(INTRO, () => {
      loadLevel(levelOrder[0]);
      beginPlay();
      camSceneOn(); // opening is over -> camera on
    });
  }

  function startChallenge(key) {
    if (isLocked) {
      showLock();
      return;
    }
    const def = CHALLENGE_DEFS[key] || CHALLENGE_DEFS.easy;
    const cfg = challengeCfg[def.key];
    activeChallenge = {
      key: def.key,
      label: def.label,
      levels: def.levels,
      maxLives: cfg.lives,
      livesLeft: cfg.lives,
      totalTimer: cfg.timer,
      timeLeft: cfg.timer,
      failedReason: "",
      color: def.color,
    };
    deaths = 0;
    totalTime = 0.0;
    orderPos = 0;
    rescued = false;
    boss = null;
    scene = null;
    closeChallengeModal();
    loadLevel(activeChallenge.levels[0]);
    beginPlay();
  }

  function failChallenge(reason) {
    if (!activeChallenge) return;
    activeChallenge.failedReason = reason;
    state = State.END;
    stateT = 0.0;
    playSfx("die");
    syncMenuChrome();
  }

  function nextLevel() {
    if (levelIdx === -1) openEditor();
    else if (!activeChallenge && levelIdx === 9) startBoss(1);
    else if (!activeChallenge && levelIdx === LEVEL_COUNT - 1) startBoss(2);
    else advanceOrder();
  }

  function advanceOrder() {
    orderPos += 1;
    const seq = activeChallenge ? activeChallenge.levels : levelOrder;
    if (orderPos >= seq.length) {
      state = State.END;
      stateT = 0.0;
      totalClears += 1;
      localStorage.setItem(STORAGE_CLEARS_KEY, String(totalClears));
      playSfx("win");
      syncMenuChrome();
    } else {
      loadLevel(seq[orderPos]);
      beginPlay();
    }
  }

  // --------------------------------------------------------------------------
  // Challenge Modal (Easy / Medium / Hard with customizable lives & timer)
  // --------------------------------------------------------------------------
  function syncChallengeInputs() {
    for (const k of ["easy", "medium", "hard"]) {
      const cfg = challengeCfg[k];
      const livesIn = document.getElementById(`ch-${k}-lives`);
      const timerIn = document.getElementById(`ch-${k}-timer`);
      const livesFmt = document.getElementById(`ch-${k}-lives-fmt`);
      const timerFmt = document.getElementById(`ch-${k}-timer-fmt`);
      if (livesIn) livesIn.value = String(cfg.lives);
      if (timerIn) timerIn.value = String(cfg.timer);
      if (livesFmt) livesFmt.textContent = `${cfg.lives} ♥`;
      if (timerFmt) timerFmt.textContent = fmtTime(cfg.timer);
    }
  }

  function openChallengeModal() {
    if (isLocked) {
      showLock();
      return;
    }
    challengeModalOpen = true;
    keys.clear();
    syncChallengeInputs();
    challengeOverlay.classList.add("active");
    syncMenuChrome();
  }

  function closeChallengeModal() {
    challengeModalOpen = false;
    challengeOverlay.classList.remove("active");
    syncMenuChrome();
    canvas.focus();
  }

  challengesBtn.addEventListener("click", () => {
    ensureAudio();
    openChallengeModal();
    challengesBtn.blur();
  });
  challengeCloseBtn.addEventListener("click", closeChallengeModal);
  challengeResetBtn.addEventListener("click", () => {
    challengeCfg = defaultChallengeCfg();
    saveChallengeCfg();
    syncChallengeInputs();
  });

  for (const k of ["easy", "medium", "hard"]) {
    const livesIn = document.getElementById(`ch-${k}-lives`);
    const timerIn = document.getElementById(`ch-${k}-timer`);
    const startBtn = document.getElementById(`ch-${k}-start`);
    if (livesIn) {
      livesIn.addEventListener("input", () => {
        const v = parseInt(livesIn.value, 10);
        if (!Number.isNaN(v)) {
          challengeCfg[k].lives = clamp(v, 1, 99);
          saveChallengeCfg();
          const fmt = document.getElementById(`ch-${k}-lives-fmt`);
          if (fmt) fmt.textContent = `${challengeCfg[k].lives} ♥`;
        }
      });
      livesIn.addEventListener("blur", syncChallengeInputs);
      livesIn.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") closeChallengeModal();
      });
    }
    if (timerIn) {
      timerIn.addEventListener("input", () => {
        const v = parseInt(timerIn.value, 10);
        if (!Number.isNaN(v)) {
          challengeCfg[k].timer = clamp(v, 10, 3600);
          saveChallengeCfg();
          const fmt = document.getElementById(`ch-${k}-timer-fmt`);
          if (fmt) fmt.textContent = fmtTime(challengeCfg[k].timer);
        }
      });
      timerIn.addEventListener("blur", syncChallengeInputs);
      timerIn.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") closeChallengeModal();
      });
    }
    if (startBtn) {
      startBtn.addEventListener("click", () => {
        ensureAudio();
        startChallenge(k);
      });
    }
  }

  challengeOverlay.querySelectorAll(".ch-step-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.dataset.diff;
      const field = btn.dataset.field;
      const delta = parseInt(btn.dataset.delta, 10) || 0;
      if (!challengeCfg[k]) return;
      if (field === "lives") {
        challengeCfg[k].lives = clamp(challengeCfg[k].lives + delta, 1, 99);
      } else if (field === "timer") {
        challengeCfg[k].timer = clamp(challengeCfg[k].timer + delta, 10, 3600);
      }
      saveChallengeCfg();
      syncChallengeInputs();
    });
  });

  // --------------------------------------------------------------------------
  // Play Flow: Play -> Passcode (0000) -> Level Order (saved) -> Start
  // --------------------------------------------------------------------------
  function openPlayPassGate() {
    if (isLocked) {
      showLock();
      return;
    }
    playPassOpen = true;
    keys.clear();
    playPassError.textContent = "";
    playPassInput.value = "";
    playPassOverlay.classList.add("active");
    syncMenuChrome();
    setTimeout(() => playPassInput.focus(), 0);
  }

  function closePlayPassGate() {
    playPassOpen = false;
    playPassOverlay.classList.remove("active");
    syncMenuChrome();
  }

  function submitPlayPasscode() {
    if (playPassInput.value.trim() === PLAY_PASSCODE) {
      closePlayPassGate();
      openOrderModal("play");
    } else {
      playPassError.textContent = "Incorrect passcode.";
      playPassInput.value = "";
      playPassInput.focus();
    }
  }

  playBtn.addEventListener("click", () => {
    ensureAudio();
    openPlayPassGate();
    playBtn.blur();
  });
  playPassCancel.addEventListener("click", closePlayPassGate);
  playPassSubmit.addEventListener("click", submitPlayPasscode);
  playPassInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") submitPlayPasscode();
    else if (e.key === "Escape") closePlayPassGate();
  });

  // --------------------------------------------------------------------------
  // Level Reorder Modal
  // --------------------------------------------------------------------------
  function formatOrderText(arr) {
    return arr.map((idx) => idx + 1).join(", ");
  }

  function parseOrderText(raw) {
    const partsList = raw
      .split(/[\s,;>→-]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (partsList.length === 0) {
      return { ok: false, error: "Pick at least one level (1 to 20)." };
    }
    const parsed = [];
    for (const token of partsList) {
      if (!/^\d+$/.test(token)) {
        return { ok: false, error: `"${token}" is not a valid level number (1-20).` };
      }
      const num = parseInt(token, 10);
      if (num < 1 || num > LEVEL_COUNT) {
        return { ok: false, error: `Level ${num} is out of range (1-${LEVEL_COUNT}).` };
      }
      parsed.push(num - 1);
    }
    return { ok: true, order: parsed };
  }

  function refreshOrderPreview() {
    const res = parseOrderText(orderInput.value);
    if (!res.ok) {
      orderPreview.textContent = "Queue: (none)";
      orderError.textContent = orderInput.value.trim() === "" ? "" : res.error;
      return;
    }
    orderError.textContent = "";
    orderPreview.textContent = `Queue (${res.order.length}): ${res.order.map((i) => i + 1).join(" → ")}`;
  }

  function openOrderModal(context = "play") {
    if (isLocked && context === "play") return;
    orderContext = context;
    orderModalOpen = true;
    keys.clear();
    orderInput.value = formatOrderText(levelOrder);
    orderPlayBtn.textContent = context === "settings" ? "Save Order" : "Start Playing";
    refreshOrderPreview();
    orderOverlay.classList.add("active");
    syncMenuChrome();
    setTimeout(() => orderInput.focus(), 0);
  }

  function closeOrderModal() {
    orderModalOpen = false;
    orderOverlay.classList.remove("active");
    syncMenuChrome();
    canvas.focus();
  }

  function buildOrderGrid() {
    orderGrid.innerHTML = "";
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const info = makeLevel(i);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lvl-pick-btn";
      btn.innerHTML = `<span class="num">${i + 1}.</span>${info.name}<span class="nm">${info.sub}</span>`;
      btn.addEventListener("click", () => {
        const cur = orderInput.value.trim();
        orderInput.value = cur ? `${cur}, ${i + 1}` : `${i + 1}`;
        refreshOrderPreview();
      });
      orderGrid.appendChild(btn);
    }
  }

  buildOrderGrid();
  orderInput.addEventListener("input", refreshOrderPreview);
  orderInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      orderPlayBtn.click();
    } else if (e.key === "Escape") {
      closeOrderModal();
    }
  });
  orderClearBtn.addEventListener("click", () => {
    orderInput.value = "";
    refreshOrderPreview();
    orderInput.focus();
  });
  orderResetBtn.addEventListener("click", () => {
    orderInput.value = Array.from({ length: LEVEL_COUNT }, (_, idx) => idx + 1).join(", ");
    refreshOrderPreview();
  });
  orderCloseBtn.addEventListener("click", closeOrderModal);
  orderPlayBtn.addEventListener("click", () => {
    const res = parseOrderText(orderInput.value);
    if (!res.ok) {
      orderError.textContent = res.error;
      return;
    }
    levelOrder = res.order;
    saveOrder(levelOrder);
    const shouldStart = orderContext === "play";
    closeOrderModal();
    if (shouldStart) {
      startRunFromOrder();
    }
  });

  // --------------------------------------------------------------------------
  // Settings & Controls Modals
  // --------------------------------------------------------------------------
  function openSettings() {
    settingsModalOpen = true;
    syncMenuChrome();
    settingsOverlay.classList.add("active");
  }

  function closeSettings() {
    settingsModalOpen = false;
    settingsOverlay.classList.remove("active");
    syncMenuChrome();
  }

  settingsOpenBtn.addEventListener("click", () => {
    ensureAudio();
    openSettings();
    settingsOpenBtn.blur();
  });
  settingsCloseBtn.addEventListener("click", closeSettings);
  settingsEditOrder.addEventListener("click", () => {
    closeSettings();
    openOrderModal("settings");
  });
  settingsCloakBtn.addEventListener("click", () => {
    cloakIdx = (cloakIdx + 1) % CLOAK_THEMES.length;
    localStorage.setItem(STORAGE_CLOAK_KEY, String(cloakIdx));
    syncMenuChrome();
  });
  settingsSoundBtn.addEventListener("click", () => {
    isMuted = !isMuted;
    localStorage.setItem(STORAGE_MUTE_KEY, isMuted ? "1" : "0");
    if (masterGain) masterGain.gain.value = isMuted ? 0.0 : 0.5;
    syncMenuChrome();
  });
  settingsResetStats.addEventListener("click", () => {
    totalClears = 0;
    localStorage.setItem(STORAGE_CLEARS_KEY, "0");
    syncMenuChrome();
  });

  function openControls() {
    controlsModalOpen = true;
    syncMenuChrome();
    controlsOverlay.classList.add("active");
  }

  function closeControls() {
    controlsModalOpen = false;
    controlsOverlay.classList.remove("active");
    syncMenuChrome();
  }

  controlsOpenBtn.addEventListener("click", () => {
    ensureAudio();
    openControls();
    controlsOpenBtn.blur();
  });
  controlsCloseBtn.addEventListener("click", closeControls);

  menuCamBtn.addEventListener("click", () => {
    ensureAudio();
    toggleHandCam();
    menuCamBtn.blur();
  });

  // --------------------------------------------------------------------------
  // Camera Control & Player Control
  // --------------------------------------------------------------------------
  function bindSlider(id, key, fallback, apply) {
    const input = document.getElementById(`${id}-slider`);
    const output = document.getElementById(`${id}-value`);
    const set = (v) => {
      input.value = v; // the slider clamps to its own min / max
      output.textContent = `${input.value}%`;
      apply(Number(input.value));
      localStorage.setItem(key, input.value);
    };
    input.addEventListener("input", () => set(input.value));
    set(Number(localStorage.getItem(key)) || fallback);
    return () => set(fallback);
  }

  const resetZone = bindSlider("zone", "devilish_zone", 11, (v) => {
    gDeadzone = v / 200; // the slider is the full centre width, this is half of it
    document.getElementById("zone-center").style.width = `${v}%`;
  });
  const resetSpeed = bindSlider("speed", "devilish_speed", 100, (v) => {
    speedMul = v / 100;
  });
  const resetJump = bindSlider("jump", "devilish_jump", 100, (v) => {
    jumpMul = Math.sqrt(v / 100); // height grows with velocity squared
  });

  const camctlOverlay = document.getElementById("camctl-overlay");
  const playerOverlay = document.getElementById("player-overlay");

  function openTuning(overlay) {
    ensureAudio();
    tuningOverlay = overlay;
    overlay.classList.add("active");
    // keep the live camera preview visible while adjusting the centre
    document.getElementById("cam-panel").classList.toggle("on-top", overlay === camctlOverlay);
    syncMenuChrome();
  }

  function closeTuning() {
    if (!tuningOverlay) return;
    tuningOverlay.classList.remove("active");
    tuningOverlay = null;
    document.getElementById("cam-panel").classList.remove("on-top");
    syncMenuChrome();
  }

  document.getElementById("camctl-open-btn").addEventListener("click", (e) => {
    e.currentTarget.blur();
    openTuning(camctlOverlay);
  });
  document.getElementById("player-open-btn").addEventListener("click", (e) => {
    e.currentTarget.blur();
    openTuning(playerOverlay);
  });
  document.getElementById("camctl-close-btn").addEventListener("click", closeTuning);
  document.getElementById("player-close-btn").addEventListener("click", closeTuning);
  document.getElementById("camctl-reset-btn").addEventListener("click", resetZone);
  document.getElementById("player-reset-btn").addEventListener("click", () => {
    resetSpeed();
    resetJump();
  });

  // --------------------------------------------------------------------------
  // Emergency Pause (Pauses gameplay AND 10-minute session timer)
  // --------------------------------------------------------------------------
  function togglePause() {
    if (isLocked || (state !== State.PLAY && state !== State.DEAD && state !== State.WON && state !== State.BOSS)) return;
    isPaused = !isPaused;
    saveSessionTime();
    keys.clear();
    pauseOverlay.classList.toggle("active", isPaused);
    syncMenuChrome();
  }

  pauseBtn.addEventListener("click", () => {
    togglePause();
    pauseBtn.blur();
  });
  pauseResumeBtn.addEventListener("click", togglePause);
  pauseRestartBtn.addEventListener("click", () => {
    isPaused = false;
    pauseOverlay.classList.remove("active");
    if (state === State.BOSS) {
      startBoss(boss.num);
    } else {
      loadLevel(levelIdx, true);
      beginPlay();
    }
  });
  pauseMenuBtn.addEventListener("click", () => {
    isPaused = false;
    pauseOverlay.classList.remove("active");
    state = State.TITLE;
    syncMenuChrome();
  });

  // --------------------------------------------------------------------------
  // 10-Minute Lock & Passcode Unlock (1000)
  // --------------------------------------------------------------------------
  function lockGame() {
    isLocked = true;
    isPaused = false;
    limitTime = TIME_LIMIT;
    keys.clear();
    pauseOverlay.classList.remove("active");
    if (playPassOpen) closePlayPassGate();
    if (orderModalOpen) closeOrderModal();
    if (challengeModalOpen) closeChallengeModal();
    if (settingsModalOpen) closeSettings();
    if (controlsModalOpen) closeControls();
    closeTuning();
    localStorage.setItem(STORAGE_TIME_KEY, String(limitTime));
    localStorage.setItem(STORAGE_LOCK_KEY, "1");
    showLock();
  }

  // The lock screen can be left for the main menu; playing stays locked
  function showLock() {
    lockShown = true;
    keys.clear();
    lockError.textContent = "";
    passcodeInput.value = "";
    lockOverlay.classList.add("active");
    syncMenuChrome();
    setTimeout(() => passcodeInput.focus(), 0);
  }

  document.getElementById("lock-menu-btn").addEventListener("click", () => {
    lockShown = false;
    lockOverlay.classList.remove("active");
    if (state !== State.EDITOR) {
      state = State.TITLE;
      boss = null;
      scene = null;
    }
    syncMenuChrome();
  });

  function tryUnlock() {
    if (passcodeInput.value.trim() === LOCK_PASSCODE) {
      isLocked = false;
      lockShown = false;
      limitTime = 0.0;
      localStorage.setItem(STORAGE_TIME_KEY, "0");
      localStorage.setItem(STORAGE_LOCK_KEY, "0");
      lockError.textContent = "";
      passcodeInput.value = "";
      lockOverlay.classList.remove("active");
      syncMenuChrome();
      canvas.focus();
    } else {
      lockError.textContent = "Incorrect passcode.";
      passcodeInput.value = "";
      passcodeInput.focus();
    }
  }

  unlockBtn.addEventListener("click", tryUnlock);
  passcodeInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      tryUnlock();
    }
  });

  // --------------------------------------------------------------------------
  // Hand Cam (Browser MediaPipe Hands + Resilient Local Motion Fallback)
  // --------------------------------------------------------------------------
  const FINGER_JOINTS = [[8, 6, 5], [12, 10, 9], [16, 14, 13], [20, 18, 17]];
  const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
  ];

  function lmDist(a, b, aspect = 1.0) {
    return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
  }

  function isOpenPalm(lms) {
    const aspect = camProcCanvas.height > 0 ? camProcCanvas.width / camProcCanvas.height : 1.0;
    const wrist = lms[0];
    if (lmDist(wrist, lms[9], aspect) < 0.04) return false;
    let extended = 0;
    for (const [tipIdx, pipIdx, mcpIdx] of FINGER_JOINTS) {
      const dTip = lmDist(wrist, lms[tipIdx], aspect);
      const dPip = lmDist(wrist, lms[pipIdx], aspect);
      const dMcp = lmDist(wrist, lms[mcpIdx], aspect);
      if (dTip > dPip * 1.01 && dTip > dMcp * 1.08) {
        extended += 1;
      }
    }
    return extended >= 3;
  }

  function drawCamPreview(lms) {
    const pw = camPreview.width;
    const ph = camPreview.height;
    camCtx.save();
    camCtx.translate(pw, 0);
    camCtx.scale(-1, 1);
    camCtx.drawImage(camVideo, 0, 0, pw, ph);
    camCtx.restore();

    const dzL = clamp((gCenter - gDeadzone) * pw, 0, pw);
    const dzR = clamp((gCenter + gDeadzone) * pw, 0, pw);
    camCtx.strokeStyle = "rgba(180, 180, 220, 0.45)";
    camCtx.lineWidth = 1;
    camCtx.strokeRect(dzL, 0, dzR - dzL, ph);
    camCtx.beginPath();
    camCtx.moveTo(clamp(gCenter * pw, 0, pw), 0);
    camCtx.lineTo(clamp(gCenter * pw, 0, pw), ph);
    camCtx.stroke();

    if (lms) {
      const pts = lms.map((lm) => [(1.0 - lm.x) * pw, lm.y * ph]);
      camCtx.strokeStyle = "rgba(180, 120, 255, 0.85)";
      camCtx.lineWidth = 1.5;
      for (const [a, b] of HAND_CONNECTIONS) {
        camCtx.beginPath();
        camCtx.moveTo(pts[a][0], pts[a][1]);
        camCtx.lineTo(pts[b][0], pts[b][1]);
        camCtx.stroke();
      }
      camCtx.fillStyle = "#00ffb4";
      camCtx.beginPath();
      camCtx.arc(pts[9][0], pts[9][1], 3.5, 0, Math.PI * 2);
      camCtx.fill();
    } else if (gFallbackMode && gHand) {
      camCtx.fillStyle = gPalm ? "#50ff78" : "#00ffb4";
      camCtx.beginPath();
      camCtx.arc(gX * pw, gFallbackY * ph, 6, 0, Math.PI * 2);
      camCtx.fill();
    }

    let label = "NO HAND";
    let col = "#ff5a5a";
    if (gHand) {
      if (gPalm) {
        label = "PALM - JUMP";
        col = "#50ff78";
      } else if (gX < gCenter - gDeadzone) {
        label = "LEFT";
        col = "#ffc850";
      } else if (gX > gCenter + gDeadzone) {
        label = "RIGHT";
        col = "#ffc850";
      } else {
        label = "CENTER";
        col = "#dce0ff";
      }
    }
    camCtx.font = "bold 11px system-ui, sans-serif";
    camCtx.fillStyle = "rgba(0,0,0,0.65)";
    camCtx.fillText(label, 7, 16);
    camCtx.fillStyle = col;
    camCtx.fillText(label, 6, 15);

    camCtx.font = "10px system-ui, sans-serif";
    camCtx.fillStyle = "rgba(255,255,255,0.75)";
    camCtx.fillText("Click or C: recenter", 6, ph - 6);
  }

  function processLandmarks(lms) {
    if (lms) {
      gLastLms = lms;
      gAge = 0.0;
      const rawX = 1.0 - (lms[9].x + lms[0].x) * 0.5;
      if (gSmoothedX === null) {
        gSmoothedX = rawX;
      } else {
        const alpha = Math.abs(rawX - gSmoothedX) > 0.03 ? GESTURE_ALPHA_FAST : GESTURE_ALPHA_STEADY;
        gSmoothedX = alpha * rawX + (1.0 - alpha) * gSmoothedX;
      }
      gX = clamp(gSmoothedX, 0.0, 1.0);
      gHand = true;
      const palmNow = isOpenPalm(lms);
      if (palmNow && !gPrevPalm && gJumpCooldown <= 0.0 && !isAnyModalOpen() && (state === State.PLAY || state === State.DEAD || state === State.BOSS)) {
        pressJump(0.20);
        gJumpCooldown = 0.10;
      }
      gPalm = palmNow;
      gPrevPalm = palmNow;
    } else {
      gLastLms = null;
      if (gAge > GESTURE_HOLD_GRACE) {
        gHand = false;
        gPalm = false;
        gPrevPalm = false;
      }
    }
  }

  function fallbackDetectHand() {
    const w = camProcCanvas.width;
    const h = camProcCanvas.height;
    const img = camProcCtx.getImageData(0, 0, w, h).data;
    const step = 4;
    const cols = Math.floor(w / step);
    const rows = Math.floor(h / step);
    const gray = new Float32Array(cols * rows);

    let sumX = 0;
    let sumY = 0;
    let count = 0;
    let idx = 0;

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const p = (gy * step * w + gx * step) * 4;
        const lum = img[p] * 0.299 + img[p + 1] * 0.587 + img[p + 2] * 0.114;
        gray[idx] = lum;
        if (gPrevGrayFrame && gPrevGrayFrame.length === gray.length && Math.abs(lum - gPrevGrayFrame[idx]) > 16) {
          sumX += 1.0 - gx / cols;
          sumY += gy / rows;
          count += 1;
        }
        idx += 1;
      }
    }
    gPrevGrayFrame = gray;

    if (count >= 10) {
      const mx = sumX / count;
      const my = sumY / count;
      if (gSmoothedX === null) {
        gSmoothedX = mx;
      } else {
        const alpha = Math.abs(mx - gSmoothedX) > 0.03 ? GESTURE_ALPHA_FAST : GESTURE_ALPHA_STEADY;
        gSmoothedX = alpha * mx + (1.0 - alpha) * gSmoothedX;
      }
      gX = clamp(gSmoothedX, 0.0, 1.0);
      gFallbackY = lerp(gFallbackY, my, 0.55);
      gHand = true;
      gAge = 0.0;
      gPalm = gFallbackY < 0.38;
    } else if (gAge > GESTURE_HOLD_GRACE) {
      gPalm = false;
    }
  }

  async function initLandmarker(forceCpu = true) {
    if (!visionModule) {
      visionModule = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs");
    }
    if (!visionFileset) {
      visionFileset = await visionModule.FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
      );
    }
    if (handLandmarker) {
      try {
        handLandmarker.close();
      } catch (_) {}
      handLandmarker = null;
    }
    const modelUrl =
      "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
    const baseOpts = {
      runningMode: "VIDEO",
      numHands: 1,
      minHandDetectionConfidence: 0.42,
      minHandPresenceConfidence: 0.42,
      minTrackingConfidence: 0.42,
    };

    if (!forceCpu && !gForceCpu) {
      try {
        handLandmarker = await visionModule.HandLandmarker.createFromOptions(visionFileset, {
          ...baseOpts,
          baseOptions: { modelAssetPath: modelUrl, delegate: "GPU" },
        });
        return;
      } catch (_) {
        gForceCpu = true;
      }
    }

    handLandmarker = await visionModule.HandLandmarker.createFromOptions(visionFileset, {
      ...baseOpts,
      baseOptions: { modelAssetPath: modelUrl, delegate: "CPU" },
    });
  }

  // Hand AI runs in a background thread so detection never stalls the game
  const VISION_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
  const MODEL_URL =
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
  const HAND_WORKER_SRC = `
    let landmarker = null;
    onmessage = async (e) => {
      const m = e.data;
      if (m.type === "init") {
        try {
          const vision = await import(m.base + "/vision_bundle.mjs");
          const fileset = await vision.FilesetResolver.forVisionTasks(m.base + "/wasm");
          const opts = {
            runningMode: "VIDEO",
            numHands: 1,
            minHandDetectionConfidence: 0.40,
            minHandPresenceConfidence: 0.40,
            minTrackingConfidence: 0.40,
          };
          try {
            landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
              ...opts,
              baseOptions: { modelAssetPath: m.model, delegate: "GPU" },
            });
          } catch (_) {
            landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
              ...opts,
              baseOptions: { modelAssetPath: m.model, delegate: "CPU" },
            });
          }
          postMessage({ type: "ready" });
        } catch (err) {
          postMessage({ type: "fail", error: String(err) });
        }
        return;
      }
      let hand = null;
      let ok = true;
      try {
        hand = landmarker.detectForVideo(m.frame, m.ts).landmarks[0] || null;
      } catch (_) {
        ok = false;
      }
      m.frame.close();
      postMessage({ type: "result", hand, ok });
    };
  `;
  let handWorker = null;
  let workerBusy = false;
  let workerErrors = 0;

  function dropHandWorker() {
    if (handWorker) handWorker.terminate();
    handWorker = null;
    workerBusy = false;
  }

  function useMotionMode() {
    dropHandWorker();
    gFallbackMode = true;
    gLastLms = null;
    camBtn.textContent = "Hand Cam: Motion (G)";
  }

  function startHandWorker() {
    if (handWorker) return Promise.resolve(true);
    return new Promise((resolve) => {
      let worker;
      try {
        const url = URL.createObjectURL(new Blob([HAND_WORKER_SRC], { type: "text/javascript" }));
        worker = new Worker(url);
      } catch (_) {
        resolve(false);
        return;
      }
      const fail = () => {
        clearTimeout(timer);
        worker.terminate();
        resolve(false);
      };
      const timer = setTimeout(fail, 30000);
      worker.onerror = fail;
      worker.onmessage = (e) => {
        if (e.data.type !== "ready") {
          fail();
          return;
        }
        clearTimeout(timer);
        handWorker = worker;
        workerBusy = false;
        workerErrors = 0;
        worker.onerror = useMotionMode;
        worker.onmessage = (ev) => {
          workerBusy = false;
          workerErrors = ev.data.ok ? 0 : workerErrors + 1;
          if (workerErrors >= 3) useMotionMode();
          else if (ev.data.ok && gEnabled) processLandmarks(ev.data.hand);
        };
        resolve(true);
      };
      worker.postMessage({ type: "init", base: VISION_URL, model: MODEL_URL });
    });
  }

  function sendFrameToWorker(ts) {
    const worker = handWorker;
    workerBusy = true;
    createImageBitmap(camProcCanvas)
      .then((frame) => {
        if (worker === handWorker) worker.postMessage({ type: "frame", frame, ts }, [frame]);
        else frame.close();
      })
      .catch(() => {
        workerBusy = false;
      });
  }

  async function openCameraStream() {
    if (camStream) {
      for (const t of camStream.getTracks()) t.stop();
      camStream = null;
    }
    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 60, min: 30 }, facingMode: "user" },
        audio: false,
      });
    } catch (_) {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
    }
    const track = camStream.getVideoTracks()[0];
    if (track) {
      track.onended = () => {
        if (!gCamActive || gRestartingCam) return;
        restartCameraStream();
      };
    }
    camVideo.srcObject = camStream;
    await camVideo.play();
    gLastVideoTime = -1;
    gLastDetectVideoTime = -1;
    gLastFrameAdvanceAt = performance.now();
  }

  async function restartCameraStream() {
    if (gRestartingCam || !gCamActive) return;
    gRestartingCam = true;
    try {
      await openCameraStream();
    } catch (_) {
      gCamActive = false;
      gEnabled = false;
      gHand = false;
      gPalm = false;
      gPrevPalm = false;
      camPreview.classList.remove("active");
      camBtn.textContent = "Cam Lost - Click (G)";
    } finally {
      gRestartingCam = false;
    }
  }

  async function recreateLandmarker() {
    if (gRecreatingLandmarker) return;
    gRecreatingLandmarker = true;
    gForceCpu = true;
    try {
      await initLandmarker(true);
      gDetectErrors = 0;
    } catch (_) {
      gFallbackMode = true;
      camBtn.textContent = "Hand Cam: Motion (G)";
    } finally {
      gRecreatingLandmarker = false;
    }
  }

  let gUseRvfc = false;
  function scheduleCamPump() {
    if (gPumpRafId) {
      if (gUseRvfc && camVideo.cancelVideoFrameCallback) camVideo.cancelVideoFrameCallback(gPumpRafId);
      else cancelAnimationFrame(gPumpRafId);
      gPumpRafId = 0;
    }
    if (camVideo.requestVideoFrameCallback) {
      gUseRvfc = true;
      gPumpRafId = camVideo.requestVideoFrameCallback(pumpCamFrame);
    } else {
      gUseRvfc = false;
      gPumpRafId = requestAnimationFrame(pumpCamFrame);
    }
  }

  function pumpCamFrame() {
    gPumpRafId = 0;
    if (!gCamActive) return;
    scheduleCamPump();

    if (!gEnabled) return;

    const now = performance.now();
    if (camVideo.paused && camStream && camStream.active) {
      camVideo.play().catch(() => {});
    }

    if (camVideo.readyState >= 2 && camVideo.videoWidth > 0 && camVideo.videoHeight > 0) {
      if (camVideo.currentTime !== gLastVideoTime) {
        gLastVideoTime = camVideo.currentTime;
        gLastFrameAdvanceAt = now;
        drawCamPreview(gLastLms);
      } else if (!document.hidden && now - gLastFrameAdvanceAt > 6000 && !gRestartingCam) {
        gLastFrameAdvanceAt = now;
        restartCameraStream();
        return;
      }

      const isNewFrame = camVideo.currentTime !== gLastDetectVideoTime;
      // Process every incoming camera frame immediately when the worker is ready (zero artificial throttle)
      const interval = handWorker || gFallbackMode ? 0 : 33;
      if (isNewFrame && !workerBusy && now - gLastDetectAt >= interval) {
        gLastDetectAt = now;
        gLastDetectVideoTime = camVideo.currentTime;

        const targetW = 192;
        const targetH = Math.max(108, Math.round((targetW * camVideo.videoHeight) / camVideo.videoWidth));
        if (camProcCanvas.width !== targetW || camProcCanvas.height !== targetH) {
          camProcCanvas.width = targetW;
          camProcCanvas.height = targetH;
          gPrevGrayFrame = null;
        }
        camProcCtx.drawImage(camVideo, 0, 0, targetW, targetH);

        if (gFallbackMode) {
          fallbackDetectHand();
        } else if (handWorker) {
          gLastDetectTs = Math.max(gLastDetectTs + 1, Math.round(now));
          sendFrameToWorker(gLastDetectTs);
        } else if (handLandmarker && !gRecreatingLandmarker) {
          const detectTs = Math.max(gLastDetectTs + 1, Math.round(now));
          gLastDetectTs = detectTs;
          try {
            const res = handLandmarker.detectForVideo(camProcCanvas, detectTs);
            gDetectErrors = 0;
            const lms = res && res.landmarks && res.landmarks[0];
            processLandmarks(lms || null);
          } catch (_) {
            gDetectErrors += 1;
            if (gDetectErrors >= 3) {
              recreateLandmarker();
            }
          }
        }
      }
    }
  }

  async function startHandCam() {
    if (gCamActive || gCamStarting) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      camBtn.textContent = "No Camera API";
      return;
    }
    gCamStarting = true;
    gFallbackMode = false;
    camBtn.textContent = "Starting Cam...";
    try {
      await openCameraStream();
      camBtn.textContent = "Loading Hand AI...";
      try {
        if (!(await startHandWorker())) await initLandmarker(gForceCpu);
        camBtn.textContent = "Hand Cam: ON (G)";
      } catch (_) {
        gFallbackMode = true;
        camBtn.textContent = "Hand Cam: Motion (G)";
      }

      gCamActive = true;
      gEnabled = true;
      gDetectErrors = 0;
      gLastDetectAt = 0;
      gLastVideoTime = camVideo.currentTime;
      gLastDetectVideoTime = -1;
      gLastFrameAdvanceAt = performance.now();
      camPreview.classList.add("active");
      scheduleCamPump();
    } catch (err) {
      const msg = err && err.name === "NotAllowedError" ? "Cam Permission Denied" : "No Camera Found";
      camBtn.textContent = `${msg} (G)`;
      gEnabled = false;
      gCamActive = false;
    } finally {
      gCamStarting = false;
    }
  }

  function toggleHandCam() {
    if (!gCamActive) {
      startHandCam();
      return;
    }
    gEnabled = !gEnabled;
    if (gEnabled) {
      gLastFrameAdvanceAt = performance.now();
      gLastVideoTime = camVideo.currentTime;
      gLastDetectVideoTime = -1;
      camPreview.classList.add("active");
      camBtn.textContent = gFallbackMode ? "Hand Cam: Motion (G)" : "Hand Cam: ON (G)";
      scheduleCamPump();
    } else {
      camPreview.classList.remove("active");
      camBtn.textContent = "Hand Cam: OFF (G)";
      gHand = false;
      gPalm = false;
      gPrevPalm = false;
    }
  }

  camBtn.addEventListener("click", () => {
    ensureAudio();
    toggleHandCam();
    camBtn.blur();
  });

  camPreview.addEventListener("click", () => {
    if (gHand) gCenter = gX;
  });

  // Hand-cam switches itself off for the opening and ending animations and
  // switches itself back on when the opening animation has finished.
  function camSceneOff() {
    if (gEnabled) toggleHandCam();
  }
  function camSceneOn() {
    if (!gCamActive) startHandCam();
    else if (!gEnabled) toggleHandCam();
  }

  function pollGesture(dt) {
    gJumpCooldown = Math.max(0.0, gJumpCooldown - dt);
    if (!gEnabled || !gCamActive || isAnyModalOpen()) {
      gHand = false;
      gPalm = false;
      gPrevPalm = false;
      return;
    }
    gAge += dt;
    if (gAge > GESTURE_TIMEOUT) {
      gHand = false;
      gPalm = false;
      gPrevPalm = false;
      return;
    }
    if (!gHand) return;
    if (gPalm && !gPrevPalm && gJumpCooldown <= 0.0 && (state === State.PLAY || state === State.DEAD || state === State.BOSS)) {
      pressJump(0.20);
      gJumpCooldown = 0.10;
    }
    gPrevPalm = gPalm;
  }

  // --------------------------------------------------------------------------
  // Story: opening, two devil boss fights, ending
  // --------------------------------------------------------------------------
  const FLOOR_Y = 20 * TS;
  const BOSS_X = 1090;
  const BROTHER_THEME = CLOAK_THEMES.length > 1 ? 1 : 0;
  let boss = null;
  let scene = null;
  let rescued = false;

  document.querySelector(".menu-logo p").textContent = "Rescue your brother from the Devil";

  function brotherTheme() {
    return CLOAK_THEMES[cloakIdx === BROTHER_THEME ? 2 : BROTHER_THEME];
  }

  function hero(x, y, size, face, walking, theme) {
    drawHero({ x, y }, { x: size, y: size }, face, clock * 11.0, walking, false, 0, theme);
  }

  // ---- Effects shared by the Devil, fire turrets and rock droppers -----------
  let fx = [];
  function addFx(p) {
    if (fx.length < 500) fx.push(p);
  }
  function updateFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i];
      p.l -= dt;
      if (p.l <= 0) {
        fx.splice(i, 1);
        continue;
      }
      p.vy += (p.g || 0) * dt;
      p.vx *= Math.max(0, 1 - (p.drag || 0) * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
  function drawFx() {
    if (!fx.length) return;
    ctx.save();
    for (const p of fx) {
      if (p.kind !== "smoke") continue;
      const k = clamp(p.l / p.m, 0, 1);
      ctx.globalAlpha = 0.3 * k;
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1 + (1 - k) * 1.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "lighter";
    for (const p of fx) {
      if (p.kind === "smoke") continue;
      const k = clamp(p.l / p.m, 0, 1);
      ctx.globalAlpha = k;
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.4 + 0.6 * k), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  function fxBurst(x, y, n, cols, spd, life, size, grav) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = randRange(0.3, 1.0) * spd;
      const l = life * randRange(0.6, 1.0);
      addFx({ kind: "glow", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: grav, drag: 1.5, l, m: l,
        r: size * randRange(0.6, 1.2), col: cols[(Math.random() * cols.length) | 0] });
    }
  }
  function emitShotFx(s, vx, vy, dt) {
    const back = vx > 0 ? -1 : 1;
    const k = s.r / 14;
    s.fxT = (s.fxT || 0) - dt;
    let guard = 0;
    while (s.fxT <= 0 && guard++ < 4) {
      s.fxT += s.fire ? 0.02 : 0.035;
      if (s.fire) {
        addFx({ kind: "glow", x: s.x + back * s.r * randRange(0.8, 2.2), y: s.y + randRange(-0.6, 0.6) * s.r,
          vx: back * randRange(20, 80), vy: randRange(-70, -10), g: -80, drag: 2, l: 0.55, m: 0.55,
          r: randRange(2, 5) * k, col: Math.random() < 0.5 ? "#ff7a1a" : "#ffd24a" });
        if (Math.random() < 0.3) {
          addFx({ kind: "smoke", x: s.x + back * s.r * 1.5, y: s.y, vx: back * 20, vy: -30, g: -20, drag: 1,
            l: 0.7, m: 0.7, r: randRange(4, 7) * k, col: "rgb(70,45,52)" });
        }
      } else {
        addFx({ kind: "smoke", x: s.x + back * s.r * 0.6, y: s.y + randRange(-0.5, 0.5) * s.r,
          vx: back * randRange(10, 40), vy: randRange(-25, 10), g: 0, drag: 1.2, l: 0.6, m: 0.6,
          r: randRange(3, 6) * k, col: "rgb(125,112,140)" });
        if (Math.random() < 0.25) {
          addFx({ kind: "glow", x: s.x, y: s.y + s.r * 0.5, vx: back * randRange(10, 60), vy: randRange(10, 60),
            g: 700, drag: 0.5, l: 0.45, m: 0.45, r: randRange(1.5, 3), col: "#ff8a2a" });
        }
      }
    }
  }
  function shotImpact(s) {
    if (s.fire) fxBurst(s.x, s.y, 18, ["#ff7a1a", "#ffd24a", "#ff3b20"], 260, 0.6, 3.5, 300);
    else fxBurst(s.x, s.y, 14, ["#b8aec8", "#8b8296", "#ff8a2a"], 240, 0.7, 3, 800);
    for (let i = 0; i < 4; i++) {
      addFx({ kind: "smoke", x: s.x + randRange(-6, 6), y: s.y + randRange(-6, 6), vx: randRange(-40, 40), vy: randRange(-60, -10),
        g: -10, drag: 1, l: 0.8, m: 0.8, r: randRange(5, 9), col: s.fire ? "rgb(80,50,50)" : "rgb(130,118,145)" });
    }
  }

  function drawFireball(r, tailAng, seed) {
    ctx.save();
    ctx.rotate(tailAng);
    const t = clock * 26 + seed;
    ctx.globalCompositeOperation = "lighter";
    let g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 3.2);
    g.addColorStop(0, "rgba(255,170,60,0.55)");
    g.addColorStop(1, "rgba(255,60,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    const layers = [["#c8200f", 3.6, 1.05], ["#ff6a1a", 2.8, 0.88], ["#ffc23a", 1.9, 0.62]];
    layers.forEach(([col, len, wid], k) => {
      const L = r * len + Math.sin(t + k * 1.7) * r * 0.35;
      const w = r * wid;
      const tip = Math.sin(t * 0.8 + k * 2.3) * r * 0.5;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, -w);
      ctx.bezierCurveTo(L * 0.35, -w * 1.15, L * 0.7, -w * 0.45 + tip * 0.3, L, tip);
      ctx.bezierCurveTo(L * 0.7, w * 0.45 + tip * 0.3, L * 0.35, w * 1.15, 0, w);
      ctx.closePath();
      ctx.fill();
    });
    g = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r * 1.05);
    g.addColorStop(0, "#fffbe0");
    g.addColorStop(0.45, "#ffd34a");
    g.addColorStop(1, "#ff6a1a");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRock(r, spin, seed) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const hg = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.2);
    hg.addColorStop(0, "rgba(255,120,40,0.28)");
    hg.addColorStop(1, "rgba(255,80,20,0)");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.rotate(-spin);
    const n = 9;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = r * (0.86 + 0.2 * Math.sin(seed * 7.3 + i * 2.1));
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    const bg = ctx.createLinearGradient(-r, -r, r, r);
    bg.addColorStop(0, "#b9afc8");
    bg.addColorStop(1, "#453d58");
    ctx.fillStyle = bg;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.2)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = "#2a2340";
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    ctx.stroke();
    // glowing lava cracks
    const pulse = 0.55 + 0.45 * Math.sin(clock * 8 + seed);
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = `rgba(255,120,30,${pulse})`;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * 0.2, pts[0][1] * 0.2);
    ctx.lineTo(pts[1][0] * 0.7, pts[1][1] * 0.7);
    ctx.moveTo(pts[0][0] * 0.2, pts[0][1] * 0.2);
    ctx.lineTo(pts[4][0] * 0.75, pts[4][1] * 0.75);
    ctx.moveTo(pts[0][0] * 0.2, pts[0][1] * 0.2);
    ctx.lineTo(pts[7][0] * 0.6, pts[7][1] * 0.6);
    ctx.stroke();
    ctx.restore();
  }

  function drawShot(s, vx, vy) {
    ctx.save();
    ctx.translate(s.x, s.y);
    if (s.fire) drawFireball(s.r, Math.atan2(-vy, -vx || -1), s.seed || 0);
    else drawRock(s.r, s.spin || 0, s.seed || 0);
    ctx.restore();
  }

  // ---- The Devil -----------------------------------------------------------
  // Faces left by default. opts: dead, flip, fast (frantic wings), charge (0-1, winding up a throw),
  // recoil (0-1, just threw), laugh (0-1), nextFire (what is in his hand)
  function drawDevil(x, y, size, opts = {}) {
    const t = clock;
    const dead = !!opts.dead;
    const charge = dead ? 0 : clamp(opts.charge || 0, 0, 1);
    const recoil = dead ? 0 : clamp(opts.recoil || 0, 0, 1);
    const laugh = dead ? 0 : clamp(opts.laugh || 0, 0, 1);
    const breathe = Math.sin(t * 2.4) * 0.02;
    const flap = dead ? 0.38 : Math.sin(t * (opts.fast ? 13 : 5.5)) * 0.24 - charge * 0.12;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    const TAU = Math.PI * 2;

    ctx.save();
    ctx.translate(x, y);
    if (dead) {
      ctx.translate(0, -26 * size);
      ctx.rotate(Math.PI / 2);
    }
    ctx.scale(size * (opts.flip ? -1 : 1), size);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // hellfire aura + rising flames
    if (!dead) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const aura = ctx.createRadialGradient(0, -68, 10, 0, -68, 120);
      aura.addColorStop(0, `rgba(255,70,40,${0.26 + 0.12 * pulse + charge * 0.2})`);
      aura.addColorStop(1, "rgba(255,40,20,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -68, 120, 0, TAU);
      ctx.fill();
      for (let i = 0; i < 7; i++) {
        const ph = (t * 0.8 + i * 0.143) % 1;
        const fxp = Math.sin(t * 1.7 + i * 2.1) * 14 + (i - 3) * 17;
        const fy = -30 - ph * 100;
        const rr = (9 * (1 - ph) + 1.5) * 2;
        const g = ctx.createRadialGradient(fxp, fy, 0, fxp, fy, rr);
        g.addColorStop(0, `rgba(255,200,80,${0.7 * (1 - ph)})`);
        g.addColorStop(1, "rgba(255,60,20,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fxp, fy, rr, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // bat wings
    const wing = (side) => {
      ctx.save();
      ctx.translate(side * 16, -68);
      ctx.rotate(side * flap);
      const A = [70, -58], B = [102, -20], C = [88, 26], D = [52, 42];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(side * A[0], A[1]);
      ctx.quadraticCurveTo(side * 68, -30, side * B[0], B[1]);
      ctx.quadraticCurveTo(side * 72, 6, side * C[0], C[1]);
      ctx.quadraticCurveTo(side * 56, 24, side * D[0], D[1]);
      ctx.quadraticCurveTo(side * 26, 20, side * 6, 28);
      ctx.closePath();
      const mg = ctx.createLinearGradient(0, 0, side * 100, 0);
      mg.addColorStop(0, "#7a1228");
      mg.addColorStop(1, "#2e0713");
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.strokeStyle = "#1d0409";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = "#a02a44";
      ctx.lineWidth = 3;
      for (const p of [A, B, C, D]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(side * p[0], p[1]);
        ctx.stroke();
      }
      ctx.fillStyle = "#f2e3c2";
      ctx.beginPath();
      ctx.arc(side * A[0], A[1], 3, 0, TAU);
      ctx.fill();
      ctx.restore();
    };
    wing(-1);
    wing(1);

    // swishing tail with a spade tip
    {
      const sw = Math.sin(t * 3) * 10;
      const sw2 = Math.sin(t * 3 - 1) * 14;
      const ex = 96, ey = dead ? -6 : -66 + sw2;
      const c2y = dead ? -20 : -52 + sw;
      ctx.strokeStyle = "#8f1226";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(10, -22);
      ctx.bezierCurveTo(46, -6 + sw * 0.5, 64, c2y, ex, ey);
      ctx.stroke();
      const ang = Math.atan2(ey - c2y, ex - 64);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = "#c71a30";
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-2, -9);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-2, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // legs and hooves
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#9c1226";
      ctx.beginPath();
      ctx.roundRect(side * 13 - 7, -28, 14, 26, 5);
      ctx.fill();
      ctx.fillStyle = "#2a0710";
      ctx.beginPath();
      ctx.moveTo(side * 13 - 8, -3);
      ctx.lineTo(side * 13 + 8, -3);
      ctx.lineTo(side * 13 + 6, 2);
      ctx.lineTo(side * 13 - 9, 2);
      ctx.closePath();
      ctx.fill();
    }

    // torso (breathing)
    ctx.save();
    ctx.translate(0, -48);
    ctx.scale(1 + breathe, 1 - breathe);
    ctx.translate(0, 48);
    const bg = ctx.createLinearGradient(-26, -80, 26, -16);
    bg.addColorStop(0, "#e0293f");
    bg.addColorStop(1, "#8a0f22");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(-26, -78, 52, 62, 18);
    ctx.fill();
    ctx.fillStyle = "rgba(255,150,90,0.35)";
    ctx.beginPath();
    ctx.ellipse(0, -46, 14, 20, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(120,10,25,0.5)";
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(-11, -56 + k * 10);
      ctx.lineTo(11, -56 + k * 10);
      ctx.stroke();
    }
    ctx.fillStyle = "#2a0710";
    ctx.fillRect(-26, -28, 52, 8);
    ctx.fillStyle = "#ffcf4a";
    ctx.beginPath();
    ctx.arc(0, -24, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#f2e3c2";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 14, -76);
      ctx.lineTo(side * 32, -94);
      ctx.lineTo(side * 27, -70);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const arm = (sx, sy, a1, a2) => {
      const u = 22, f = 20;
      const ex = sx - Math.sin(a1) * u, ey = sy + Math.cos(a1) * u;
      const hx = ex - Math.sin(a2) * f, hy = ey + Math.cos(a2) * f;
      ctx.strokeStyle = "#8a0f22";
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = "#c71a30";
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.fillStyle = "#f2e3c2";
      for (const o of [-4, 0, 4]) {
        ctx.beginPath();
        ctx.arc(hx + o * 0.8, hy + 5, 2.4, 0, TAU);
        ctx.fill();
      }
      return [hx, hy];
    };
    // arm on the far side
    arm(24, -66, -0.25 + Math.sin(t * 2.4 + 1) * 0.05, -0.45);

    // head
    ctx.save();
    ctx.translate(0, laugh > 0 ? -Math.abs(Math.sin(t * 20)) * 3 * laugh : 0);
    for (const side of [-1, 1]) {
      const hg = ctx.createLinearGradient(side * 10, -118, side * 36, -160);
      hg.addColorStop(0, "#7a5a3a");
      hg.addColorStop(0.6, "#f2e3c2");
      hg.addColorStop(1, "#fff8e4");
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(side * 8, -118);
      ctx.bezierCurveTo(side * 34, -122, side * 44, -138, side * 34, -162);
      ctx.bezierCurveTo(side * 30, -140, side * 20, -130, side * 20, -112);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(90,60,40,0.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(side * 22, -122);
      ctx.lineTo(side * 31, -125);
      ctx.moveTo(side * 29, -134);
      ctx.lineTo(side * 37, -136);
      ctx.stroke();
      // ears
      ctx.fillStyle = "#a31328";
      ctx.beginPath();
      ctx.moveTo(side * 24, -100);
      ctx.lineTo(side * 46, -112);
      ctx.lineTo(side * 27, -86);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#5a0b18";
      ctx.beginPath();
      ctx.moveTo(side * 27, -98);
      ctx.lineTo(side * 39, -106);
      ctx.lineTo(side * 28, -91);
      ctx.closePath();
      ctx.fill();
    }
    const hgrad = ctx.createRadialGradient(-7, -108, 3, 0, -98, 30);
    hgrad.addColorStop(0, "#ee3a50");
    hgrad.addColorStop(1, "#a31328");
    ctx.fillStyle = hgrad;
    ctx.beginPath();
    ctx.arc(0, -98, 27, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(80,0,10,0.22)";
    ctx.beginPath();
    ctx.ellipse(0, -84, 21, 9, 0, 0, Math.PI);
    ctx.fill();

    // brows
    const slope = 6 + charge * 4 + (laugh ? -3 : 0);
    ctx.strokeStyle = "#2a0710";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-21, -113);
    ctx.lineTo(-4, -113 + slope);
    ctx.moveTo(21, -113);
    ctx.lineTo(4, -113 + slope);
    ctx.stroke();

    if (dead) {
      ctx.strokeStyle = "#1b0308";
      ctx.lineWidth = 3;
      for (const ex of [-10, 10]) {
        ctx.beginPath();
        ctx.moveTo(ex - 5, -105);
        ctx.lineTo(ex + 5, -95);
        ctx.moveTo(ex + 5, -105);
        ctx.lineTo(ex - 5, -95);
        ctx.stroke();
      }
    } else {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const ex of [-10, 10]) {
        const eg = ctx.createRadialGradient(ex, -101, 0, ex, -101, 13);
        eg.addColorStop(0, `rgba(255,190,60,${0.5 + 0.3 * pulse + charge * 0.3})`);
        eg.addColorStop(1, "rgba(255,60,20,0)");
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.arc(ex, -101, 13, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      if (laugh > 0.3) {
        ctx.strokeStyle = "#ffd23f";
        ctx.lineWidth = 3.5;
        for (const ex of [-10, 10]) {
          ctx.beginPath();
          ctx.arc(ex, -98, 5, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
        }
      } else {
        for (const ex of [-10, 10]) {
          ctx.fillStyle = "#ffd23f";
          ctx.beginPath();
          ctx.ellipse(ex, -101, 6, 4.6, ex * 0.03, 0, TAU);
          ctx.fill();
          ctx.fillStyle = "#1b0308";
          ctx.beginPath();
          ctx.ellipse(ex - 2.5, -101, 1.7, 4.2, 0, 0, TAU);
          ctx.fill();
        }
      }
    }

    // grin with fangs + goatee
    const open = dead ? 0.5 : laugh + charge * 0.4;
    ctx.fillStyle = "#1b0308";
    ctx.beginPath();
    ctx.moveTo(-14, -89);
    ctx.quadraticCurveTo(0, -78 + open * 10, 14, -89);
    ctx.quadraticCurveTo(0, -92, -14, -89);
    ctx.fill();
    ctx.fillStyle = "#fff3dc";
    for (const fxp of [-8, 8]) {
      ctx.beginPath();
      ctx.moveTo(fxp - 2.8, -89.5);
      ctx.lineTo(fxp + 2.8, -89.5);
      ctx.lineTo(fxp, -84);
      ctx.closePath();
      ctx.fill();
    }
    if (dead) {
      ctx.fillStyle = "#ff7a9a";
      ctx.beginPath();
      ctx.roundRect(-4, -84, 8, 9, 4);
      ctx.fill();
    }
    ctx.fillStyle = "#3a0a14";
    ctx.beginPath();
    ctx.moveTo(-6, -73);
    ctx.lineTo(6, -73);
    ctx.lineTo(0, -64);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // throwing arm (front)
    let a1, a2;
    if (charge > 0) {
      const c = charge * charge * (3 - 2 * charge);
      a1 = lerp(0.2, 2.4, c);
      a2 = a1 + 0.5;
    } else {
      a1 = lerp(0.2 + Math.sin(t * 2.4) * 0.05, 1.5, recoil);
      a2 = a1 + lerp(0.35, -0.1, recoil);
    }
    if (dead) {
      a1 = 0.6;
      a2 = 0.9;
    }
    const hand = arm(-24, -66, a1, a2);
    if (charge > 0) {
      const orbR = 4 + charge * 9;
      ctx.save();
      ctx.translate(hand[0], hand[1] - orbR * 0.8);
      if (opts.nextFire === false) drawRock(orbR, t * 3, 2);
      else drawFireball(orbR, -Math.PI / 2, 3);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFloor() {
    ctx.drawImage(blockLayer, 0, 0);
  }

  // ---- Boss fights ----------------------------------------------------------
  function startBoss(num) {
    const final = num === 2;
    level = {
      name: final ? "The Devil's Last Stand" : "The Devil's Throne",
      sub: "",
      palette: final ? 1 : 0,
      tips: [],
      entities: [],
    };
    grid = blankGrid();
    rectTile(grid, "#", 0, 20, COLS, 2);
    rectTile(grid, "#", 0, 0, 1, ROWS);
    rectTile(grid, "#", COLS - 1, 0, 1, ROWS);
    rectTile(grid, "#", 0, 0, COLS, 1);
    crumbles.clear();
    springAnim.clear();
    ents = [];
    parts = [];
    standingPlat = null;
    blocksDirty = true;
    pos = { x: 220, y: FLOOR_Y };
    vel = { x: 0, y: 0 };

    boss = {
      num,
      total: final ? 18 : 12,
      dodged: 0,
      hearts: 3,
      shots: [],
      wait: 2.2,
      hurt: 0,
      lastArrival: 0,
      time: 0,
      endT: -1,
      nextFire: Math.random() < 0.5,
      recoil: 0,
      laugh: 0,
      landed: false,
    };
    fx = [];
    state = State.BOSS;
    stateT = 0.0;
    fadeIn = 1.0;
    jumpBuf = 0.0;
    face = 1;
    squash = { x: 1, y: 1 };
    syncMenuChrome();
  }

  const SHOT_X = BOSS_X - 100;
  const SHOT_Y = FLOOR_Y - 100;

  function throwShot() {
    const final = boss.num === 2;
    const fire = boss.nextFire;
    const speed = fire ? (final ? 500 : 400) : (final ? 390 : 310);
    // never let two attacks arrive too close together to jump both
    const gap = final ? 1.0 : 1.2;
    const arrival = boss.time + (SHOT_X - pos.x) / speed;
    if (arrival < boss.lastArrival + gap) {
      boss.wait = boss.lastArrival + gap - arrival;
      return;
    }
    boss.lastArrival = arrival;
    const r = fire ? 14 : 18;
    boss.shots.push({ fire, r, speed, x: SHOT_X, y: SHOT_Y, spin: 0, vy: 0, seed: Math.random() * 10 });
    boss.nextFire = Math.random() < 0.5;
    boss.recoil = 1;
    boss.wait = (final ? 0.9 : 1.25) + Math.random() * 0.5;
    fxBurst(SHOT_X, SHOT_Y, 12, fire ? ["#ff7a1a", "#ffd24a"] : ["#b8aec8", "#ff8a2a"], 220, 0.4, 3, 0);
    playSfx("vanish");
  }

  function updateBoss(dt) {
    boss.recoil = Math.max(0, boss.recoil - dt * 3);
    boss.laugh = Math.max(0, boss.laugh - dt);

    if (boss.endT >= 0) {
      boss.endT += dt;
      const et = boss.endT;
      if (boss.num === 2 && et > 0.8) {
        if (Math.random() < dt * 30) {
          addFx({ kind: "smoke", x: BOSS_X - 150 + randRange(-30, 30), y: FLOOR_Y - 20, vx: randRange(-10, 10), vy: randRange(-60, -30),
            g: -10, drag: 0.5, l: 1.2, m: 1.2, r: randRange(6, 12), col: "rgb(70,60,80)" });
        }
      } else if (boss.num === 1) {
        const px = BOSS_X + et * et * 40, py = FLOOR_Y - 80 - et * et * 70;
        if (Math.random() < dt * 40) {
          addFx({ kind: "glow", x: px + randRange(-20, 20), y: py + randRange(-10, 30), vx: randRange(-30, 30), vy: randRange(20, 80),
            g: 100, drag: 1, l: 0.7, m: 0.7, r: randRange(2, 5), col: Math.random() < 0.5 ? "#ff7a1a" : "#ffd24a" });
        }
      }
      if (et >= 3.6) {
        const num = boss.num;
        boss = null;
        if (num === 1) advanceOrder();
        else startScene(OUTRO, () => {
          rescued = true;
          advanceOrder();
        });
      }
      return;
    }

    boss.time += dt;
    boss.hurt = Math.max(0, boss.hurt - dt);
    totalTime += dt;
    updatePlayer(dt);
    pos.x = clamp(pos.x, 60, 640);

    if (!boss.landed && boss.time >= 1.1) {
      boss.landed = true;
      shake = 14;
      playSfx("land");
      for (let i = 0; i < 16; i++) {
        addFx({ kind: "smoke", x: BOSS_X + randRange(-50, 50), y: FLOOR_Y - 4, vx: randRange(-120, 120), vy: randRange(-60, -10),
          g: 0, drag: 2, l: 0.9, m: 0.9, r: randRange(6, 12), col: "rgb(130,100,110)" });
      }
    }

    boss.wait -= dt;
    if (boss.landed && boss.wait <= 0 && boss.dodged + boss.shots.length < boss.total) throwShot();

    const body = { x: pos.x - PW / 2 + 3, y: pos.y - PH + 4, w: PW - 6, h: PH - 6 };
    for (let i = boss.shots.length - 1; i >= 0; i--) {
      const s = boss.shots[i];
      s.x -= s.speed * dt;
      s.y = Math.min(FLOOR_Y - s.r, s.y + 520 * dt);
      const falling = s.y < FLOOR_Y - s.r;
      s.vy = falling ? 520 : 0;
      if (!falling && !s.grounded) {
        s.grounded = true;
        fxBurst(s.x, FLOOR_Y, 10, s.fire ? ["#ff7a1a", "#ffd24a"] : ["#b8aec8", "#ff8a2a"], 200, 0.5, 3, 500);
      }
      s.spin += dt * 9;
      emitShotFx(s, -s.speed, s.vy, dt);
      if (boss.hurt <= 0 && circleHitsRect(s.x, s.y, s.r - 3, body)) {
        shotImpact(s);
        boss.shots.splice(i, 1);
        boss.hearts -= 1;
        boss.hurt = 1.2;
        boss.laugh = 0.9;
        shake = 12;
        flash = 0.3;
        playSfx("die");
        if (boss.hearts <= 0) {
          deaths += 1;
          startBoss(boss.num);
          return;
        }
      } else if (s.x < -40) {
        boss.shots.splice(i, 1);
        boss.dodged += 1;
      }
    }

    if (boss.dodged >= boss.total) {
      boss.endT = 0;
      shake = 16;
      playSfx("win");
      burst({ x: BOSS_X, y: FLOOR_Y - 80 }, 60, [[1, 0.4, 0.2], [1, 0.85, 0.3]], 360, 500, 1.1, 5.5);
      fxBurst(BOSS_X, FLOOR_Y - 80, 40, ["#ff7a1a", "#ffd24a", "#ff3b20"], 420, 1.0, 5, 300);
    }
  }

  function drawBoss() {
    drawFloor();
    const final = boss.num === 2;
    const t = boss.endT;
    let dx = BOSS_X;
    let dy = FLOOR_Y - 4 + Math.sin(clock * 2.5) * 5;
    if (boss.time < 1.1 && t < 0) {
      const k = 1 - boss.time / 1.1;
      dy -= k * k * 520;
    }

    // ground shadow
    const grounded = t < 0 || (final && t <= 0.8);
    if (grounded) {
      const alt = Math.max(0, FLOOR_Y - dy);
      ctx.fillStyle = `rgba(0,0,0,${clamp(0.38 - alt * 0.0008, 0, 0.38)})`;
      ctx.beginPath();
      ctx.ellipse(dx, FLOOR_Y + 2, 60 - clamp(alt, 0, 300) * 0.1, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (t < 0) {
      const more = boss.dodged + boss.shots.length < boss.total;
      const chargeTime = 0.55;
      drawDevil(dx, dy, 1.5, {
        charge: more && boss.landed && boss.wait < chargeTime ? 1 - boss.wait / chargeTime : 0,
        recoil: boss.recoil,
        laugh: boss.laugh / 0.9,
        nextFire: boss.nextFire,
      });
    } else if (final) {
      drawDevil(t > 0.8 ? BOSS_X - 150 : BOSS_X, FLOOR_Y, 1.5, { dead: t > 0.8 });
    } else {
      drawDevil(BOSS_X + t * t * 40, FLOOR_Y - t * t * 70, 1.5, { fast: true, laugh: 1 });
    }

    drawFx();
    for (const s of boss.shots) drawShot(s, -s.speed, s.vy || 0);

    if (boss.hurt <= 0 || Math.floor(clock * 12) % 2 === 0) {
      drawHero(pos, { x: squash.x * PLAYER_SCALE, y: squash.y * PLAYER_SCALE }, face, animT * 18.0,
        onGround && Math.abs(vel.x) > 30.0, !onGround, vel.y);
    }
    resetTf();
    for (const pt of parts) {
      ctx.fillStyle = rgba(pt.c[0], pt.c[1], pt.c[2], clamp(pt.l / pt.m, 0, 1));
      ctx.fillRect(pt.x - pt.s / 2, pt.y - pt.s / 2, pt.s, pt.s);
    }

    drawText(level.name.toUpperCase(), 0, 54, 30, [1, 0.55, 0.55], "center", W);
    drawText("JUMP over the fire and rocks!", 0, 84, 19, [1, 0.92, 0.62], "center", W);
    const bx = W / 2 - 200, by = 100;
    const pct = clamp(1 - boss.dodged / boss.total, 0, 1);
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.beginPath();
    ctx.roundRect(bx - 3, by - 3, 406, 18, 9);
    ctx.fill();
    if (pct > 0) {
      const bgr = ctx.createLinearGradient(bx, 0, bx + 400, 0);
      bgr.addColorStop(0, "#ff3b48");
      bgr.addColorStop(1, "#ff9a3c");
      ctx.fillStyle = bgr;
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(8, 400 * pct), 12, 6);
      ctx.fill();
    }
    drawText(`LIVES: ${"♥".repeat(boss.hearts)}`, 0, 54, 22, [1, 0.5, 0.6], "right", W - 240);
    drawText(fmtTime(Math.ceil(Math.max(0, TIME_LIMIT - limitTime))), 0, 82, 16, [0.92, 0.92, 1], "right", W - 240);
    if (t >= 0) {
      drawText(final ? "The Devil is defeated!" : "The Devil escapes!", 0, 280, 52, [1, 0.88, 0.5], "center", W);
      drawText(final ? "Your brother must be close..." : "\"Catch me if you can! Your brother stays with me!\"",
        0, 325, 24, [0.95, 0.85, 1], "center", W);
    }
    drawTopLeftInfo(22);
  }

  // ---- Cutscenes ------------------------------------------------------------
  const SLIDE_TIME = 4.0;
  const ease = (t) => clamp(t, 0, 1);

  const INTRO = [
    {
      text: "You and your little brother lived a quiet life...",
      draw: () => {
        hero(560, FLOOR_Y, 3, 1, false);
        hero(720, FLOOR_Y, 2.2, -1, false, brotherTheme());
      },
    },
    {
      text: "Until one night, the Devil came.",
      draw: (t) => {
        hero(560, FLOOR_Y, 3, 1, false);
        hero(720, FLOOR_Y, 2.2, 1, false, brotherTheme());
        drawDevil(1400 - 480 * ease(t / 2.5), FLOOR_Y - 60, 1.7);
      },
    },
    {
      text: "He grabbed your brother and flew to his castle!",
      draw: (t) => {
        const x = 800 + t * 170;
        const y = FLOOR_Y - 60 - t * 90;
        drawDevil(x, y, 1.7, { flip: true, fast: true });
        hero(x - 60, y + 20, 1.6, -1, false, brotherTheme());
        hero(560, FLOOR_Y, 3, 1, false);
      },
    },
    {
      text: "Escape all 20 rooms of the castle. Bring him home.",
      draw: (t) => {
        hero(300 + t * 190, FLOOR_Y, 3, 1, true);
      },
    },
  ];

  function drawCage(x, open) {
    ctx.strokeStyle = "#c9c2d8";
    ctx.lineWidth = 5;
    ctx.strokeRect(x - 70, FLOOR_Y - 140 - open * 220, 140, 140);
    for (let i = -45; i <= 45; i += 22.5) {
      ctx.beginPath();
      ctx.moveTo(x + i, FLOOR_Y - 140 - open * 220);
      ctx.lineTo(x + i, FLOOR_Y - open * 220);
      ctx.stroke();
    }
  }

  const OUTRO = [
    {
      text: "The Devil has fallen. Beyond him is the last room.",
      draw: (t) => {
        drawDevil(660, FLOOR_Y, 1.5, { dead: true });
        hero(200 + t * 90, FLOOR_Y, 3, 1, true);
      },
    },
    {
      text: "\"Brother! You came for me!\"",
      draw: (t) => {
        hero(860, FLOOR_Y, 2.2, -1, false, brotherTheme());
        drawCage(860, ease((t - 1.2) / 1.5));
        hero(500, FLOOR_Y, 3, 1, false);
      },
    },
    {
      text: "At last, the two of you are together again.",
      draw: (t) => {
        const k = ease(t / 2);
        hero(500 + 100 * k, FLOOR_Y, 3, 1, k < 1);
        hero(860 - 170 * k, FLOOR_Y, 2.2, -1, k < 1, brotherTheme());
        if (k >= 1) drawText("♥", 0, FLOOR_Y - 150 - Math.sin(clock * 3) * 8, 60, [1, 0.4, 0.55], "center", W);
      },
    },
    {
      text: "And so you walked home, side by side.  THE END",
      draw: (t) => {
        hero(420 + t * 150, FLOOR_Y, 3, 1, true);
        hero(320 + t * 150, FLOOR_Y, 2.2, 1, true, brotherTheme());
      },
    },
  ];

  function startScene(slides, done) {
    level = { name: "", sub: "", palette: slides === INTRO ? 2 : 1, tips: [], entities: [] };
    grid = blankGrid();
    rectTile(grid, "#", 0, 20, COLS, 2);
    crumbles.clear();
    ents = [];
    parts = [];
    blocksDirty = true;
    scene = { slides, i: 0, t: 0, done };
    fx = [];
    camSceneOff(); // opening / ending -> camera off
    state = State.SCENE;
    fadeIn = 1.0;
    keys.clear();
    syncMenuChrome();
  }

  function advanceScene() {
    scene.i += 1;
    scene.t = 0;
    fadeIn = 1.0;
    if (scene.i >= scene.slides.length) {
      const done = scene.done;
      scene = null;
      done();
    }
  }

  function updateScene(dt) {
    if (gEnabled) toggleHandCam(); // keep the camera off for the whole animation
    scene.t += dt;
    if (scene.t >= SLIDE_TIME) advanceScene();
  }

  function drawScene() {
    const slide = scene.slides[scene.i];
    drawFloor();
    slide.draw(scene.t);
    resetTf();
    drawText(slide.text, 0, 130, 34, [1, 0.94, 0.85], "center", W);
    drawText("Press SPACE or click to continue", 0, 690, 17, [0.85, 0.8, 0.95], "center", W);
  }

  canvas.addEventListener("click", () => {
    if (state === State.SCENE && !isAnyModalOpen()) advanceScene();
  });

  // --------------------------------------------------------------------------
  // Level Editor (levels are saved in this browser)
  // --------------------------------------------------------------------------
  const STORAGE_CUSTOM_KEY = "devilish_custom_levels";
  const editorBar = document.getElementById("editor-bar");
  const edSelect = document.getElementById("ed-select");
  const edName = document.getElementById("ed-name");
  const edMessage = document.getElementById("ed-message");
  const edLabel = document.getElementById("ed-label");
  const edStatus = document.getElementById("ed-status");
  const edTools = document.getElementById("ed-tools");
  const TOOL_GROUPS = [
    { name: "Terrain", color: "#8fd0ff", tools: [
      ["#", "Block", "Solid stone block"],
      ["i", "Ice ❄", "Slippery ice block - you slide!"],
      ["f", "Crumble", "Falls apart after you stand on it"],
      ["-", "One-way", "Jump up through it and stand on top. Hold Down to drop through"],
      ["<", "Belt ◀", "Conveyor belt pushing left"],
      [">", "Belt ▶", "Conveyor belt pushing right"],
    ] },
    { name: "Hazards", color: "#ff7a7a", tools: [
      ["^", "Spikes", "Floor spikes"],
      ["v", "Top spikes", "Ceiling spikes"],
      ["~", "Lava", "Molten lava"],
      ["fireL", "Fire ←", "Shoots fireballs to the left"],
      ["fireR", "Fire →", "Shoots fireballs to the right"],
      ["rockdrop", "Rock ↓", "Drops rocks downward"],
      ["sawx", "Saw ↔", "Sawblade moving left and right"],
      ["sawy", "Saw ↕", "Sawblade moving up and down"],
    ] },
    { name: "Movers", color: "#ffd35c", tools: [
      ["=", "Spring", "Bounce pad"],
      ["platx", "Platform ↔", "Platform moving sideways"],
      ["platy", "Lift ↕", "Platform moving up and down"],
    ] },
    { name: "Level", color: "#9dffb0", tools: [
      ["start", "Start", "Where you begin"],
      ["E", "Exit", "The door to finish the level"],
      ["text", "Text", "Place words from the Text box"],
      [".", "Erase", "Erase anything (or use right-click)"],
    ] },
  ];
  const TOOLS = TOOL_GROUPS.flatMap((g) => g.tools.map((t) => [t[0], t[1], t[2], g.color]));
  const VALID_TILES = ".#^v~f=Ei<>-";
  let customLevels = [];
  let edIndex = 0;
  let edTool = "#";
  let edHover = null;
  let edPainting = false;
  let edErasing = false;
  let edRectStart = null;
  let edLastCell = null;
  let edGrid = true;
  let edUndoStack = [];
  let edRedoStack = [];
  const edInfo = document.getElementById("ed-info");
  const edBtns = new Map();

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_CUSTOM_KEY) || "[]");
    if (Array.isArray(saved)) customLevels = saved.filter((l) => l && Array.isArray(l.rows) && l.rows.length === ROWS);
  } catch (_) {}

  function newCustomLevel() {
    const rows = [];
    for (let y = 0; y < ROWS; y++) rows.push((y >= 20 ? "#" : ".").repeat(COLS));
    rows[19] = ".".repeat(36) + "E" + ".".repeat(3);
    return {
      name: `My Level ${customLevels.length + 1}`,
      message: "",
      rows,
      start: { x: 2, y: 19 },
      items: [],
    };
  }

  function saveCustomLevels() {
    try {
      localStorage.setItem(STORAGE_CUSTOM_KEY, JSON.stringify(customLevels));
      edStatus.textContent = "Saved";
    } catch (_) {
      edStatus.textContent = "Could not save in this browser";
    }
  }

  function buildCustomLevel(def) {
    const entities = [];
    const texts = [];
    for (const it of def.items) {
      if (it.type === "sawx") entities.push(hSaw(Math.max(1, it.x - 3), Math.min(COLS - 2, it.x + 3), it.y, 90, 0.5));
      else if (it.type === "sawy") entities.push(vSaw(it.x, Math.max(1, it.y - 3), Math.min(ROWS - 3, it.y + 3), 85, 0.5));
      else if (it.type === "platx") entities.push(mPlat(it.x, it.y, Math.min(COLS - 4, it.x + 6), it.y, 3, 80));
      else if (it.type === "platy") entities.push(mPlat(it.x, it.y, it.x, Math.max(2, it.y - 6), 3, 80));
      else if (it.type === "fireL") entities.push(mShooter(it.x, it.y, "l", "fire"));
      else if (it.type === "fireR") entities.push(mShooter(it.x, it.y, "r", "fire"));
      else if (it.type === "rockdrop") entities.push(mShooter(it.x, it.y, "d", "rock", 2.4));
      else if (it.type === "text") texts.push(it);
    }
    return {
      name: def.name || "Untitled",
      sub: def.message || "",
      palette: 0,
      grid: def.rows.map((r) => r.split("")),
      start: { ...def.start },
      entities,
      texts,
      tips: def.message ? [def.message] : [],
    };
  }

  function drawLevelTexts() {
    if (!level.texts) return;
    for (const t of level.texts) {
      drawText(t.text, t.x * TS + TS / 2, t.y * TS + 23, 20, [1, 0.94, 0.75], "center");
    }
  }

  function showEditorLevel() {
    const def = customLevels[edIndex];
    levelIdx = -1;
    loadLevel(-1, true);
    parts = [];
    pos = { x: def.start.x * TS + TS / 2, y: (def.start.y + 1) * TS };
  }

  function refreshEditorFields() {
    edSelect.textContent = "";
    customLevels.forEach((l, i) => {
      const o = document.createElement("option");
      o.value = i;
      o.textContent = `${i + 1}. ${l.name || "Untitled"}`;
      edSelect.appendChild(o);
    });
    edSelect.value = edIndex;
    edName.value = customLevels[edIndex].name;
    edMessage.value = customLevels[edIndex].message;
  }

  function openEditor() {
    if (!customLevels.length) customLevels.push(newCustomLevel());
    edIndex = clamp(edIndex, 0, customLevels.length - 1);
    edUndoStack = [];
    edRedoStack = [];
    state = State.EDITOR;
    shake = 0;
    flash = 0;
    fadeIn = 0;
    keys.clear();
    editorBar.classList.add("active");
    stage.classList.add("editing");
    showEditorLevel();
    refreshEditorFields();
    syncMenuChrome();
  }

  function leaveEditorScreen() {
    edPainting = false;
    edHover = null;
    editorBar.classList.remove("active");
    stage.classList.remove("editing");
  }

  function closeEditor() {
    leaveEditorScreen();
    state = State.TITLE;
    syncMenuChrome();
  }

  function editorCell(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: Math.floor(((e.clientX - r.left) / r.width) * COLS),
      y: Math.floor(((e.clientY - r.top) / r.height) * ROWS),
    };
  }

  function setTile(def, x, y, ch) {
    def.rows[y] = def.rows[y].slice(0, x) + ch + def.rows[y].slice(x + 1);
  }

  function edSnapshot() {
    const d = customLevels[edIndex];
    return JSON.stringify({ rows: d.rows, items: d.items, start: d.start });
  }
  function edPushUndo() {
    edUndoStack.push(edSnapshot());
    if (edUndoStack.length > 80) edUndoStack.shift();
    edRedoStack = [];
  }
  function edEndStroke() {
    // forget strokes that changed nothing
    if (edUndoStack.length && edUndoStack[edUndoStack.length - 1] === edSnapshot()) edUndoStack.pop();
  }
  function edRestore(snap) {
    const d = customLevels[edIndex];
    const st = JSON.parse(snap);
    d.rows = st.rows;
    d.items = st.items;
    d.start = st.start;
    saveCustomLevels();
    showEditorLevel();
  }
  function edUndo() {
    if (!edUndoStack.length) {
      edStatus.textContent = "Nothing to undo";
      return;
    }
    edRedoStack.push(edSnapshot());
    edRestore(edUndoStack.pop());
    edStatus.textContent = "Undone";
  }
  function edRedo() {
    if (!edRedoStack.length) {
      edStatus.textContent = "Nothing to redo";
      return;
    }
    edUndoStack.push(edSnapshot());
    edRestore(edRedoStack.pop());
    edStatus.textContent = "Redone";
  }
  function selectTool(id) {
    edTool = id;
    for (const [k, b] of edBtns) b.classList.toggle("selected", k === id);
    const t = TOOLS.find((x) => x[0] === id);
    if (t) edStatus.textContent = t[2];
  }
  function cycleTool(d) {
    const i = TOOLS.findIndex((t) => t[0] === edTool);
    selectTool(TOOLS[(i + d + TOOLS.length) % TOOLS.length][0]);
  }

  function paintAt(cell, quiet = false, tool = edTool) {
    const { x, y } = cell;
    // the outer wall and ceiling are fixed
    if (x < 1 || x > COLS - 2 || y < 1 || y > ROWS - 1) return;
    const def = customLevels[edIndex];
    const removeItems = () => {
      def.items = def.items.filter((it) => it.x !== x || it.y !== y);
    };

    if (tool === ".") {
      setTile(def, x, y, ".");
      removeItems();
    } else if (tool === "start") {
      setTile(def, x, y, ".");
      def.start = { x, y };
    } else if (tool === "text") {
      const text = edLabel.value.trim();
      if (!text) {
        edStatus.textContent = "Type your words in the Text box first";
        return;
      }
      removeItems();
      def.items.push({ type: "text", x, y, text });
    } else if (tool.length > 1) {
      setTile(def, x, y, ".");
      removeItems();
      def.items.push({ type: tool, x, y });
    } else {
      if (tool === "E") def.rows = def.rows.map((r) => r.replace(/E/g, "."));
      removeItems();
      setTile(def, x, y, tool);
    }
    if (!quiet) {
      saveCustomLevels();
      showEditorLevel();
    }
  }

  function playCustomLevel() {
    const def = customLevels[edIndex];
    if (!def.rows.some((r) => r.includes("E"))) {
      edStatus.textContent = "Place an Exit first";
      return;
    }
    if (isLocked) {
      showLock();
      return;
    }
    ensureAudio();
    leaveEditorScreen();
    deaths = 0;
    totalTime = 0;
    loadLevel(-1);
    beginPlay();
    document.activeElement.blur();
  }

  function drawShooterAim(e) {
    const dx = e.dir === "l" ? -1 : e.dir === "r" ? 1 : 0;
    const dy = dx ? 0 : 1;
    let cx = Math.floor(e.x / TS), cy = Math.floor(e.y / TS);
    for (let n = 0; n < 60; n++) {
      const nx = cx + dx, ny = cy + dy;
      if (ny >= ROWS || isSolid(nx, ny)) break;
      cx = nx;
      cy = ny;
    }
    ctx.save();
    ctx.strokeStyle = e.kind === "fire" ? "rgba(255,140,60,0.75)" : "rgba(200,190,230,0.75)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(e.x + dx * TS * 0.5, e.y + dy * TS * 0.5);
    ctx.lineTo(cx * TS + TS / 2 + dx * TS * 0.5, cy * TS + TS / 2 + dy * TS * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  const GHOST_LABELS = { sawx: "S↔", sawy: "S↕", platx: "P↔", platy: "L↕", fireL: "F←", fireR: "F→", rockdrop: "R↓", start: "S", text: "T" };

  function drawGhost(cell) {
    if (cell.x < 1 || cell.x > COLS - 2 || cell.y < 1 || cell.y > ROWS - 1) return;
    const px = cell.x * TS, py = cell.y * TS;
    ctx.save();
    ctx.globalAlpha = 0.55;
    switch (edTool) {
      case "#": drawBlock(ctx, px, py, cell.x, cell.y); break;
      case "i": drawIce(ctx, px, py, cell.x, cell.y); break;
      case "f": drawCrumble(px, py, { x: cell.x, y: cell.y, state: 0, t: 0 }); break;
      case "^": drawSpike(px, py, 0); break;
      case "v": drawSpike(px, py, 1); break;
      case "~": drawLava(px, py, cell.x); break;
      case "=": drawSpring(px, py, "ghost"); break;
      case "E": drawDoor(px, py); break;
      case "<": drawBelt(px, py, -1); break;
      case ">": drawBelt(px, py, 1); break;
      case "-": drawOneWay(px, py); break;
      case ".":
        ctx.fillStyle = "rgba(255,60,60,0.35)";
        ctx.fillRect(px, py, TS, TS);
        break;
      default:
        ctx.fillStyle = "rgba(255,211,92,0.35)";
        ctx.fillRect(px + 2, py + 2, TS - 4, TS - 4);
        drawText(GHOST_LABELS[edTool] || "?", px + TS / 2, py + 21, 13, [1, 1, 1], "center");
    }
    ctx.restore();
  }

  function drawEditor() {
    drawTiles();
    drawEnts();
    drawLevelTexts();
    const def = customLevels[edIndex];
    drawHero(pos, { x: PLAYER_SCALE, y: PLAYER_SCALE }, 1, 0, false, false, 0);
    resetTf();
    for (const e of ents) if (e.type === "shooter") drawShooterAim(e);
    drawText("START", def.start.x * TS + TS / 2, def.start.y * TS - 14, 12, [0.45, 0.96, 0.55], "center");
    if (edGrid) {
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = TS; x < W; x += TS) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, H);
      }
      for (let y = TS; y < H; y += TS) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(W, y + 0.5);
      }
      ctx.stroke();
    }
    if (edHover && !edRectStart) drawGhost(edHover);
    if (edRectStart && edHover) {
      const x0 = Math.min(edRectStart.x, edHover.x), x1 = Math.max(edRectStart.x, edHover.x);
      const y0 = Math.min(edRectStart.y, edHover.y), y1 = Math.max(edRectStart.y, edHover.y);
      ctx.fillStyle = "rgba(255,211,92,0.18)";
      ctx.fillRect(x0 * TS, y0 * TS, (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS);
      ctx.strokeStyle = "#ffd35c";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x0 * TS + 1, y0 * TS + 1, (x1 - x0 + 1) * TS - 2, (y1 - y0 + 1) * TS - 2);
      ctx.setLineDash([]);
    }
    if (edHover) {
      ctx.strokeStyle = "#ffd35c";
      ctx.lineWidth = 2;
      ctx.strokeRect(edHover.x * TS + 1, edHover.y * TS + 1, TS - 2, TS - 2);
    }
  }

  for (const g of TOOL_GROUPS) {
    const box = document.createElement("div");
    box.className = "ed-group";
    box.style.borderColor = g.color;
    const lab = document.createElement("span");
    lab.className = "ed-group-label";
    lab.textContent = g.name;
    lab.style.color = g.color;
    box.appendChild(lab);
    for (const [id, label, hint] of g.tools) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.title = hint;
      b.className = id === edTool ? "ed-btn selected" : "ed-btn";
      b.addEventListener("click", () => {
        selectTool(id);
        if (id === "text") edLabel.focus();
        else b.blur();
      });
      edBtns.set(id, b);
      box.appendChild(b);
    }
    edTools.appendChild(box);
  }

  canvas.addEventListener("contextmenu", (e) => {
    if (state === State.EDITOR) e.preventDefault();
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (state !== State.EDITOR || isAnyModalOpen()) return;
    e.preventDefault();
    const cell = editorCell(e);
    edLastCell = cell;
    if (e.button === 2) {
      edErasing = true;
      edPainting = true;
      edPushUndo();
      paintAt(cell, false, ".");
      return;
    }
    edErasing = false;
    const tileTool = edTool.length === 1 && edTool !== "E";
    if (e.shiftKey && tileTool) {
      edRectStart = cell; // shift + drag fills a box
      return;
    }
    edPushUndo();
    // dragging paints tiles; saws, platforms and text are placed one click at a time
    edPainting = tileTool;
    paintAt(cell);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (state !== State.EDITOR) return;
    edHover = editorCell(e);
    if (edInfo) edInfo.textContent = `${edHover.x}, ${edHover.y}`;
    if (!edPainting || (edLastCell && edLastCell.x === edHover.x && edLastCell.y === edHover.y)) return;
    edLastCell = edHover;
    if (edErasing && e.buttons & 2) paintAt(edHover, false, ".");
    else if (!edErasing && e.buttons & 1) paintAt(edHover);
  });
  canvas.addEventListener("pointerleave", () => {
    edHover = null;
    if (edInfo) edInfo.textContent = "";
  });
  window.addEventListener("pointerup", () => {
    if (state !== State.EDITOR) {
      edPainting = false;
      edRectStart = null;
      return;
    }
    if (edRectStart && edHover) {
      edPushUndo();
      const x0 = Math.min(edRectStart.x, edHover.x), x1 = Math.max(edRectStart.x, edHover.x);
      const y0 = Math.min(edRectStart.y, edHover.y), y1 = Math.max(edRectStart.y, edHover.y);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) paintAt({ x, y }, true);
      saveCustomLevels();
      showEditorLevel();
    }
    if (edPainting || edRectStart) edEndStroke();
    edRectStart = null;
    edPainting = false;
    edErasing = false;
    edLastCell = null;
  });

  for (const input of [edName, edMessage, edLabel, edSelect]) {
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" || e.key === "Escape") input.blur();
    });
  }
  edName.addEventListener("input", () => {
    customLevels[edIndex].name = edName.value;
    edSelect.options[edIndex].textContent = `${edIndex + 1}. ${edName.value || "Untitled"}`;
    saveCustomLevels();
    showEditorLevel();
  });
  edMessage.addEventListener("input", () => {
    customLevels[edIndex].message = edMessage.value;
    saveCustomLevels();
  });
  edSelect.addEventListener("change", () => {
    edIndex = Number(edSelect.value);
    edUndoStack = [];
    edRedoStack = [];
    showEditorLevel();
    refreshEditorFields();
    edSelect.blur();
  });
  document.getElementById("ed-new").addEventListener("click", () => {
    customLevels.push(newCustomLevel());
    edIndex = customLevels.length - 1;
    edUndoStack = [];
    edRedoStack = [];
    saveCustomLevels();
    showEditorLevel();
    refreshEditorFields();
  });
  document.getElementById("ed-delete").addEventListener("click", () => {
    if (!window.confirm(`Delete "${customLevels[edIndex].name}"?`)) return;
    customLevels.splice(edIndex, 1);
    if (!customLevels.length) customLevels.push(newCustomLevel());
    edIndex = Math.max(0, edIndex - 1);
    edUndoStack = [];
    edRedoStack = [];
    saveCustomLevels();
    showEditorLevel();
    refreshEditorFields();
  });
  function addCustomLevel(def, msg) {
    customLevels.push(def);
    edIndex = customLevels.length - 1;
    edUndoStack = [];
    edRedoStack = [];
    saveCustomLevels();
    showEditorLevel();
    refreshEditorFields();
    edStatus.textContent = msg;
  }
  const edClick = (id, fn) => {
    const el = document.getElementById(id);
    if (!el) return; // older index.html without the new buttons
    el.addEventListener("click", (e) => {
      fn();
      e.currentTarget.blur();
    });
  };
  edClick("ed-undo", edUndo);
  edClick("ed-redo", edRedo);
  edClick("ed-grid", () => {
    edGrid = !edGrid;
  });
  edClick("ed-clear", () => {
    if (!window.confirm("Clear everything in this level?")) return;
    edPushUndo();
    const fresh = newCustomLevel();
    const d = customLevels[edIndex];
    d.rows = fresh.rows;
    d.items = [];
    d.start = fresh.start;
    saveCustomLevels();
    showEditorLevel();
    edStatus.textContent = "Cleared (Ctrl+Z to undo)";
  });
  edClick("ed-dup", () => {
    const d = JSON.parse(JSON.stringify(customLevels[edIndex]));
    d.name = `${d.name || "Level"} copy`;
    addCustomLevel(d, "Duplicated");
  });
  edClick("ed-export", () => {
    const code = JSON.stringify(customLevels[edIndex]);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(
        () => (edStatus.textContent = "Level code copied!"),
        () => window.prompt("Copy this level code:", code)
      );
    } else {
      window.prompt("Copy this level code:", code);
    }
  });
  edClick("ed-import", () => {
    const raw = window.prompt("Paste a level code here:");
    if (!raw) return;
    try {
      const d = JSON.parse(raw.trim());
      if (!Array.isArray(d.rows) || d.rows.length !== ROWS || d.rows.some((r) => typeof r !== "string" || r.length !== COLS)) throw new Error("rows");
      const rows = d.rows.map((r) => r.split("").map((c) => (VALID_TILES.includes(c) ? c : ".")).join(""));
      const items = (Array.isArray(d.items) ? d.items : []).filter((it) => it && typeof it.type === "string" && Number.isFinite(it.x) && Number.isFinite(it.y))
        .map((it) => (it.type === "text" ? { type: "text", x: it.x, y: it.y, text: String(it.text || "").slice(0, 40) } : { type: it.type, x: it.x, y: it.y }));
      const st = d.start && Number.isFinite(d.start.x) && Number.isFinite(d.start.y) ? { x: d.start.x, y: d.start.y } : { x: 2, y: 19 };
      addCustomLevel({ name: String(d.name || "Imported").slice(0, 28), message: String(d.message || "").slice(0, 70), rows, start: st, items }, "Imported!");
    } catch (_) {
      edStatus.textContent = "That level code is not valid";
    }
  });
  document.getElementById("ed-play").addEventListener("click", playCustomLevel);
  document.getElementById("ed-menu").addEventListener("click", closeEditor);
  document.getElementById("editor-open-btn").addEventListener("click", (e) => {
    e.currentTarget.blur();
    openEditor();
  });

  // --------------------------------------------------------------------------
  // Input
  // --------------------------------------------------------------------------
  const keys = new Set();

  function pressJump(bufTime = 0.12) {
    if (state === State.TITLE) {
      openPlayPassGate();
    } else if (state === State.END) {
      if (activeChallenge) startChallenge(activeChallenge.key);
      else startRunFromOrder();
    } else if (state === State.SCENE) {
      advanceScene();
    } else {
      jumpBuf = Math.max(jumpBuf, bufTime);
    }
  }

  window.addEventListener("keydown", (e) => {
    if (lockShown) return;

    if (state === State.EDITOR) {
      if (e.code === "Escape") closeEditor();
      else if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") {
        e.preventDefault();
        if (e.shiftKey) edRedo();
        else edUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.code === "KeyY") {
        e.preventDefault();
        edRedo();
      } else if (e.code === "KeyG") edGrid = !edGrid;
      else if (e.code === "KeyQ") cycleTool(-1);
      else if (e.code === "KeyE") cycleTool(1);
      return;
    }

    if (e.code === "KeyP" && (state === State.PLAY || state === State.DEAD || state === State.WON || state === State.BOSS) && !playPassOpen && !orderModalOpen && !challengeModalOpen && !settingsModalOpen && !controlsModalOpen) {
      e.preventDefault();
      togglePause();
      return;
    }

    if (isAnyModalOpen()) {
      if (e.code === "Escape") {
        if (isPaused) togglePause();
        else if (playPassOpen) closePlayPassGate();
        else if (orderModalOpen) closeOrderModal();
        else if (challengeModalOpen) closeChallengeModal();
        else if (settingsModalOpen) closeSettings();
        else if (controlsModalOpen) closeControls();
        else closeTuning();
      }
      return;
    }

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    ensureAudio();
    if (e.repeat) return;
    keys.add(e.code);

    const isJump = e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW" || e.code === "KeyZ";
    if (isJump) {
      pressJump();
    } else if (e.code === "KeyG") {
      toggleHandCam();
      return;
    } else if (e.code === "KeyC") {
      gCenter = gX;
      return;
    }

    if (state === State.TITLE || state === State.END) {
      if (e.code === "Enter") {
        if (state === State.TITLE) openPlayPassGate();
        else if (activeChallenge) startChallenge(activeChallenge.key);
        else startRunFromOrder();
      } else if (e.code === "Escape" && state === State.END) {
        activeChallenge = null;
        state = State.TITLE;
        syncMenuChrome();
      }
    } else if (state === State.SCENE || state === State.BOSS) {
      if (e.code === "Enter" && state === State.SCENE) {
        advanceScene();
      } else if (e.code === "KeyR" && state === State.BOSS) {
        startBoss(boss.num);
      } else if (e.code === "Escape") {
        state = State.TITLE;
        syncMenuChrome();
      }
    } else if (state === State.PLAY || state === State.DEAD) {
      if (e.code === "KeyR") {
        loadLevel(levelIdx, true);
        beginPlay();
      } else if (e.code === "KeyN") {
        nextLevel();
      } else if (e.code === "Escape") {
        state = State.TITLE;
        syncMenuChrome();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  window.addEventListener("blur", () => {
    keys.clear();
  });

  // --------------------------------------------------------------------------
  // Physics & World Update
  // --------------------------------------------------------------------------
  function isSolid(cx, cy) {
    if (cx < 0 || cx >= COLS || cy < 0) return true;
    if (cy >= ROWS) return false;
    return SOLID_TILES.includes(grid[cy][cx]);
  }

  function sampleUnder() {
    const cy = Math.floor((pos.y + 2.0) / TS);
    if (cy < 0 || cy >= ROWS) return ".";
    for (const ox of [0, -PW / 2 + 3, PW / 2 - 3]) {
      const cx = Math.floor((pos.x + ox) / TS);
      if (cx < 0 || cx >= COLS) continue;
      const c = grid[cy][cx];
      if ("#fi<>-".includes(c)) return c;
    }
    return ".";
  }

  function resolveX() {
    const l = Math.floor((pos.x - PW / 2.0) / TS);
    const r = Math.floor((pos.x + PW / 2.0 - 0.01) / TS);
    const t = Math.floor((pos.y - PH) / TS);
    const b = Math.floor((pos.y - 0.01) / TS);
    for (let cy = t; cy <= b; cy++) {
      for (let cx = l; cx <= r; cx++) {
        if (isSolid(cx, cy)) {
          if (cx * TS + TS / 2.0 > pos.x) {
            pos.x = cx * TS - PW / 2.0;
          } else {
            pos.x = (cx + 1) * TS + PW / 2.0;
          }
          vel.x = 0.0;
          return;
        }
      }
    }
  }

  function resolveY(prevY) {
    const l = Math.floor((pos.x - PW / 2.0 + 0.01) / TS);
    const r = Math.floor((pos.x + PW / 2.0 - 0.01) / TS);
    const t = Math.floor((pos.y - PH) / TS);
    const b = Math.floor((pos.y - 0.01) / TS);
    for (let cy = t; cy <= b; cy++) {
      for (let cx = l; cx <= r; cx++) {
        if (isSolid(cx, cy)) {
          if (cy * TS + TS / 2.0 > pos.y - PH / 2.0) {
            pos.y = cy * TS;
            onGround = true;
          } else {
            pos.y = (cy + 1) * TS + PH;
          }
          vel.y = 0.0;
          return;
        }
      }
    }

    // one-way blocks: land on them from above, jump up through them, hold Down to drop
    if (vel.y >= 0.0 && !(keys.has("ArrowDown") || keys.has("KeyS"))) {
      for (let cy = Math.max(0, t); cy <= Math.min(ROWS - 1, b); cy++) {
        for (let cx = Math.max(0, l); cx <= Math.min(COLS - 1, r); cx++) {
          if (grid[cy][cx] !== "-") continue;
          const top = cy * TS;
          if (prevY <= top + 2.0 && pos.y >= top) {
            pos.y = top;
            vel.y = 0.0;
            onGround = true;
            return;
          }
        }
      }
    }

    if (vel.y >= 0.0) {
      const pL = pos.x - PW / 2.0 + 2.0;
      const pR = pos.x + PW / 2.0 - 2.0;
      for (const e of ents) {
        if (e.type !== "plat") continue;
        if (pR > e.x && pL < e.x + e.w) {
          const prevPlatY = e.y - e.dy;
          if (prevY <= prevPlatY + 6.0 && pos.y >= e.y) {
            pos.y = e.y;
            vel.y = 0.0;
            onGround = true;
            standingPlat = e;
            return;
          }
        }
      }
    }
  }

  function updateMovingEntities(dt) {
    for (const e of ents) {
      if (e.type === "saw") {
        const prev = e.axis === "x" ? e.x : e.y;
        let next = prev + e.dir * e.speed * dt;
        if (next >= e.max) {
          next = e.max;
          e.dir = -1;
        } else if (next <= e.min) {
          next = e.min;
          e.dir = 1;
        }
        if (e.axis === "x") e.x = next;
        else e.y = next;
        e.rot += dt * 13.0 * (e.dir || 1);
      } else if (e.type === "shooter") {
        if (!e.shots) e.shots = [];
        e.cd -= dt;
        const dx = e.dir === "l" ? -1 : e.dir === "r" ? 1 : 0;
        if (e.cd <= 0) {
          e.cd = e.period;
          const fire = e.kind === "fire";
          const sh = {
            fire, r: fire ? 11 : 14, spin: 0, seed: Math.random() * 10,
            x: e.x + dx * TS * 0.6, y: e.y + (dx ? 0 : TS * 0.6),
            vx: dx * 270, vy: 0, grav: dx ? 0 : 1100,
          };
          e.shots.push(sh);
          fxBurst(sh.x, sh.y, 8, fire ? ["#ff7a1a", "#ffd24a"] : ["#b8aec8", "#ff8a2a"], 140, 0.35, 2.5, 0);
          if (state === State.PLAY) playSfx("vanish");
        }
        for (let i = e.shots.length - 1; i >= 0; i--) {
          const sh = e.shots[i];
          sh.vy = Math.min(sh.vy + sh.grav * dt, 640);
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          sh.spin += dt * 8;
          emitShotFx(sh, sh.vx, sh.vy, dt);
          if (isSolid(Math.floor(sh.x / TS), Math.floor(sh.y / TS)) || sh.y > H + 40 || sh.x < -40 || sh.x > W + 40) {
            shotImpact(sh);
            e.shots.splice(i, 1);
          }
        }
      } else if (e.type === "plat") {
        const dist = Math.hypot(e.x1 - e.x0, e.y1 - e.y0);
        if (dist > 0.1) {
          const oldX = e.x;
          const oldY = e.y;
          e.t += (e.dir * e.speed * dt) / dist;
          if (e.t >= 1.0) {
            e.t = 1.0;
            e.dir = -1;
          } else if (e.t <= 0.0) {
            e.t = 0.0;
            e.dir = 1;
          }
          const eased = 0.5 - 0.5 * Math.cos(e.t * Math.PI);
          e.x = lerp(e.x0, e.x1, eased);
          e.y = lerp(e.y0, e.y1, eased);
          e.dx = e.x - oldX;
          e.dy = e.y - oldY;
        }
      }
    }
  }

  function updateCrumbleBlocks(dt, playing) {
    for (const f of crumbles.values()) {
      const ccx = f.x * TS + TS / 2.0;
      if (f.state === 0) {
        if (
          playing &&
          onGround &&
          Math.abs(f.y * TS - pos.y) < 2.0 &&
          Math.abs(ccx - pos.x) < TS / 2.0 + PW / 2.0 - 2.0
        ) {
          f.state = 1;
          f.t = CRUMBLE_DELAY;
        }
      } else if (f.state === 1) {
        f.t -= dt;
        if (Math.random() < dt * 16) {
          burst(
            { x: ccx + randRange(-10, 10), y: f.y * TS + TS },
            1,
            [[1.0, 0.65, 0.25]],
            40.0,
            280.0,
            0.35,
            3.0
          );
        }
        if (f.t <= 0.0) {
          f.state = 2;
          f.t = CRUMBLE_RESPAWN;
          grid[f.y][f.x] = ".";
          blocksDirty = true;
          playSfx("vanish");
          burst(
            { x: ccx, y: f.y * TS + 16 },
            10,
            [[0.85, 0.45, 0.2], [0.4, 0.2, 0.35]],
            130.0,
            900.0,
            0.6,
            5.5
          );
        }
      } else if (f.state === 2) {
        f.t -= dt;
        if (f.t <= 0.0) {
          const pr = { x: pos.x - PW / 2.0, y: pos.y - PH, w: PW, h: PH };
          const br = { x: f.x * TS, y: f.y * TS, w: TS, h: TS };
          if (!rectsIntersect(pr, br)) {
            f.state = 0;
            f.t = 0.0;
            grid[f.y][f.x] = "f";
            blocksDirty = true;
            playSfx("respawn");
            burst({ x: ccx, y: f.y * TS + 16 }, 6, [[1.0, 0.78, 0.35]], 60.0, -40.0, 0.35, 3.0);
          } else {
            f.t = 0.15;
          }
        }
      }
    }
  }

  function updatePlayer(dt) {
    if (standingPlat) {
      pos.x += standingPlat.dx;
      pos.y += standingPlat.dy;
    }
    const onIce = onGround && underTile === "i";
    if (onGround && !standingPlat && (underTile === "<" || underTile === ">")) {
      pos.x += (underTile === ">" ? BELT_SPEED : -BELT_SPEED) * dt;
    }

    let dir = 0.0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) dir -= 1.0;
    if (keys.has("ArrowRight") || keys.has("KeyD")) dir += 1.0;
    if (dir === 0.0 && gEnabled && gHand) {
      const off = gX - gCenter;
      const mag = Math.abs(off);
      if (mag > gDeadzone) {
        const norm = clamp((mag - gDeadzone) / GESTURE_RAMP, 0.0, 1.0);
        dir = Math.sign(off) * (0.68 + 0.32 * norm);
      }
    }

    if (dir !== 0.0) face = dir > 0.0 ? 1 : -1;
    let acc = onGround ? ACC_G : ACC_A;
    if (dir === 0.0) acc = onGround ? FRIC_G : FRIC_A;
    if (onIce) acc = dir === 0.0 ? ICE_FRIC : ICE_ACC;
    vel.x = moveToward(vel.x, dir * RUN * speedMul, acc * speedMul * dt);

    jumpBuf -= dt;
    coyote -= dt;
    if (onGround) coyote = 0.11;

    // Consistent full-height jump on every tap or hold
    if (jumpBuf > 0.0 && coyote > 0.0) {
      vel.y = JUMP_V * jumpMul;
      jumpBuf = 0.0;
      coyote = 0.0;
      onGround = false;
      standingPlat = null;
      squash = { x: 0.72, y: 1.28 };
      playSfx("jump");
      burst(pos, 6, [[0.35, 0.9, 1.0, 0.8]], 75.0, 100.0, 0.3, 3.2);
    }
    vel.y = Math.min(vel.y + GRAV * dt, MAX_FALL);

    const wasGround = onGround;
    const impact = vel.y;
    const prevY = pos.y;
    pos.x += vel.x * dt;
    resolveX();
    pos.y += vel.y * dt;
    onGround = false;
    standingPlat = null;
    resolveY(prevY);

    if (onGround && !wasGround && impact > 240.0) {
      squash = { x: 1.28, y: 0.72 };
      playSfx("land");
      burst(pos, 6, [[0.85, 0.85, 1.0, 0.7]], 85.0, 100.0, 0.3, 3.2);
    }

    const sLerp = Math.min(1.0, dt * 14.0);
    squash.x = lerp(squash.x, 1.0, sLerp);
    squash.y = lerp(squash.y, 1.0, sLerp);

    if (onGround && Math.abs(vel.x) > 15.0) {
      animT += dt * Math.abs(vel.x) / RUN;
      if (Math.abs(vel.x) > 120 && Math.random() < dt * 12) {
        burst(pos, 1, [[0.55, 0.85, 1.0, 0.45]], 35.0, 20.0, 0.25, 2.5);
      }
    }
    if (onIce && Math.abs(vel.x) > 100 && Math.random() < dt * 20) {
      burst(pos, 1, [[0.8, 0.95, 1.0, 0.8]], 40.0, 30.0, 0.35, 2.6);
    }
    underTile = onGround && !standingPlat ? sampleUnder() : ".";
    if (pos.y > H + 40.0) {
      die("Fell into the abyss!");
    }
  }

  function rectsIntersect(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function circleHitsRect(cx, cy, rad, r) {
    const nx = clamp(cx, r.x, r.x + r.w);
    const ny = clamp(cy, r.y, r.y + r.h);
    return Math.hypot(nx - cx, ny - cy) < rad;
  }

  function checkHazards() {
    const pr = { x: pos.x - PW / 2.0 + 3.0, y: pos.y - PH + 4.0, w: PW - 6.0, h: PH - 6.0 };
    const l = clamp(Math.floor(pr.x / TS), 0, COLS - 1);
    const r = clamp(Math.floor((pr.x + pr.w) / TS), 0, COLS - 1);
    const t = clamp(Math.floor(pr.y / TS), 0, ROWS - 1);
    const b = clamp(Math.floor((pr.y + pr.h) / TS), 0, ROWS - 1);

    for (let cy = t; cy <= b; cy++) {
      for (let cx = l; cx <= r; cx++) {
        const c = grid[cy][cx];
        const px = cx * TS;
        const py = cy * TS;
        if (c === "^") {
          if (rectsIntersect(pr, { x: px + 5, y: py + 13, w: 22, h: 19 })) {
            die("");
            return;
          }
        } else if (c === "v") {
          if (rectsIntersect(pr, { x: px + 5, y: py, w: 22, h: 19 })) {
            die("");
            return;
          }
        } else if (c === "~") {
          if (rectsIntersect(pr, { x: px + 2, y: py + 8, w: 28, h: 24 })) {
            die("Melted in molten lava!");
            return;
          }
        } else if (c === "E") {
          if (rectsIntersect(pr, { x: px + 5, y: py + 2, w: 22, h: 30 })) {
            win({ x: px + 16, y: py + 16 });
            return;
          }
        } else if (c === "=") {
          if (rectsIntersect(pr, { x: px + 2, y: py + 16, w: 28, h: 16 }) && vel.y >= -50.0) {
            vel.y = SPRING_V;
            onGround = false;
            standingPlat = null;
            coyote = 0.0;
            squash = { x: 0.7, y: 1.35 };
            springAnim.set(cellKey(cx, cy), 0.32);
            playSfx("boing");
            burst({ x: px + 16, y: py + 18 }, 10, [[0.35, 0.95, 1.0], [1.0, 0.9, 0.4]], 140.0, 180.0, 0.4, 3.5);
          }
        }
      }
    }

    for (const e of ents) {
      if (e.type === "saw") {
        if (circleHitsRect(e.x, e.y, 13.0, pr)) {
          die("Sliced by a sawblade!");
          return;
        }
      } else if (e.type === "shooter" && e.shots) {
        for (const sh of e.shots) {
          if (circleHitsRect(sh.x, sh.y, sh.r - 3, pr)) {
            die(sh.fire ? "Burned by a fireball!" : "Crushed by a falling rock!");
            return;
          }
        }
      }
    }
  }

  function die(msg) {
    if (state !== State.PLAY) return;
    state = State.DEAD;
    stateT = 0.0;
    deaths += 1;
    if (activeChallenge) {
      activeChallenge.livesLeft = Math.max(0, activeChallenge.livesLeft - 1);
    }
    shake = 14.0;
    flash = 0.35;
    taunt = msg !== "" ? msg : taunts[Math.floor(Math.random() * taunts.length)];
    burst(
      { x: pos.x, y: pos.y - PH * 0.5 },
      52,
      [[0.3, 0.88, 1.0], [1.0, 0.75, 0.3], [0.95, 0.3, 0.4]],
      330.0,
      900.0,
      0.9,
      5.5
    );
    playSfx("die");
  }

  function win(at) {
    if (state !== State.PLAY) return;
    state = State.WON;
    stateT = 0.0;
    playSfx("win");
    burst(
      at,
      70,
      [[1, 0.85, 0.3], [1, 0.45, 0.55], [0.6, 0.92, 1.0], [1, 1, 1]],
      400.0,
      700.0,
      1.1,
      5.5
    );
  }

  // --------------------------------------------------------------------------
  // Particles & Embers
  // --------------------------------------------------------------------------
  function burst(p, n, cols, spd, grav, life, size) {
    if (gEnabled) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = randRange(0.3, 1.0) * spd;
      parts.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        l: life * randRange(0.6, 1.0),
        m: life,
        c: cols[Math.floor(Math.random() * cols.length)],
        s: size * randRange(0.6, 1.2),
        g: grav,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const pt = parts[i];
      pt.l -= dt;
      if (pt.l <= 0.0) {
        parts.splice(i, 1);
        continue;
      }
      pt.vy += pt.g * dt;
      pt.vx *= 1.0 - 1.2 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  function updateEmbers(dt) {
    for (const e of embers) {
      e.y -= e.s * dt;
      e.x += Math.sin(clock + e.ph) * 14.0 * dt;
      if (e.y < -12.0) {
        e.y = H + 12.0;
        e.x = randRange(0.0, W);
      }
    }
  }

  // --------------------------------------------------------------------------
  // Drawing
  // --------------------------------------------------------------------------
  const PALETTES = [
    { top: [0.09, 0.04, 0.16], mid: [0.16, 0.05, 0.18], bot: [0.30, 0.06, 0.14], trim: [0.88, 0.28, 0.65], spire: [0.06, 0.02, 0.11] },
    { top: [0.12, 0.04, 0.14], mid: [0.22, 0.06, 0.14], bot: [0.38, 0.09, 0.09], trim: [1.0, 0.42, 0.25], spire: [0.08, 0.02, 0.09] },
    { top: [0.07, 0.05, 0.18], mid: [0.14, 0.07, 0.24], bot: [0.26, 0.08, 0.20], trim: [0.68, 0.42, 1.0], spire: [0.05, 0.03, 0.12] },
  ];

  function resetTf() {
    ctx.setTransform(1, 0, 0, 1, camOff.x, camOff.y);
  }

  function drawText(s, x, y, size, col, align = "left", width = -1) {
    ctx.font = `bold ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.textBaseline = "alphabetic";
    let drawX = x;
    if (align === "center") {
      ctx.textAlign = "center";
      drawX = x + (width > 0 ? width / 2.0 : 0);
    } else if (align === "right") {
      ctx.textAlign = "right";
      drawX = x + (width > 0 ? width : 0);
    } else {
      ctx.textAlign = "left";
    }
    const alpha = col[3] !== undefined ? col[3] : 1.0;
    ctx.fillStyle = rgba(0, 0, 0, alpha * 0.65);
    ctx.fillText(s, drawX + 2, y + 2);
    ctx.fillStyle = rgba(col[0], col[1], col[2], alpha);
    ctx.fillText(s, drawX, y);
  }

  // Static art is painted once to offscreen canvases and then copied each frame
  const PAD = 20; // margin so screen shake never shows an edge
  const bgCache = [];
  const blockLayer = document.createElement("canvas");
  blockLayer.width = W;
  blockLayer.height = H;
  const blockCtx = blockLayer.getContext("2d");
  let blocksDirty = true;

  function paintBackdrop(pal) {
    const c = document.createElement("canvas");
    c.width = W + PAD * 2;
    c.height = H + PAD * 2;
    const ctx = c.getContext("2d");
    ctx.translate(PAD, PAD);
    const grad = ctx.createLinearGradient(0, -20, 0, H + 20);
    grad.addColorStop(0, rgba(pal.top[0], pal.top[1], pal.top[2]));
    grad.addColorStop(0.55, rgba(pal.mid[0], pal.mid[1], pal.mid[2]));
    grad.addColorStop(1, rgba(pal.bot[0], pal.bot[1], pal.bot[2]));
    ctx.fillStyle = grad;
    ctx.fillRect(-20, -20, W + 40, H + 40);

    const moonX = W * 0.78;
    const moonY = 148;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 170);
    moonGlow.addColorStop(0, rgba(1.0, 0.35, 0.28, 0.24));
    moonGlow.addColorStop(0.5, rgba(0.8, 0.18, 0.35, 0.08));
    moonGlow.addColorStop(1, rgba(0, 0, 0, 0));
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 170, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(1.0, 0.45, 0.35, 0.22);
    ctx.beginPath();
    ctx.arc(moonX, moonY, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(pal.spire[0], pal.spire[1], pal.spire[2], 0.52);
    for (let i = 0; i < 14; i++) {
      const x = i * 96 - 12;
      const hh = 150 + ((i * 67) % 190);
      ctx.fillRect(x, H - hh, 68, hh);
      ctx.beginPath();
      ctx.moveTo(x + 12, H - hh);
      ctx.lineTo(x + 34, H - hh - 42);
      ctx.lineTo(x + 56, H - hh);
      ctx.closePath();
      ctx.fill();

      if (i % 2 === 0) {
        ctx.fillStyle = rgba(1.0, 0.55, 0.25, 0.16);
        ctx.fillRect(x + 29, H - hh + 28, 10, 22);
        ctx.fillStyle = rgba(pal.spire[0], pal.spire[1], pal.spire[2], 0.52);
      }
    }
    return c;
  }

  function drawBg() {
    const idx = level ? level.palette % PALETTES.length : 0;
    if (!bgCache[idx]) bgCache[idx] = paintBackdrop(PALETTES[idx]);
    ctx.drawImage(bgCache[idx], -PAD, -PAD);

    // Background dots are switched off while the hand cam is running
    for (const e of gEnabled ? [] : embers) {
      const a = 0.28 + 0.24 * Math.sin(clock * 2.2 + e.ph);
      ctx.fillStyle = rgba(1.0, 0.45, 0.18, a * 0.35);
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(1.0, 0.72, 0.32, a);
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function solidVis(x, y) {
    if (x < 0 || x >= COLS || y < 0) return true;
    if (y >= ROWS) return false;
    return SOLID_TILES.includes(grid[y][x]);
  }

  function drawBlock(ctx, px, py, x, y) {
    const pal = level ? PALETTES[level.palette % PALETTES.length] : PALETTES[0];
    ctx.fillStyle = rgba(0.16, 0.11, 0.25);
    ctx.fillRect(px, py, TS, TS);

    ctx.fillStyle = rgba(0.22, 0.15, 0.33, 0.65);
    ctx.fillRect(px + 1, py + 1, TS - 2, TS - 2);

    ctx.strokeStyle = rgba(0.09, 0.06, 0.15);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(px, py + 15.5);
    ctx.lineTo(px + TS, py + 15.5);
    const vx = y % 2 === 0 ? 8.0 : 24.0;
    ctx.moveTo(px + vx, py);
    ctx.lineTo(px + vx, py + 15.5);
    ctx.moveTo(px + TS - vx, py + 15.5);
    ctx.lineTo(px + TS - vx, py + TS);
    ctx.stroke();

    if (!solidVis(x, y - 1)) {
      ctx.fillStyle = rgba(pal.trim[0], pal.trim[1], pal.trim[2], 0.92);
      ctx.fillRect(px, py, TS, 4);
      ctx.fillStyle = rgba(pal.trim[0] * 0.6, pal.trim[1] * 0.6, pal.trim[2] * 0.6, 0.8);
      ctx.fillRect(px, py + 4, TS, 2);
    }
    if (!solidVis(x, y + 1)) {
      ctx.fillStyle = rgba(0.07, 0.04, 0.12);
      ctx.fillRect(px, py + TS - 3, TS, 3);
    }
  }

  function drawCrumble(px, py, f) {
    if (f.state === 2) {
      ctx.save();
      ctx.strokeStyle = rgba(1.0, 0.68, 0.25, 0.32);
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 2, py + 2, TS - 4, TS - 4);
      ctx.restore();
      return;
    }

    let jx = 0;
    let jy = 0;
    let pulse = 0.0;
    if (f.state === 1) {
      jx = randRange(-2.0, 2.0);
      jy = randRange(-1.5, 1.5);
      pulse = 1.0 - clamp(f.t / CRUMBLE_DELAY, 0, 1);
    }

    const x = px + jx;
    const y = py + jy;
    ctx.fillStyle = rgba(0.24, 0.15, 0.22);
    ctx.fillRect(x, y, TS, TS);

    ctx.fillStyle = lerpColor([0.95, 0.58, 0.18], [1.0, 0.9, 0.45], pulse);
    ctx.fillRect(x, y, TS, 4);

    ctx.strokeStyle = lerpColor([1.0, 0.55, 0.18], [1.0, 0.95, 0.65], pulse, 0.9);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 5);
    ctx.lineTo(x + 14, y + 14);
    ctx.lineTo(x + 11, y + 24);
    ctx.moveTo(x + 14, y + 14);
    ctx.lineTo(x + 25, y + 19);
    ctx.moveTo(x + 22, y + 6);
    ctx.lineTo(x + 18, y + 12);
    ctx.stroke();

    ctx.strokeStyle = rgba(0.08, 0.04, 0.1, 0.8);
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, TS - 1, TS - 1);
  }

  const lavaGradient = ctx.createLinearGradient(0, 0, 0, TS);
  lavaGradient.addColorStop(0, rgba(1.0, 0.72, 0.2));
  lavaGradient.addColorStop(0.35, rgba(0.98, 0.32, 0.1));
  lavaGradient.addColorStop(1, rgba(0.65, 0.08, 0.05));

  function drawLava(px, py, cx) {
    ctx.fillStyle = rgba(1.0, 0.35, 0.1, 0.18);
    ctx.fillRect(px, py - 10, TS, 12);

    const wave = Math.sin(clock * 4.5 + cx * 0.9) * 2.0;
    ctx.translate(0, py);
    ctx.fillStyle = lavaGradient;
    ctx.fillRect(px, 4 + wave * 0.4, TS, TS - 4);
    ctx.translate(0, -py);

    ctx.fillStyle = rgba(1.0, 0.92, 0.45, 0.85);
    ctx.fillRect(px, py + 3 + wave * 0.5, TS, 3);
  }

  function drawSpike(px, py, dir) {
    ctx.fillStyle = rgba(1.0, 0.15, 0.25, 0.18);
    if (dir === 0) {
      ctx.fillRect(px + 1, py + 12, TS - 2, 20);
    } else {
      ctx.fillRect(px + 1, py, TS - 2, 20);
    }

    for (let k = 0; k < 2; k++) {
      const bx = px + k * 16.0;
      let p0, p1, p2, mid;
      if (dir === 0) {
        p0 = [bx + 1, py + 32];
        p1 = [bx + 15, py + 32];
        p2 = [bx + 8, py + 10];
        mid = [bx + 8, py + 32];
      } else {
        p0 = [bx + 1, py];
        p1 = [bx + 15, py];
        p2 = [bx + 8, py + 22];
        mid = [bx + 8, py];
      }

      ctx.fillStyle = rgba(0.96, 0.96, 1.0);
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(mid[0], mid[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = rgba(0.66, 0.68, 0.78);
      ctx.beginPath();
      ctx.moveTo(mid[0], mid[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = rgba(1.0, 0.2, 0.3);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.stroke();
    }
  }

  function drawDoor(px, py) {
    const pulse = 0.5 + 0.5 * Math.sin(clock * 3.5);
    const glow = ctx.createRadialGradient(px + 16, py + 16, 4, px + 16, py + 16, 34 + pulse * 6);
    glow.addColorStop(0, rgba(1.0, 0.85, 0.35, 0.42));
    glow.addColorStop(1, rgba(1.0, 0.6, 0.15, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px + 16, py + 16, 36 + pulse * 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(0.32, 0.19, 0.14);
    ctx.beginPath();
    ctx.roundRect(px + 2, py - 4, 28, 36, [12, 12, 2, 2]);
    ctx.fill();

    ctx.fillStyle = lerpColor([1.0, 0.72, 0.22], [1.0, 0.96, 0.7], pulse * 0.65);
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 1, 20, 31, [9, 9, 0, 0]);
    ctx.fill();

    ctx.fillStyle = rgba(1.0, 0.98, 0.86, 0.75 + pulse * 0.25);
    ctx.beginPath();
    ctx.ellipse(px + 16, py + 17, 5 + pulse * 1.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSpring(px, py, key) {
    const k = springAnim.get(key) || 0.0;
    const hh = 12.0 + 10.0 * (k / 0.32);
    const top = py + 30.0 - hh;

    ctx.fillStyle = rgba(0.35, 0.38, 0.5);
    ctx.fillRect(px + 3, py + 28, 26, 4);

    ctx.strokeStyle = rgba(0.85, 0.9, 1.0);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const yy = py + 28.0 - hh * (i / 6.0);
      const xx = px + (i % 2 === 0 ? 8.0 : 24.0);
      if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.stroke();

    ctx.fillStyle = rgba(0.25, 0.92, 1.0);
    ctx.fillRect(px + 2, top - 5, 28, 5);
    ctx.fillStyle = rgba(1.0, 1.0, 1.0, 0.65);
    ctx.fillRect(px + 4, top - 5, 24, 2);
  }

  function drawSaw(e) {
    const cx = e.x;
    const cy = e.y;

    ctx.save();
    ctx.strokeStyle = rgba(1.0, 0.28, 0.35, 0.42);
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    if (e.axis === "x") {
      ctx.moveTo(e.min, cy);
      ctx.lineTo(e.max, cy);
    } else {
      ctx.moveTo(cx, e.min);
      ctx.lineTo(cx, e.max);
    }
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(1.0, 0.35, 0.4, 0.6);
    if (e.axis === "x") {
      ctx.fillRect(e.min - 3, cy - 3, 6, 6);
      ctx.fillRect(e.max - 3, cy - 3, 6, 6);
    } else {
      ctx.fillRect(cx - 3, e.min - 3, 6, 6);
      ctx.fillRect(cx - 3, e.max - 3, 6, 6);
    }

    ctx.fillStyle = rgba(1.0, 0.2, 0.28, 0.2);
    ctx.beginPath();
    ctx.arc(cx, cy, 22.0, 0, Math.PI * 2);
    ctx.fill();

    const n = 14;
    ctx.fillStyle = rgba(0.88, 0.9, 0.96);
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = e.rot + (i * Math.PI) / n;
      const rr = i % 2 === 0 ? 16.0 : 10.5;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(1.0, 0.24, 0.34, 0.75);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = rgba(0.28, 0.08, 0.16);
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(1.0, 0.28, 0.34);
    ctx.beginPath();
    ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlatform(e) {
    ctx.save();
    ctx.strokeStyle = rgba(0.45, 0.85, 1.0, 0.32);
    ctx.lineWidth = 2.0;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(e.x0 + e.w * 0.5, e.y0 + 9);
    ctx.lineTo(e.x1 + e.w * 0.5, e.y1 + 9);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(0.16, 0.18, 0.32);
    ctx.beginPath();
    ctx.roundRect(e.x, e.y, e.w, e.h, 5);
    ctx.fill();

    ctx.fillStyle = rgba(0.35, 0.88, 1.0);
    ctx.fillRect(e.x + 2, e.y, e.w - 4, 4);

    const pulse = 0.6 + 0.4 * Math.sin(clock * 4.0);
    ctx.fillStyle = rgba(0.4, 0.92, 1.0, pulse);
    ctx.fillRect(e.x + e.w * 0.5 - 10, e.y + 8, 20, 4);

    ctx.strokeStyle = rgba(0.65, 0.9, 1.0, 0.45);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.roundRect(e.x + 0.5, e.y + 0.5, e.w - 1, e.h - 1, 5);
    ctx.stroke();
  }

  function drawIce(c, px, py, x, y) {
    const g = c.createLinearGradient(px, py, px + TS, py + TS);
    g.addColorStop(0, "#c9f1ff");
    g.addColorStop(0.5, "#7fd0f0");
    g.addColorStop(1, "#4a9fd6");
    c.fillStyle = g;
    c.fillRect(px, py, TS, TS);
    c.fillStyle = "rgba(255,255,255,0.18)";
    c.fillRect(px + 3, py + 3, TS - 6, TS - 6);
    c.strokeStyle = "rgba(255,255,255,0.6)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(px + 4, py + TS - 6);
    c.lineTo(px + 14, py + 8);
    c.moveTo(px + 15, py + TS - 4);
    c.lineTo(px + 26, py + 10);
    c.stroke();
    c.strokeStyle = "rgba(40,110,170,0.4)";
    c.lineWidth = 1;
    c.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1);
    if (!solidVis(x, y - 1)) {
      c.fillStyle = "#f4fdff";
      c.fillRect(px, py, TS, 4);
    }
    if (!solidVis(x, y + 1)) {
      c.fillStyle = "#e6f9ff";
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        c.moveTo(px + 3 + k * 10, py + TS);
        c.lineTo(px + 9 + k * 10, py + TS);
        c.lineTo(px + 6 + k * 10, py + TS + 6 + ((x * 3 + k * 5) % 5));
        c.closePath();
        c.fill();
      }
    }
  }

  function drawIceGlint(px, py, x, y) {
    const ph = (clock * 0.5 + ((x * 7 + y * 13) % 10) / 10) % 1;
    if (ph > 0.25) return;
    const a = Math.sin((ph / 0.25) * Math.PI);
    const sx = px + 8 + ((x * 5 + y * 3) % 16);
    const sy = py + 8 + ((x * 3 + y * 7) % 14);
    ctx.strokeStyle = rgba(1, 1, 1, a);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx - 4, sy);
    ctx.lineTo(sx + 4, sy);
    ctx.moveTo(sx, sy - 4);
    ctx.lineTo(sx, sy + 4);
    ctx.stroke();
  }

  function drawBelt(px, py, dir) {
    ctx.fillStyle = "#2a2238";
    ctx.fillRect(px, py, TS, TS);
    ctx.fillStyle = "#3a3050";
    ctx.fillRect(px + 1, py + 1, TS - 2, TS - 2);
    ctx.fillStyle = "#171021";
    ctx.fillRect(px, py, TS, 9);
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, TS, 9);
    ctx.clip();
    const off = ((clock * 40) % 16) * dir;
    ctx.fillStyle = "#ffb13a";
    for (let k = -1; k < 3; k++) {
      const x0 = px + k * 16 + off + (dir > 0 ? 2 : 10);
      ctx.beginPath();
      ctx.moveTo(x0, py + 1);
      ctx.lineTo(x0 + 5 * dir, py + 4.5);
      ctx.lineTo(x0, py + 8);
      ctx.lineTo(x0 + 3 * dir, py + 8);
      ctx.lineTo(x0 + 8 * dir, py + 4.5);
      ctx.lineTo(x0 + 3 * dir, py + 1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = "#6b5d8a";
    ctx.lineWidth = 2;
    for (const cx of [px + 9, px + 23]) {
      ctx.beginPath();
      ctx.arc(cx, py + 21, 6, 0, Math.PI * 2);
      const a = clock * 6 * dir;
      ctx.moveTo(cx, py + 21);
      ctx.lineTo(cx + Math.cos(a) * 6, py + 21 + Math.sin(a) * 6);
      ctx.stroke();
    }
  }

  function drawOneWay(px, py) {
    ctx.fillStyle = "#3b2c5c";
    ctx.fillRect(px, py, TS, 8);
    ctx.fillStyle = "#b48cff";
    ctx.fillRect(px, py, TS, 3);
    ctx.fillStyle = "#1d1330";
    for (let k = 0; k < 3; k++) ctx.fillRect(px + 4 + k * 10, py + 4, 5, 3);
  }

  function drawShooter(e) {
    const dx = e.dir === "l" ? -1 : e.dir === "r" ? 1 : 0;
    const fire = e.kind === "fire";
    const charge = e.shots && e.cd < 0.5 ? 1 - e.cd / 0.5 : 0;
    const glow = 0.35 + 0.65 * charge;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.fillStyle = "#2b2338";
    ctx.beginPath();
    ctx.roundRect(-TS / 2 + 2, -TS / 2 + 2, TS - 4, TS - 4, 6);
    ctx.fill();
    ctx.strokeStyle = fire ? "#ff7a3a" : "#9d93b5";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.rotate(dx < 0 ? Math.PI : dx > 0 ? 0 : Math.PI / 2);
    ctx.fillStyle = "#171021";
    ctx.fillRect(2, -7, 14, 14);
    ctx.fillStyle = fire ? rgba(1, 0.55, 0.15, glow) : rgba(0.75, 0.7, 0.85, glow);
    ctx.beginPath();
    ctx.arc(12, 0, 4 + 3 * charge, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    for (const sh of e.shots || []) drawShot(sh, sh.vx, sh.vy);
  }

  function paintBlocks() {
    blockCtx.clearRect(0, 0, W, H);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const bc = grid[y][x];
        if (bc === "#") drawBlock(blockCtx, x * TS, y * TS, x, y);
        else if (bc === "i") drawIce(blockCtx, x * TS, y * TS, x, y);
      }
    }
    blocksDirty = false;
  }

  function drawTiles() {
    if (blocksDirty) paintBlocks();
    ctx.drawImage(blockLayer, 0, 0);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = grid[y][x];
        const px = x * TS;
        const py = y * TS;
        if (c === "^") {
          drawSpike(px, py, 0);
        } else if (c === "v") {
          drawSpike(px, py, 1);
        } else if (c === "~") {
          drawLava(px, py, x);
        } else if (c === "E") {
          drawDoor(px, py);
        } else if (c === "=") {
          drawSpring(px, py, cellKey(x, y));
        } else if (c === "i") {
          drawIceGlint(px, py, x, y);
        } else if (c === "<" || c === ">") {
          drawBelt(px, py, c === ">" ? 1 : -1);
        } else if (c === "-") {
          drawOneWay(px, py);
        }
      }
    }
    for (const f of crumbles.values()) {
      drawCrumble(f.x * TS, f.y * TS, f);
    }
  }

  function drawEnts() {
    for (const e of ents) {
      if (e.type === "plat") drawPlatform(e);
    }
    for (const e of ents) {
      if (e.type === "saw") drawSaw(e);
    }
    for (const e of ents) {
      if (e.type === "shooter") drawShooter(e);
    }
  }

  // Hooded Arcane Knight with Idle, Moving, Air animations & customizable Cloak Theme
  function drawHero(at, sc, fc, phase, moving, airborne, airVy, look) {
    const theme = look || CLOAK_THEMES[cloakIdx] || CLOAK_THEMES[0];
    ctx.setTransform(sc.x, 0, 0, sc.y, at.x + camOff.x, at.y + camOff.y);
    const f = fc;

    const idleBob = !moving && !airborne ? Math.sin(clock * 3.4) * 1.1 : 0.0;
    const runBob = moving && !airborne ? Math.abs(Math.sin(phase)) * 2.3 : 0.0;
    const lean = moving ? f * 0.14 : (airborne ? f * 0.06 : 0.0);

    if (!airborne) {
      ctx.fillStyle = rgba(0, 0, 0, 0.28);
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(0, -runBob);
    ctx.rotate(lean);

    const capeWave = moving
      ? Math.sin(phase * 1.4) * 3.5 - f * 8.0
      : (airborne ? clamp(airVy * 0.012, -5, 7) - f * 5.0 : Math.sin(clock * 4.2) * 2.2 - f * 2.5);
    const capeTailY = moving ? -10.0 : (airborne ? -12.0 + clamp(airVy * 0.01, -4, 6) : -7.0 + idleBob);
    ctx.fillStyle = rgba(theme.cloak[0], theme.cloak[1], theme.cloak[2]);
    ctx.beginPath();
    ctx.moveTo(-f * 4.0, -20.0 + idleBob);
    ctx.quadraticCurveTo(-f * 14.0, -18.0 + capeWave * 0.5, -f * 17.5 + capeWave * 0.4, capeTailY);
    ctx.lineTo(-f * 8.0, -9.0 + idleBob);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(theme.trim[0], theme.trim[1], theme.trim[2], 0.85);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-f * 4.0, -20.0 + idleBob);
    ctx.quadraticCurveTo(-f * 13.0, -18.0 + capeWave * 0.5, -f * 17.5 + capeWave * 0.4, capeTailY);
    ctx.stroke();

    ctx.fillStyle = rgba(0.14, 0.16, 0.28);
    if (airborne) {
      const tuck = airVy < 0 ? 3.5 : 1.0;
      ctx.fillRect(-7, -6 - tuck, 5.5, 6);
      ctx.fillRect(2, -5 - tuck, 5.5, 6);
    } else if (moving) {
      const stride = Math.sin(phase) * 5.0;
      const liftA = Math.max(0, Math.cos(phase)) * 3.0;
      const liftB = Math.max(0, -Math.cos(phase)) * 3.0;
      ctx.fillRect(-4 + stride, -5 - liftA, 5.5, 5 + liftA * 0.4);
      ctx.fillRect(-2 - stride, -5 - liftB, 5.5, 5 + liftB * 0.4);
    } else {
      ctx.fillRect(-7, -5, 5.5, 5);
      ctx.fillRect(1.5, -5, 5.5, 5);
    }

    ctx.fillStyle = rgba(theme.armor[0], theme.armor[1], theme.armor[2]);
    ctx.beginPath();
    ctx.roundRect(-8.5, -21 + idleBob, 17, 16, 4);
    ctx.fill();

    ctx.fillStyle = rgba(theme.visor[0], theme.visor[1], theme.visor[2], 0.9);
    ctx.fillRect(-2 + f * 1.5, -17 + idleBob, 4, 4);
    ctx.fillStyle = rgba(theme.trim[0], theme.trim[1], theme.trim[2]);
    ctx.fillRect(-8.5, -9 + idleBob, 17, 2.5);

    const armSwing = moving ? -Math.sin(phase) * 4.5 : (airborne ? -4.0 : Math.sin(clock * 3.4) * 1.2);
    ctx.fillStyle = rgba(theme.armor[0] + 0.12, theme.armor[1] + 0.14, theme.armor[2] + 0.18);
    ctx.beginPath();
    ctx.roundRect(-2 + f * 3.0 + armSwing * 0.4, -18 + idleBob + Math.abs(armSwing) * 0.2, 5, 8, 2);
    ctx.fill();

    ctx.fillStyle = rgba(theme.armor[0] - 0.04, theme.armor[1] - 0.04, theme.armor[2] - 0.06);
    ctx.beginPath();
    ctx.roundRect(-9.5, -31 + idleBob, 19, 13, 6);
    ctx.fill();

    ctx.fillStyle = rgba(theme.armor[0] + 0.14, theme.armor[1] + 0.18, theme.armor[2] + 0.24);
    ctx.beginPath();
    ctx.roundRect(-8, -30.5 + idleBob, 16, 4, 3);
    ctx.fill();

    const plumeSway = moving ? -f * 4.0 : Math.sin(clock * 4.0) * 1.5;
    ctx.fillStyle = rgba(theme.visor[0], theme.visor[1], theme.visor[2], 0.9);
    ctx.beginPath();
    ctx.moveTo(-f * 2, -30 + idleBob);
    ctx.quadraticCurveTo(-f * 7 + plumeSway, -36 + idleBob, -f * 10 + plumeSway, -32 + idleBob);
    ctx.quadraticCurveTo(-f * 5, -29 + idleBob, -f * 2, -30 + idleBob);
    ctx.fill();

    ctx.fillStyle = rgba(0.05, 0.04, 0.1);
    ctx.beginPath();
    ctx.roundRect(-6.5 + f * 1.8, -26.5 + idleBob, 13, 6.5, 2.5);
    ctx.fill();

    const blink = !moving && !airborne && (clock % 3.6) > 3.45;
    ctx.fillStyle = rgba(theme.visor[0], theme.visor[1], theme.visor[2]);
    if (blink) {
      ctx.fillRect(-4.5 + f * 2.2, -23.5 + idleBob, 3.2, 1.0);
      ctx.fillRect(1.5 + f * 2.2, -23.5 + idleBob, 3.2, 1.0);
    } else {
      ctx.beginPath();
      ctx.arc(-3.0 + f * 2.4, -23.3 + idleBob, 2.0, 0, Math.PI * 2);
      ctx.arc(3.2 + f * 2.4, -23.3 + idleBob, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    resetTf();
  }

  // Top-left telemetry block (FPS + Hand controls) shared by menu & gameplay
  function drawTopLeftInfo(startY) {
    const fpsCol = fpsValue >= 50 ? [0.45, 0.96, 0.55] : (fpsValue >= 30 ? [1.0, 0.85, 0.35] : [1.0, 0.4, 0.4]);
    drawText(`FPS: ${fpsValue}`, 14, startY, 13, fpsCol);

    let gLabel = "HAND: OFF";
    let gCol = [0.65, 0.65, 0.72];
    if (gEnabled) {
      if (gHand) {
        gLabel = gFallbackMode ? "HAND: MOTION" : "HAND: ON";
        gCol = [0.35, 0.95, 0.45];
      } else {
        gLabel = "HAND: SHOW HAND";
        gCol = [1.0, 0.58, 0.4];
      }
    }
    drawText(gLabel, 14, startY + 19, 13, gCol);

    const barX = 14.0;
    const barY = startY + 26.0;
    const barW = 104.0;
    ctx.fillStyle = rgba(0, 0, 0, 0.58);
    ctx.fillRect(barX, barY, barW, 6);
    ctx.strokeStyle = rgba(1, 1, 1, 0.38);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(barX + barW * 0.5, barY - 1);
    ctx.lineTo(barX + barW * 0.5, barY + 7);
    ctx.stroke();

    if (gEnabled && gHand) {
      const normOff = clamp((gX - gCenter) / (gDeadzone + GESTURE_RAMP), -1.0, 1.0);
      const mx = barX + barW * 0.5 + normOff * (barW * 0.5 - 3.0);
      ctx.fillStyle = rgba(gCol[0], gCol[1], gCol[2]);
      ctx.fillRect(mx - 2.0, barY - 1.0, 4.0, 8.0);
    }

    ctx.fillStyle = (gEnabled && gHand && gPalm)
      ? rgba(0.35, 0.95, 0.45)
      : rgba(0.38, 0.38, 0.45, 0.65);
    ctx.beginPath();
    ctx.arc(barX + barW + 12.0, barY + 3.0, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHud() {
    ctx.fillStyle = rgba(0.04, 0.02, 0.08, 0.78);
    ctx.fillRect(0, 0, W, 34);
    ctx.fillStyle = rgba(1.0, 0.25, 0.38, 0.35);
    ctx.fillRect(0, 33, W, 1);

    const custom = levelIdx === -1;
    const seqLen = activeChallenge ? activeChallenge.levels.length : levelOrder.length;
    const queueLabel = custom
      ? "MY LEVEL"
      : activeChallenge
      ? `${activeChallenge.label} (${orderPos + 1}/${seqLen})`
      : isDefaultOrder()
      ? `LEVEL ${levelIdx + 1}/${LEVEL_COUNT}`
      : `LEVEL ${levelIdx + 1} (${orderPos + 1}/${seqLen})`;
    drawText(`${queueLabel}  -  ${level.name}`, 14, 23, 16, activeChallenge ? activeChallenge.color : [1, 0.84, 0.88]);

    const pipCount = custom ? 0 : seqLen;
    const pipStep = pipCount <= 12 ? 15 : 11;
    const pipW = pipCount <= 12 ? 10 : 8;
    const pipStartX = 355;
    for (let i = 0; i < pipCount; i++) {
      const px = pipStartX + i * pipStep;
      if (px > 590) break;
      if (i < orderPos) ctx.fillStyle = rgba(0.35, 0.95, 0.55);
      else if (i === orderPos) ctx.fillStyle = rgba(1.0, 0.82, 0.3);
      else ctx.fillStyle = rgba(1, 1, 1, 0.2);
      ctx.fillRect(px, 13, pipW, 8);
    }

    if (activeChallenge) {
      const chRem = Math.max(0.0, activeChallenge.timeLeft);
      const chCol = chRem <= 15.0 ? [1, 0.38, 0.42] : [0.42, 0.9, 1.0];
      drawText(`TIME: ${fmtTime(Math.ceil(chRem))}`, 0, 23, 16, chCol, "center", W);
      const livesStr = activeChallenge.livesLeft <= 5
        ? "♥".repeat(activeChallenge.livesLeft)
        : `♥ x${activeChallenge.livesLeft}`;
      drawText(`LIVES: ${livesStr || "0"}`, 0, 23, 16, [1, 0.48, 0.58], "right", W - 120.0);
    } else {
      const remaining = Math.max(0.0, TIME_LIMIT - limitTime);
      const timeCol = remaining <= 60.0 ? [1, 0.4, 0.4] : [0.92, 0.92, 1.0];
      drawText(fmtTime(Math.ceil(remaining)), 0, 23, 16, timeCol, "center", W);
      drawText(`DEATHS: ${deaths}`, 0, 23, 16, [1, 0.48, 0.54], "right", W - 120.0);
    }

    // Top-left FPS & Hand Control Telemetry
    drawTopLeftInfo(52);

    // Bigger Top Hint Banner for instructional level callouts
    if (level.tips && level.tips.length > 0 && state === State.PLAY) {
      const tipText = level.tips[0];
      ctx.font = 'bold 22px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const tw = Math.min(820, Math.max(420, ctx.measureText(tipText).width + 48));
      const tx = W * 0.5 - tw * 0.5;
      ctx.fillStyle = rgba(0.08, 0.04, 0.14, 0.82);
      ctx.beginPath();
      ctx.roundRect(tx, 48, tw, 44, 10);
      ctx.fill();
      ctx.strokeStyle = rgba(1.0, 0.78, 0.28, 0.55);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawText(tipText, 0, 77, 22, [1.0, 0.92, 0.62], "center", W);
    }

    if (bannerT > 0.0 && state === State.PLAY) {
      const a = Math.min(clamp(bannerT / 0.6, 0.0, 1.0), clamp((2.4 - bannerT) / 0.3, 0.0, 1.0));
      ctx.fillStyle = rgba(0.05, 0.02, 0.1, 0.72 * a);
      ctx.beginPath();
      ctx.roundRect(W * 0.5 - 310, 118, 620, 132, 14);
      ctx.fill();
      ctx.strokeStyle = rgba(1.0, 0.4, 0.5, 0.35 * a);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const bannerHeading = levelIdx === -1
        ? "MY LEVEL"
        : isDefaultOrder()
        ? `LEVEL ${levelIdx + 1} OF ${LEVEL_COUNT}`
        : `LEVEL ${levelIdx + 1}  (${orderPos + 1} OF ${levelOrder.length})`;
      drawText(bannerHeading, 0, 148, 22, [1, 0.62, 0.62, a], "center", W);
      drawText(level.name, 0, 198, 50, [1, 1, 1, a], "center", W);
      drawText(level.sub, 0, 232, 21, [0.92, 0.82, 1, a], "center", W);
    }

    if (state === State.DEAD) {
      const a2 = clamp(stateT * 6.0, 0.0, 1.0);
      drawText(taunt, 0, H / 2.0 - 40.0, 40, [1, 0.85, 0.85, a2], "center", W);
    }
  }

  function drawGame() {
    drawTiles();
    drawEnts();
    drawFx();
    drawLevelTexts();
    if (state === State.PLAY) {
      drawHero(
        pos,
        { x: squash.x * PLAYER_SCALE, y: squash.y * PLAYER_SCALE },
        face,
        animT * 18.0,
        onGround && Math.abs(vel.x) > 30.0,
        !onGround,
        vel.y
      );
    }
    resetTf();
    for (const pt of parts) {
      const baseA = pt.c[3] !== undefined ? pt.c[3] : 1.0;
      const a = baseA * clamp(pt.l / pt.m, 0.0, 1.0);
      ctx.fillStyle = rgba(pt.c[0], pt.c[1], pt.c[2], a);
      ctx.fillRect(pt.x - pt.s / 2.0, pt.y - pt.s / 2.0, pt.s, pt.s);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawHud();
  }

  function drawTitle() {
    // Glowing obsidian showcase pedestal under hero in center of main menu
    const pedX = W / 2.0;
    const pedY = 536.0;
    const glow = ctx.createRadialGradient(pedX, pedY - 35, 10, pedX, pedY - 35, 150);
    glow.addColorStop(0, rgba(0.45, 0.85, 1.0, 0.18));
    glow.addColorStop(1, rgba(0, 0, 0, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(pedX, pedY - 35, 150, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(0.14, 0.08, 0.24, 0.9);
    ctx.beginPath();
    ctx.roundRect(pedX - 96, pedY, 192, 22, 8);
    ctx.fill();
    ctx.fillStyle = rgba(0.88, 0.28, 0.65, 0.9);
    ctx.fillRect(pedX - 94, pedY, 188, 4);

    drawHero(
      { x: pedX, y: pedY },
      { x: 3.4, y: 3.4 },
      1,
      clock * 8.0,
      false,
      false,
      0
    );

    resetTf();
    drawTopLeftInfo(22);
  }

  function drawEnd() {
    if (activeChallenge && activeChallenge.failedReason) {
      drawText("CHALLENGE FAILED", 0, 200, 82, [1.0, 0.35, 0.42], "center", W);
      drawText(`${activeChallenge.label} CHALLENGE  -  ${activeChallenge.failedReason}`, 0, 268, 26, [1.0, 0.85, 0.85], "center", W);
      drawText(
        `Rooms Cleared: ${orderPos}/${activeChallenge.levels.length}     Time Used: ${fmtTime(totalTime)}`,
        0,
        370,
        30,
        [1, 1, 1],
        "center",
        W
      );
      if (clock % 1.2 < 0.85) {
        drawText("Press SPACE to retry challenge (or ESC for Main Menu)", 0, 520, 26, [1, 1, 1], "center", W);
      }
      drawTopLeftInfo(22);
      return;
    }
    if (activeChallenge) {
      drawText("CHALLENGE COMPLETE!", 0, 200, 76, activeChallenge.color, "center", W);
      drawText(`${activeChallenge.label} CHALLENGE CLEARED!`, 0, 268, 26, [0.92, 0.95, 1.0], "center", W);
      drawText(
        `Lives Left: ${activeChallenge.livesLeft}/${activeChallenge.maxLives}     Time Left: ${fmtTime(Math.ceil(activeChallenge.timeLeft))}`,
        0,
        370,
        32,
        [1, 1, 1],
        "center",
        W
      );
      if (clock % 1.2 < 0.85) {
        drawText("Press SPACE to replay challenge (or ESC for Main Menu)", 0, 520, 26, [1, 1, 1], "center", W);
      }
      drawTopLeftInfo(22);
      return;
    }
    drawText("VICTORY!", 0, 210, 98, [1.0, 0.85, 0.3], "center", W);
    const sub = rescued
      ? "You rescued your brother!"
      : isDefaultOrder()
      ? "All 20 rooms escaped!"
      : `Completed custom order: ${levelOrder.map((i) => i + 1).join(" → ")}`;
    drawText(sub, 0, 270, 24, [0.92, 0.84, 1.0], "center", W);
    drawText(`Deaths: ${deaths}     Time: ${fmtTime(totalTime)}`, 0, 380, 36, [1, 1, 1], "center", W);
    if (clock % 1.2 < 0.85) {
      drawText("Press SPACE to play again (or ESC for Main Menu)", 0, 520, 26, [1, 1, 1], "center", W);
    }
    drawTopLeftInfo(22);
  }

  function render() {
    camOff = { x: 0, y: 0 };
    if (shake > 0.0) {
      camOff = { x: randRange(-1.0, 1.0) * shake, y: randRange(-1.0, 1.0) * shake };
    }
    resetTf();
    drawBg();
    if (state === State.TITLE) {
      drawTitle();
    } else if (state === State.END) {
      drawEnd();
    } else if (state === State.EDITOR) {
      drawEditor();
    } else if (state === State.BOSS || state === State.SCENE) {
      if (blocksDirty) paintBlocks();
      if (state === State.BOSS) drawBoss();
      else drawScene();
    } else {
      drawGame();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (flash > 0.0) {
      ctx.fillStyle = rgba(1, 0.9, 0.9, flash);
      ctx.fillRect(0, 0, W, H);
    }
    let fa = 0.0;
    if (state === State.WON) {
      fa = clamp(stateT / 0.8, 0.0, 1.0);
    } else if (fadeIn > 0.0) {
      fa = fadeIn;
    }
    if (fa > 0.0) {
      ctx.fillStyle = rgba(0, 0, 0, fa);
      ctx.fillRect(0, 0, W, H);
    }
  }

  // --------------------------------------------------------------------------
  // Main loop
  // --------------------------------------------------------------------------
  let lastTs = performance.now();

  function tick(ts) {
    const rawDt = (ts - lastTs) / 1000.0;
    lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0), 1.0 / 30.0);

    // Rolling FPS calculation
    fpsFrames += 1;
    fpsTimer += rawDt;
    if (fpsTimer >= 0.4) {
      fpsValue = Math.round(fpsFrames / fpsTimer);
      fpsFrames = 0;
      fpsTimer = 0.0;
    }

    pollGesture(dt);
    clock += dt;

    if (!isPaused) {
      updateEmbers(dt);
      updateParticles(dt);
      updateFx(dt);
      shake = Math.max(0.0, shake - dt * 30.0);
      flash = Math.max(0.0, flash - dt * 1.5);
      bannerT = Math.max(0.0, bannerT - dt);
      fadeIn = Math.max(0.0, fadeIn - dt * 2.5);

      for (const [k, v] of springAnim.entries()) {
        const nv = Math.max(0.0, v - dt);
        if (nv === 0.0) springAnim.delete(k);
        else springAnim.set(k, nv);
      }

      if (!isAnyModalOpen()) {
        if (state === State.PLAY || state === State.DEAD || state === State.WON || state === State.BOSS) {
          limitTime += dt;
          if (Math.abs(limitTime - savedLimitTime) >= 1.0) saveSessionTime();
          if (limitTime >= TIME_LIMIT) {
            lockGame();
          }
          if (activeChallenge && !isLocked) {
            activeChallenge.timeLeft = Math.max(0.0, activeChallenge.timeLeft - dt);
            if (activeChallenge.timeLeft <= 0.0) {
              failChallenge("TIME'S UP!");
            }
          }
        }
        if (!isLocked) {
          if (state === State.PLAY) {
            levelTime += dt;
            totalTime += dt;
            updateMovingEntities(dt);
            updatePlayer(dt);
            updateCrumbleBlocks(dt, true);
            if (state === State.PLAY) {
              checkHazards();
            }
          } else if (state === State.DEAD) {
            stateT += dt;
            updateMovingEntities(dt);
            updateCrumbleBlocks(dt, false);
            if (stateT > 0.85) {
              if (activeChallenge && activeChallenge.livesLeft <= 0) {
                failChallenge("OUT OF LIVES!");
              } else {
                loadLevel(levelIdx, true);
                beginPlay();
              }
            }
          } else if (state === State.BOSS) {
            updateBoss(dt);
          } else if (state === State.SCENE) {
            updateScene(dt);
          } else if (state === State.WON) {
            stateT += dt;
            if (stateT >= 0.9) {
              nextLevel();
            }
          }
        }
      }
    }

    if (state === State.TITLE) {
      menuTimeSummary.textContent = fmtTime(Math.ceil(Math.max(0.0, TIME_LIMIT - limitTime)));
    }

    render();
    requestAnimationFrame(tick);
  }

  // Don't lose the last second of play time on tab close / reload
  window.addEventListener("pagehide", saveSessionTime);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) saveSessionTime();
  });

  // Init
  for (let i = 0; i < 24; i++) {
    embers.push({
      x: randRange(0.0, W),
      y: randRange(0.0, H),
      s: randRange(14.0, 44.0),
      r: randRange(1.2, 2.8),
      ph: Math.random() * Math.PI * 2,
    });
  }
  loadLevel(levelOrder[0]);
  state = State.TITLE;
  syncMenuChrome();
  if (isLocked) {
    lockGame();
  }
  requestAnimationFrame(tick);
})();
