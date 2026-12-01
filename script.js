/* ==========================================================================
   WORMSURVE – WORM SURVIVAL
   DSA Educational 2D Survival Game demonstrating Queue (FIFO)
   ========================================================================== */

'use strict';

// ============================================================================
// 1. REAL QUEUE DATA STRUCTURE (FIFO: FIRST IN, FIRST OUT)
// ============================================================================
class Queue {
  constructor() {
    /** @type {Array<{x: number, y: number}>} */
    this.items = [];
  }

  /**
   * ENQUEUE: Inserts a new element at the REAR of the Queue.
   * Time Complexity: O(1)
   */
  enqueue(element) {
    this.items.push(element);
  }

  /**
   * DEQUEUE: Removes and returns the oldest element from the FRONT of the Queue.
   * Returns null if the Queue is empty.
   */
  dequeue() {
    if (this.isEmpty()) {
      return null;
    }
    return this.items.shift();
  }

  /**
   * Returns the oldest segment (FRONT) without removing it.
   */
  front() {
    return this.isEmpty() ? null : this.items[0];
  }

  /**
   * Returns the newest segment / worm head (REAR) without removing it.
   */
  rear() {
    return this.isEmpty() ? null : this.items[this.items.length - 1];
  }

  /**
   * Checks whether the Queue has zero segments.
   */
  isEmpty() {
    return this.items.length === 0;
  }

  /**
   * Returns total number of segments currently in the Queue.
   */
  size() {
    return this.items.length;
  }

  /**
   * Returns a shallow copy of Queue items from FRONT (index 0) to REAR.
   */
  toArray() {
    return this.items.slice();
  }

  /**
   * Empties the Queue.
   */
  clear() {
    this.items = [];
  }
}

// ============================================================================
// 2. GAME CONSTANTS & STATE
// ============================================================================
const GRID_SIZE = 20;
const BEST_SCORE_STORAGE_KEY = 'wormsurve_best_score_v1';

const SPEED_INTERVALS = {
  slow: 210,
  normal: 145,
  fast: 95,
};

const DIRECTIONS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

// Core Queue instance managing the worm's body segments
const wormQueue = new Queue();

const gameState = {
  screen: 'home', // 'home' | 'how-to-play' | 'about' | 'game'
  status: 'IDLE', // 'IDLE' | 'COUNTDOWN' | 'PLAYING' | 'PAUSED' | 'GAME_OVER'
  speedKey: 'normal',
  tickInterval: SPEED_INTERVALS.normal,
  direction: { x: 1, y: 0 },
  directionQueue: [],
  food: { x: 15, y: 10 },
  walls: [], // Array<{ x: number, y: number, createdAt: number }>
  particles: [], // Visual bursts on food collect / wall hit
  floatingNotices: [], // Canvas floating feedback labels
  score: 0,
  bestScore: 0,
  foodCount: 0,
  maxLength: 3,
  elapsedSeconds: 0,
  enqueueCount: 0,
  dequeueCount: 0,
  latestOperation: {
    type: 'INITIALIZE',
    title: 'INITIALIZE',
    desc: 'Initial 3 worm segments enqueued into Body Queue.',
    tone: 'normal', // 'normal' | 'food' | 'wall' | 'empty'
  },
  soundEnabled: true,
  lastFrameTime: 0,
  moveAccumulator: 0,
  timerIntervalId: null,
  countdownTimerId: null,
  animationFrameId: null,
};

// ============================================================================
// 3. DOM REFERENCES
// ============================================================================
const dom = {
  screens: {
    home: document.getElementById('home-screen'),
    'how-to-play': document.getElementById('how-to-play-screen'),
    about: document.getElementById('about-screen'),
    game: document.getElementById('game-screen'),
  },
  navLinks: document.querySelectorAll('.nav-link'),
  homeBestScore: document.getElementById('home-best-score'),
  homePreviewCanvas: document.getElementById('home-preview-canvas'),

  // Game screen stats
  gameStateLabel: document.getElementById('game-state-label'),
  statTime: document.getElementById('stat-time'),
  statFood: document.getElementById('stat-food'),
  statLength: document.getElementById('stat-length'),
  statScore: document.getElementById('stat-score'),
  statBestScore: document.getElementById('stat-best-score'),
  wallCount: document.getElementById('wall-count'),

  // Controls
  speedButtons: document.querySelectorAll('.speed-btn'),
  pauseResumeBtn: document.getElementById('pause-resume-btn'),
  restartBtn: document.getElementById('restart-btn'),
  soundToggleBtn: document.getElementById('sound-toggle-btn'),
  gameHomeBtn: document.getElementById('game-home-btn'),
  dpadButtons: document.querySelectorAll('.dpad-btn'),

  // Arena & Overlays
  arenaFrame: document.querySelector('.arena-frame'),
  canvas: document.getElementById('game-canvas'),
  countdownOverlay: document.getElementById('countdown-overlay'),
  countdownNumber: document.getElementById('countdown-number'),
  pauseOverlay: document.getElementById('pause-overlay'),
  overlayResumeBtn: document.getElementById('overlay-resume-btn'),
  overlayRestartBtn: document.getElementById('overlay-restart-btn'),

  // Queue visualization panel
  queueLength: document.getElementById('queue-length'),
  enqueueCount: document.getElementById('enqueue-count'),
  dequeueCount: document.getElementById('dequeue-count'),
  operationBanner: document.getElementById('operation-banner'),
  latestOpTitle: document.getElementById('latest-operation-title'),
  latestOpDesc: document.getElementById('latest-operation-desc'),
  queueList: document.getElementById('queue-list'),

  // Game Over modal
  gameOverScreen: document.getElementById('game-over-screen'),
  newBestBanner: document.getElementById('new-best-banner'),
  goTime: document.getElementById('go-time'),
  goFood: document.getElementById('go-food'),
  goScore: document.getElementById('go-score'),
  goMaxLength: document.getElementById('go-max-length'),
  goBestScore: document.getElementById('go-best-score'),
  gameoverPlayAgainBtn: document.getElementById('gameover-play-again-btn'),
  gameoverHomeBtn: document.getElementById('gameover-home-btn'),
};

const ctx = dom.canvas.getContext('2d');

// ============================================================================
// 4. WEB AUDIO SYNTHESIZER (OFFLINE SOUND EFFECTS)
// ============================================================================
let audioContext = null;

function playSoundEffect(type) {
  if (!gameState.soundEnabled) return;

  try {
    if (!audioContext) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audioContext = new AudioCtx();
    }
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }

    const now = audioContext.currentTime;

    if (type === 'eat') {
      playTone(523.25, now, 0.08, 'sine', 0.14);
      playTone(659.25, now + 0.06, 0.11, 'sine', 0.14);
    } else if (type === 'wall') {
      playTone(170, now, 0.14, 'sawtooth', 0.13);
      playTone(115, now + 0.05, 0.16, 'triangle', 0.15);
    } else if (type === 'countdown') {
      playTone(440, now, 0.09, 'sine', 0.1);
    } else if (type === 'go') {
      playTone(784, now, 0.14, 'sine', 0.14);
    } else if (type === 'gameover') {
      playTone(330, now, 0.15, 'triangle', 0.15);
      playTone(261.63, now + 0.14, 0.16, 'triangle', 0.15);
      playTone(196, now + 0.28, 0.28, 'sawtooth', 0.12);
    }
  } catch {
    // Ignore audio errors if browser blocks autoplay
  }
}

function playTone(freq, startTime, duration, waveType, peakGain) {
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = waveType;
  osc.frequency.setValueAtTime(freq, startTime);

  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  osc.connect(gain);
  gain.connect(audioContext.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

// ============================================================================
// 5. LOCAL STORAGE & FORMATTING HELPERS
// ============================================================================
function loadBestScore() {
  try {
    const raw = localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = parseInt(raw || '0', 10);
    gameState.bestScore = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    gameState.bestScore = 0;
  }
  syncBestScoreDisplays();
}

function saveBestScore(newBest) {
  gameState.bestScore = newBest;
  try {
    localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(newBest));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
  syncBestScoreDisplays();
}

function syncBestScoreDisplays() {
  dom.homeBestScore.textContent = String(gameState.bestScore);
  dom.statBestScore.textContent = String(gameState.bestScore);
  dom.goBestScore.textContent = String(gameState.bestScore);
}

function formatTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function setLatestOperation(type, title, desc, tone = 'normal') {
  gameState.latestOperation = { type, title, desc, tone };
}

// ============================================================================
// 6. SCREEN NAVIGATION
// ============================================================================
function showScreen(screenName) {
  if (gameState.screen === 'game' && screenName !== 'game') {
    stopAllTimers();
    if (gameState.status === 'PLAYING' || gameState.status === 'COUNTDOWN') {
      gameState.status = 'PAUSED';
    }
  }

  gameState.screen = screenName;

  Object.entries(dom.screens).forEach(([key, el]) => {
    if (key === screenName) {
      el.classList.add('active');
    } else {
      el.classList.remove('active');
    }
  });

  dom.navLinks.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.screen === screenName);
  });

  if (screenName !== 'game') {
    dom.gameOverScreen.classList.add('hidden');
  }
}

// ============================================================================
// 7. REQUIRED DSA & CORE GAME FUNCTIONS
// ============================================================================

/**
 * ENQUEUE: Adds a new head segment to the REAR of the wormQueue
 * and increments the enqueue operation counter.
 */
function enqueue(segment) {
  wormQueue.enqueue(segment);
  gameState.enqueueCount += 1;
}

/**
 * DEQUEUE: Removes the oldest segment from the FRONT of the wormQueue
 * and increments the dequeue operation counter if a segment was removed.
 */
function dequeue() {
  const removed = wormQueue.dequeue();
  if (removed !== null) {
    gameState.dequeueCount += 1;
  }
  return removed;
}

/**
 * Resets all game variables, initializes the starting worm in the Queue,
 * and spawns the first food item.
 */
function initializeGame() {
  stopAllTimers();

  wormQueue.clear();
  gameState.walls = [];
  gameState.particles = [];
  gameState.floatingNotices = [];
  gameState.direction = { ...DIRECTIONS.RIGHT };
  gameState.directionQueue = [];
  gameState.score = 0;
  gameState.foodCount = 0;
  gameState.elapsedSeconds = 0;
  gameState.enqueueCount = 0;
  gameState.dequeueCount = 0;
  gameState.moveAccumulator = 0;
  gameState.tickInterval = SPEED_INTERVALS[gameState.speedKey];

  // Enqueue initial 3 segments from tail (FRONT) to head (REAR)
  const startY = Math.floor(GRID_SIZE / 2);
  const startX = 8;
  enqueue({ x: startX - 2, y: startY }); // Oldest tail (FRONT)
  enqueue({ x: startX - 1, y: startY }); // Middle
  enqueue({ x: startX, y: startY });     // Head (REAR)

  gameState.maxLength = wormQueue.size();

  setLatestOperation(
    'INITIALIZE',
    'INITIALIZE',
    '3 starting segments enqueued (FRONT → REAR).',
    'normal'
  );

  generateFood();

  dom.gameOverScreen.classList.add('hidden');
  dom.newBestBanner.classList.add('hidden');
  dom.pauseOverlay.classList.add('hidden');
  dom.countdownOverlay.classList.add('hidden');

  updateStatsUI();
  updateQueueVisualization();
  drawGame(performance.now());
}

/**
 * Starts the game cleanly with a 3-2-1 countdown.
 * Guards against repeated clicks speeding up movement or timers.
 */
function startGame() {
  showScreen('game');
  initializeGame();
  beginCountdown();
}

function beginCountdown() {
  stopAllTimers();
  gameState.status = 'COUNTDOWN';
  dom.gameStateLabel.textContent = 'Starting';
  dom.pauseResumeBtn.textContent = 'Pause';
  dom.pauseOverlay.classList.add('hidden');
  dom.countdownOverlay.classList.remove('hidden');

  let count = 3;
  dom.countdownNumber.textContent = String(count);
  playSoundEffect('countdown');

  const stepCountdown = () => {
    if (gameState.status !== 'COUNTDOWN' || gameState.screen !== 'game') {
      return;
    }

    count -= 1;
    if (count > 0) {
      dom.countdownNumber.textContent = String(count);
      // Retrigger CSS pop animation cleanly
      dom.countdownNumber.style.animation = 'none';
      void dom.countdownNumber.offsetWidth;
      dom.countdownNumber.style.animation = '';
      playSoundEffect('countdown');
      gameState.countdownTimerId = setTimeout(stepCountdown, 550);
    } else {
      dom.countdownOverlay.classList.add('hidden');
      gameState.status = 'PLAYING';
      dom.gameStateLabel.textContent = 'Active';
      gameState.lastFrameTime = performance.now();
      gameState.moveAccumulator = 0;
      playSoundEffect('go');
      startSurvivalTimer();
    }
  };

  gameState.countdownTimerId = setTimeout(stepCountdown, 550);
}

/**
 * Pauses or resumes an active game cleanly, freezing movement and timer.
 */
function pauseGame() {
  if (gameState.status === 'PLAYING') {
    gameState.status = 'PAUSED';
    clearSurvivalTimer();
    dom.gameStateLabel.textContent = 'Paused';
    dom.pauseResumeBtn.textContent = 'Resume';
    dom.pauseOverlay.classList.remove('hidden');
  } else if (gameState.status === 'PAUSED') {
    gameState.status = 'PLAYING';
    gameState.lastFrameTime = performance.now();
    dom.gameStateLabel.textContent = 'Active';
    dom.pauseResumeBtn.textContent = 'Pause';
    dom.pauseOverlay.classList.add('hidden');
    startSurvivalTimer();
  }
}

/**
 * Completely resets and restarts the game.
 */
function restartGame() {
  initializeGame();
  beginCountdown();
}

/**
 * Starts the 1-second survival timer (single interval guarded).
 */
function startSurvivalTimer() {
  clearSurvivalTimer();
  gameState.timerIntervalId = setInterval(() => {
    updateTimer();
  }, 1000);
}

function clearSurvivalTimer() {
  if (gameState.timerIntervalId !== null) {
    clearInterval(gameState.timerIntervalId);
    gameState.timerIntervalId = null;
  }
}

function stopAllTimers() {
  clearSurvivalTimer();
  if (gameState.countdownTimerId !== null) {
    clearTimeout(gameState.countdownTimerId);
    gameState.countdownTimerId = null;
  }
}

/**
 * Increments the survival timer in MM:SS format and updates score per second survived.
 */
function updateTimer() {
  if (gameState.status !== 'PLAYING') return;
  gameState.elapsedSeconds += 1;
  // +1 survival point per second alive
  updateScore(1);
  updateStatsUI();
}

/**
 * Updates current score and persists Best Score to Local Storage.
 */
function updateScore(points) {
  gameState.score += points;
  if (gameState.score > gameState.bestScore) {
    saveBestScore(gameState.score);
  }
  dom.statScore.textContent = String(gameState.score);
}

/**
 * Checks whether the candidate head position collides with the food ball.
 */
function checkFoodCollision(position) {
  return (
    gameState.food !== null &&
    position.x === gameState.food.x &&
    position.y === gameState.food.y
  );
}

/**
 * Checks whether the candidate head position hits an arena wall,
 * the arena boundary, or the worm's own remaining body.
 */
function checkWallCollision(position, willEatFood) {
  // 1. Arena boundary check
  if (
    position.x < 0 ||
    position.x >= GRID_SIZE ||
    position.y < 0 ||
    position.y >= GRID_SIZE
  ) {
    return { hit: true, reason: 'boundary' };
  }

  // 2. Generated obstacle wall check
  for (let i = 0; i < gameState.walls.length; i += 1) {
    if (gameState.walls[i].x === position.x && gameState.walls[i].y === position.y) {
      return { hit: true, reason: 'wall' };
    }
  }

  // 3. Self-collision check (tail at index 0 moves away unless eating food)
  const segments = wormQueue.toArray();
  const startIndex = willEatFood ? 0 : 1;
  for (let i = startIndex; i < segments.length; i += 1) {
    if (segments[i].x === position.x && segments[i].y === position.y) {
      return { hit: true, reason: 'self' };
    }
  }

  return { hit: false, reason: null };
}

/**
 * Moves the worm 1 grid cell using FIFO Queue operations:
 * - Normal move: ENQUEUE(newHead) + DEQUEUE(oldestTail)
 * - Food move: ENQUEUE(newHead) without DEQUEUE (worm grows)
 * - Wall collision: DEQUEUE(oldestTail) (worm shrinks; Game Over if Queue becomes empty)
 */
function moveWorm() {
  if (wormQueue.isEmpty()) {
    gameOver();
    return;
  }

  // Consume next buffered valid turn if queued
  if (gameState.directionQueue.length > 0) {
    gameState.direction = gameState.directionQueue.shift();
  }

  const head = wormQueue.rear();
  const nextHead = {
    x: head.x + gameState.direction.x,
    y: head.y + gameState.direction.y,
  };

  const ateFood = checkFoodCollision(nextHead);
  const collision = checkWallCollision(nextHead, ateFood);

  // SPECIAL RULE: Wall Collision removes the oldest segment via DEQUEUE
  if (collision.hit) {
    const removedSegment = dequeue();
    playSoundEffect('wall');
    triggerWallHitEffect(head, removedSegment);

    if (wormQueue.isEmpty()) {
      setLatestOperation(
        'QUEUE_EMPTY',
        'QUEUE EMPTY',
        'Final segment dequeued. No segments remain — Game Over.',
        'empty'
      );
      updateStatsUI();
      updateQueueVisualization();
      gameOver();
      return;
    }

    const reasonLabel =
      collision.reason === 'wall'
        ? 'WALL HIT'
        : collision.reason === 'boundary'
          ? 'ARENA EDGE HIT'
          : 'SELF COLLISION';

    setLatestOperation(
      'WALL_HIT',
      reasonLabel,
      `DEQUEUE performed at FRONT. Worm shrinks to ${wormQueue.size()} segment${wormQueue.size() === 1 ? '' : 's'}.`,
      'wall'
    );

    updateStatsUI();
    updateQueueVisualization();
    return;
  }

  // Always ENQUEUE the new head at the REAR
  enqueue(nextHead);

  if (ateFood) {
    // FOOD COLLECTED: Do NOT dequeue, so length grows by +1
    gameState.foodCount += 1;
    if (wormQueue.size() > gameState.maxLength) {
      gameState.maxLength = wormQueue.size();
    }

    const speedBonus =
      gameState.speedKey === 'fast' ? 20 : gameState.speedKey === 'normal' ? 15 : 10;
    updateScore(speedBonus);

    spawnParticles(nextHead.x, nextHead.y, '#ff3b5c', 14);
    spawnFloatingNotice(nextHead.x, nextHead.y, `+${speedBonus} GROW`, '#22ff66');
    playSoundEffect('eat');

    setLatestOperation(
      'FOOD_COLLECTED',
      'FOOD COLLECTED',
      'ENQUEUE performed at REAR without DEQUEUE (+1 length, +1 wall).',
      'food'
    );

    generateFood();
    generateWall();
  } else {
    // NORMAL MOVE: Remove oldest segment from FRONT via DEQUEUE
    dequeue();
    setLatestOperation(
      'MOVE',
      'ENQUEUE + DEQUEUE',
      `New head (${nextHead.x}, ${nextHead.y}) added at REAR; oldest tail removed at FRONT.`,
      'normal'
    );
  }

  updateStatsUI();
  updateQueueVisualization();
}

/**
 * Generates food at a valid random grid cell not overlapping worm or walls.
 */
function generateFood() {
  const occupied = buildOccupiedSet();
  const freeCells = [];

  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      if (!occupied.has(`${x},${y}`)) {
        freeCells.push({ x, y });
      }
    }
  }

  if (freeCells.length === 0) {
    gameState.food = null;
    return;
  }

  const chosen = freeCells[Math.floor(Math.random() * freeCells.length)];
  gameState.food = chosen;
}

/**
 * Generates a permanent wall at a valid random grid cell not overlapping
 * the worm, current food, existing walls, or the immediate cell ahead of the head.
 */
function generateWall() {
  const occupied = buildOccupiedSet();
  if (gameState.food) {
    occupied.add(`${gameState.food.x},${gameState.food.y}`);
  }

  const head = wormQueue.rear();
  const aheadKey = head
    ? `${head.x + gameState.direction.x},${head.y + gameState.direction.y}`
    : null;

  const freeCells = [];
  const fallbackCells = [];

  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      const key = `${x},${y}`;
      if (!occupied.has(key)) {
        if (key !== aheadKey) {
          freeCells.push({ x, y });
        } else {
          fallbackCells.push({ x, y });
        }
      }
    }
  }

  const pool = freeCells.length > 0 ? freeCells : fallbackCells;
  if (pool.length === 0) return;

  const chosen = pool[Math.floor(Math.random() * pool.length)];
  gameState.walls.push({
    x: chosen.x,
    y: chosen.y,
    createdAt: performance.now(),
  });
  spawnParticles(chosen.x, chosen.y, '#ff7324', 8);
}

function buildOccupiedSet() {
  const set = new Set();
  const segments = wormQueue.toArray();
  for (let i = 0; i < segments.length; i += 1) {
    set.add(`${segments[i].x},${segments[i].y}`);
  }
  for (let i = 0; i < gameState.walls.length; i += 1) {
    set.add(`${gameState.walls[i].x},${gameState.walls[i].y}`);
  }
  return set;
}

/**
 * Updates game state each frame using a controlled tick accumulator.
 */
function updateGame(now) {
  // Update visual particles and floating text regardless of tick rate
  updateVisualEffects();

  if (gameState.status !== 'PLAYING') {
    return;
  }

  const delta = now - gameState.lastFrameTime;
  gameState.lastFrameTime = now;

  // Clamp delta to avoid huge jumps when switching tabs
  gameState.moveAccumulator += Math.min(delta, 250);

  while (
    gameState.moveAccumulator >= gameState.tickInterval &&
    gameState.status === 'PLAYING'
  ) {
    gameState.moveAccumulator -= gameState.tickInterval;
    moveWorm();
  }
}

/**
 * Renders the grid arena, walls, pulsing food ball, worm segments, and effects.
 */
function drawGame(now) {
  const width = dom.canvas.width;
  const height = dom.canvas.height;
  const cellSize = width / GRID_SIZE;

  // 1. Arena background
  ctx.fillStyle = '#0a101a';
  ctx.fillRect(0, 0, width, height);

  // 2. Subtle grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < GRID_SIZE; i += 1) {
    const pos = Math.round(i * cellSize) + 0.5;
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, height);
    ctx.moveTo(0, pos);
    ctx.lineTo(width, pos);
  }
  ctx.stroke();

  // 3. Draw Walls with spawn pop-in animation
  for (let i = 0; i < gameState.walls.length; i += 1) {
    const wall = gameState.walls[i];
    const age = Math.max(0, now - wall.createdAt);
    const spawnScale = age < 260 ? 0.45 + 0.55 * easeOutBack(age / 260) : 1;

    const cx = wall.x * cellSize + cellSize / 2;
    const cy = wall.y * cellSize + cellSize / 2;
    const pad = 2.5;
    const size = (cellSize - pad * 2) * spawnScale;

    ctx.save();
    ctx.translate(cx, cy);

    // Glow ring on newly spawned wall
    if (age < 420) {
      const alpha = 1 - age / 420;
      ctx.strokeStyle = `rgba(255, 115, 36, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(-cellSize * 0.55, -cellSize * 0.55, cellSize * 1.1, cellSize * 1.1);
    }

    // Wall block
    const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#ff8533');
    grad.addColorStop(1, '#dc2626');
    ctx.fillStyle = grad;
    roundRect(ctx, -size / 2, -size / 2, size, size, 5);
    ctx.fill();

    // Inner hazard bevel stripe
    ctx.strokeStyle = 'rgba(10, 16, 26, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-size * 0.28, size * 0.28);
    ctx.lineTo(size * 0.28, -size * 0.28);
    ctx.stroke();

    ctx.restore();
  }

  // 4. Draw Pulsing Food Ball
  if (gameState.food) {
    const fx = gameState.food.x * cellSize + cellSize / 2;
    const fy = gameState.food.y * cellSize + cellSize / 2;
    const pulse = 1 + Math.sin(now * 0.007) * 0.1;
    const radius = cellSize * 0.34 * pulse;

    ctx.save();
    ctx.shadowColor = 'rgba(255, 59, 92, 0.8)';
    ctx.shadowBlur = 16;

    const foodGrad = ctx.createRadialGradient(
      fx - radius * 0.28,
      fy - radius * 0.28,
      radius * 0.15,
      fx,
      fy,
      radius
    );
    foodGrad.addColorStop(0, '#ff8fa3');
    foodGrad.addColorStop(0.55, '#ff3b5c');
    foodGrad.addColorStop(1, '#be123c');

    ctx.fillStyle = foodGrad;
    ctx.beginPath();
    ctx.arc(fx, fy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Draw Worm Segments (FRONT = oldest tail -> REAR = newest head)
  const segments = wormQueue.toArray();
  const total = segments.length;

  for (let i = 0; i < total; i += 1) {
    const seg = segments[i];
    const isHead = i === total - 1;
    const isTail = i === 0;
    const ratio = total > 1 ? i / (total - 1) : 1;

    const px = seg.x * cellSize;
    const py = seg.y * cellSize;
    const inset = isHead ? 2 : isTail ? 4.5 : 3;
    const size = cellSize - inset * 2;

    ctx.save();
    if (isHead) {
      ctx.shadowColor = 'rgba(34, 255, 102, 0.72)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#34ff77';
    } else {
      // Smooth neon-green gradient from tail (darker emerald) to head (bright lime-green)
      const g = Math.round(145 + ratio * 105);
      const b = Math.round(65 + ratio * 35);
      ctx.fillStyle = `rgb(24, ${g}, ${b})`;
    }

    roundRect(ctx, px + inset, py + inset, size, size, isHead ? 7 : 5);
    ctx.fill();

    // Subtle FRONT tag marker on oldest segment when worm has >= 2 segments
    if (isTail && !isHead) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.beginPath();
      ctx.arc(px + cellSize / 2, py + cellSize / 2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw directional eyes on the head (REAR)
    if (isHead) {
      drawWormEyes(px, py, cellSize, gameState.direction);
    }

    ctx.restore();
  }

  // 6. Draw Particles
  for (let i = 0; i < gameState.particles.length; i += 1) {
    const p = gameState.particles[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x * cellSize, p.y * cellSize, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 7. Draw Floating Feedback Labels
  for (let i = 0; i < gameState.floatingNotices.length; i += 1) {
    const notice = gameState.floatingNotices[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, notice.life);
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = notice.color;
    ctx.fillText(notice.text, notice.x * cellSize, notice.y * cellSize);
    ctx.restore();
  }
}

function drawWormEyes(px, py, cellSize, dir) {
  const cx = px + cellSize / 2;
  const cy = py + cellSize / 2;
  const forwardOffset = cellSize * 0.16;
  const sideOffset = cellSize * 0.18;

  let eye1;
  let eye2;

  if (dir.x === 1) {
    eye1 = { x: cx + forwardOffset, y: cy - sideOffset };
    eye2 = { x: cx + forwardOffset, y: cy + sideOffset };
  } else if (dir.x === -1) {
    eye1 = { x: cx - forwardOffset, y: cy - sideOffset };
    eye2 = { x: cx - forwardOffset, y: cy + sideOffset };
  } else if (dir.y === -1) {
    eye1 = { x: cx - sideOffset, y: cy - forwardOffset };
    eye2 = { x: cx + sideOffset, y: cy - forwardOffset };
  } else {
    eye1 = { x: cx - sideOffset, y: cy + forwardOffset };
    eye2 = { x: cx + sideOffset, y: cy + forwardOffset };
  }

  ctx.fillStyle = '#05130a';
  ctx.beginPath();
  ctx.arc(eye1.x, eye1.y, 2.5, 0, Math.PI * 2);
  ctx.arc(eye2.x, eye2.y, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Updates the live DSA BODY QUEUE panel with real Queue elements,
 * FRONT & REAR markers, operation counters, and latest operation details.
 */
function updateQueueVisualization() {
  const segments = wormQueue.toArray();
  dom.queueLength.textContent = String(segments.length);
  dom.enqueueCount.textContent = String(gameState.enqueueCount);
  dom.dequeueCount.textContent = String(gameState.dequeueCount);

  // Latest operation banner
  const op = gameState.latestOperation;
  dom.latestOpTitle.textContent = op.title;
  dom.latestOpDesc.textContent = op.desc;
  dom.operationBanner.className = 'operation-banner';
  if (op.tone === 'food') dom.operationBanner.classList.add('op-food');
  if (op.tone === 'wall') dom.operationBanner.classList.add('op-wall');
  if (op.tone === 'empty') dom.operationBanner.classList.add('op-empty');

  // Render every live segment in Queue order: FRONT (0) -> REAR (n - 1)
  dom.queueList.innerHTML = '';

  if (segments.length === 0) {
    const emptyEl = document.createElement('div');
    emptyEl.className = 'queue-empty-msg';
    emptyEl.textContent = 'Queue Empty [ ] — No segments remaining';
    dom.queueList.appendChild(emptyEl);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const isFront = i === 0;
    const isRear = i === segments.length - 1;

    const row = document.createElement('div');
    row.className = 'queue-item';
    if (isFront) row.classList.add('is-front');
    if (isRear) row.classList.add('is-rear');

    const roleSpan = document.createElement('span');
    roleSpan.className = 'q-item-role';
    if (isFront && isRear) {
      roleSpan.textContent = `[0] FRONT & REAR (HEAD)`;
    } else if (isFront) {
      roleSpan.textContent = `[${i}] FRONT (TAIL)`;
    } else if (isRear) {
      roleSpan.textContent = `[${i}] REAR (HEAD)`;
    } else {
      roleSpan.textContent = `[${i}] BODY`;
    }

    const coordSpan = document.createElement('span');
    coordSpan.className = 'q-item-coords';
    coordSpan.textContent = `(${seg.x}, ${seg.y})`;

    row.appendChild(roleSpan);
    row.appendChild(coordSpan);
    fragment.appendChild(row);
  }

  dom.queueList.appendChild(fragment);
  // Keep newest REAR element visible smoothly when list grows
  dom.queueList.scrollTop = dom.queueList.scrollHeight;
}

/**
 * Ends the game when the worm's Queue becomes empty, stops movement & timers,
 * saves Best Score if beaten, and shows the Game Over screen.
 */
function gameOver() {
  stopAllTimers();
  gameState.status = 'GAME_OVER';
  dom.gameStateLabel.textContent = 'Game Over';
  playSoundEffect('gameover');

  let isNewBest = false;
  if (gameState.score > gameState.bestScore) {
    saveBestScore(gameState.score);
    isNewBest = true;
  } else if (gameState.score === gameState.bestScore && gameState.score > 0) {
    isNewBest = true;
  }

  dom.goTime.textContent = formatTime(gameState.elapsedSeconds);
  dom.goFood.textContent = String(gameState.foodCount);
  dom.goScore.textContent = String(gameState.score);
  dom.goMaxLength.textContent = String(gameState.maxLength);
  dom.goBestScore.textContent = String(gameState.bestScore);

  if (isNewBest) {
    dom.newBestBanner.classList.remove('hidden');
  } else {
    dom.newBestBanner.classList.add('hidden');
  }

  dom.gameOverScreen.classList.remove('hidden');
}

// ============================================================================
// 8. VISUAL EFFECTS & UI HELPERS
// ============================================================================
function updateStatsUI() {
  dom.statTime.textContent = formatTime(gameState.elapsedSeconds);
  dom.statFood.textContent = String(gameState.foodCount);
  dom.statLength.textContent = String(wormQueue.size());
  dom.statScore.textContent = String(gameState.score);
  dom.statBestScore.textContent = String(gameState.bestScore);
  dom.wallCount.textContent = String(gameState.walls.length);
}

function triggerWallHitEffect(head, removedSegment) {
  dom.arenaFrame.classList.remove('wall-hit-shake');
  void dom.arenaFrame.offsetWidth;
  dom.arenaFrame.classList.add('wall-hit-shake');

  if (removedSegment) {
    spawnParticles(removedSegment.x, removedSegment.y, '#fbbf24', 10);
  }
  if (head) {
    spawnFloatingNotice(head.x + 0.5, head.y, '-1 TAIL (DEQUEUE)', '#ff7324');
  }
}

function spawnParticles(gridX, gridY, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const speed = 0.03 + Math.random() * 0.06;
    gameState.particles.push({
      x: gridX + 0.5,
      y: gridY + 0.5,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 2 + Math.random() * 2.5,
      color,
      life: 1,
    });
  }
}

function spawnFloatingNotice(gridX, gridY, text, color) {
  const clampedX = Math.max(2.5, Math.min(GRID_SIZE - 2.5, gridX));
  const clampedY = Math.max(1.5, gridY);
  gameState.floatingNotices.push({
    x: clampedX,
    y: clampedY,
    text,
    color,
    life: 1,
  });
}

function updateVisualEffects() {
  for (let i = gameState.particles.length - 1; i >= 0; i -= 1) {
    const p = gameState.particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life -= 0.045;
    if (p.life <= 0) {
      gameState.particles.splice(i, 1);
    }
  }

  for (let i = gameState.floatingNotices.length - 1; i >= 0; i -= 1) {
    const n = gameState.floatingNotices[i];
    n.y -= 0.03;
    n.life -= 0.025;
    if (n.life <= 0) {
      gameState.floatingNotices.splice(i, 1);
    }
  }
}

function roundRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// ============================================================================
// 9. INPUT HANDLING (KEYBOARD + MOBILE D-PAD)
// ============================================================================
function queueDirection(dirKey) {
  if (gameState.status !== 'PLAYING' && gameState.status !== 'COUNTDOWN') {
    return;
  }

  const nextDir = DIRECTIONS[dirKey];
  if (!nextDir) return;

  const lastScheduled =
    gameState.directionQueue.length > 0
      ? gameState.directionQueue[gameState.directionQueue.length - 1]
      : gameState.direction;

  // Ignore duplicate direction
  if (nextDir.x === lastScheduled.x && nextDir.y === lastScheduled.y) {
    return;
  }

  // Prevent immediate 180-degree reversal when worm has more than 1 segment
  if (
    wormQueue.size() > 1 &&
    nextDir.x === -lastScheduled.x &&
    nextDir.y === -lastScheduled.y
  ) {
    return;
  }

  if (gameState.directionQueue.length < 2) {
    gameState.directionQueue.push(nextDir);
  }
}

function handleKeyDown(event) {
  const key = event.key;
  const lower = key.toLowerCase();

  let dirKey = null;
  if (key === 'ArrowUp' || lower === 'w') dirKey = 'UP';
  else if (key === 'ArrowDown' || lower === 's') dirKey = 'DOWN';
  else if (key === 'ArrowLeft' || lower === 'a') dirKey = 'LEFT';
  else if (key === 'ArrowRight' || lower === 'd') dirKey = 'RIGHT';

  if (dirKey) {
    if (gameState.screen === 'game') {
      event.preventDefault();
      queueDirection(dirKey);
    }
    return;
  }

  if (key === ' ' && gameState.screen === 'game') {
    if (gameState.status === 'PLAYING' || gameState.status === 'PAUSED') {
      event.preventDefault();
      pauseGame();
    }
  }
}

// ============================================================================
// 10. HOME SCREEN LIVE MINI-ANIMATION
// ============================================================================
const homePreview = {
  cols: 15,
  rows: 11,
  worm: [
    { x: 2, y: 5 },
    { x: 3, y: 5 },
    { x: 4, y: 5 },
    { x: 5, y: 5 },
    { x: 6, y: 5 },
  ],
  walls: [
    { x: 4, y: 2 },
    { x: 10, y: 3 },
    { x: 7, y: 8 },
    { x: 11, y: 7 },
  ],
  food: { x: 11, y: 4 },
  lastTick: 0,
};

function drawHomePreview(now) {
  const canvas = dom.homePreviewCanvas;
  if (!canvas || gameState.screen !== 'home') return;
  const pCtx = canvas.getContext('2d');
  const cellW = canvas.width / homePreview.cols;
  const cellH = canvas.height / homePreview.rows;

  // Step preview worm every 190ms
  if (now - homePreview.lastTick > 190) {
    homePreview.lastTick = now;
    stepHomePreviewWorm();
  }

  pCtx.fillStyle = '#0a101a';
  pCtx.fillRect(0, 0, canvas.width, canvas.height);

  // Grid
  pCtx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  pCtx.lineWidth = 1;
  pCtx.beginPath();
  for (let x = 1; x < homePreview.cols; x += 1) {
    const px = Math.round(x * cellW) + 0.5;
    pCtx.moveTo(px, 0);
    pCtx.lineTo(px, canvas.height);
  }
  for (let y = 1; y < homePreview.rows; y += 1) {
    const py = Math.round(y * cellH) + 0.5;
    pCtx.moveTo(0, py);
    pCtx.lineTo(canvas.width, py);
  }
  pCtx.stroke();

  // Walls
  for (let i = 0; i < homePreview.walls.length; i += 1) {
    const w = homePreview.walls[i];
    pCtx.fillStyle = '#ff7324';
    roundRect(pCtx, w.x * cellW + 3, w.y * cellH + 3, cellW - 6, cellH - 6, 4);
    pCtx.fill();
  }

  // Food
  const pulse = 1 + Math.sin(now * 0.006) * 0.1;
  pCtx.save();
  pCtx.shadowColor = 'rgba(255, 59, 92, 0.8)';
  pCtx.shadowBlur = 12;
  pCtx.fillStyle = '#ff3b5c';
  pCtx.beginPath();
  pCtx.arc(
    (homePreview.food.x + 0.5) * cellW,
    (homePreview.food.y + 0.5) * cellH,
    Math.min(cellW, cellH) * 0.32 * pulse,
    0,
    Math.PI * 2
  );
  pCtx.fill();
  pCtx.restore();

  // Worm
  const len = homePreview.worm.length;
  for (let i = 0; i < len; i += 1) {
    const seg = homePreview.worm[i];
    const isHead = i === len - 1;
    pCtx.fillStyle = isHead ? '#34ff77' : '#18b858';
    roundRect(pCtx, seg.x * cellW + 2.5, seg.y * cellH + 2.5, cellW - 5, cellH - 5, isHead ? 6 : 4);
    pCtx.fill();
  }
}

function stepHomePreviewWorm() {
  const head = homePreview.worm[homePreview.worm.length - 1];
  const candidates = [DIRECTIONS.UP, DIRECTIONS.RIGHT, DIRECTIONS.DOWN, DIRECTIONS.LEFT];

  const validMoves = candidates
    .map((d) => ({ x: head.x + d.x, y: head.y + d.y }))
    .filter((pos) => {
      if (pos.x < 0 || pos.x >= homePreview.cols || pos.y < 0 || pos.y >= homePreview.rows) {
        return false;
      }
      if (homePreview.walls.some((w) => w.x === pos.x && w.y === pos.y)) {
        return false;
      }
      return !homePreview.worm.slice(1).some((s) => s.x === pos.x && s.y === pos.y);
    });

  if (validMoves.length === 0) return;

  // Greedy step toward food
  validMoves.sort((a, b) => {
    const distA = Math.abs(a.x - homePreview.food.x) + Math.abs(a.y - homePreview.food.y);
    const distB = Math.abs(b.x - homePreview.food.x) + Math.abs(b.y - homePreview.food.y);
    return distA - distB;
  });

  const next = validMoves[0];
  homePreview.worm.push(next);

  if (next.x === homePreview.food.x && next.y === homePreview.food.y) {
    // Respawn preview food without growing unboundedly
    homePreview.worm.shift();
    let nx;
    let ny;
    let safety = 0;
    do {
      nx = Math.floor(Math.random() * homePreview.cols);
      ny = Math.floor(Math.random() * homePreview.rows);
      safety += 1;
    } while (
      safety < 40 &&
      (homePreview.worm.some((s) => s.x === nx && s.y === ny) ||
        homePreview.walls.some((w) => w.x === nx && w.y === ny))
    );
    homePreview.food = { x: nx, y: ny };
  } else {
    homePreview.worm.shift();
  }
}

// ============================================================================
// 11. MAIN REQUESTANIMATIONFRAME RENDER LOOP
// ============================================================================
function renderLoop(now) {
  if (gameState.screen === 'home') {
    drawHomePreview(now);
  } else if (gameState.screen === 'game') {
    updateGame(now);
    drawGame(now);
  }

  gameState.animationFrameId = requestAnimationFrame(renderLoop);
}

// ============================================================================
// 12. EVENT LISTENERS & INITIALIZATION
// ============================================================================
function bindEvents() {
  // Navigation & Screen Buttons
  document.getElementById('brand-home-btn').addEventListener('click', () => showScreen('home'));
  document.getElementById('header-play-btn').addEventListener('click', startGame);
  document.getElementById('home-play-btn').addEventListener('click', startGame);
  document.getElementById('home-how-to-play-btn').addEventListener('click', () => showScreen('how-to-play'));
  document.getElementById('home-about-btn').addEventListener('click', () => showScreen('about'));

  document.getElementById('howto-play-btn').addEventListener('click', startGame);
  document.getElementById('howto-home-btn').addEventListener('click', () => showScreen('home'));
  document.getElementById('about-play-btn').addEventListener('click', startGame);
  document.getElementById('about-home-btn').addEventListener('click', () => showScreen('home'));

  dom.navLinks.forEach((btn) => {
    btn.addEventListener('click', () => {
      showScreen(btn.dataset.screen);
    });
  });

  // Game Controls
  dom.pauseResumeBtn.addEventListener('click', pauseGame);
  dom.overlayResumeBtn.addEventListener('click', pauseGame);
  dom.restartBtn.addEventListener('click', restartGame);
  dom.overlayRestartBtn.addEventListener('click', restartGame);
  dom.gameHomeBtn.addEventListener('click', () => showScreen('home'));

  dom.gameoverPlayAgainBtn.addEventListener('click', restartGame);
  dom.gameoverHomeBtn.addEventListener('click', () => showScreen('home'));

  // Sound toggle
  dom.soundToggleBtn.addEventListener('click', () => {
    gameState.soundEnabled = !gameState.soundEnabled;
    dom.soundToggleBtn.textContent = gameState.soundEnabled ? 'Sound: On' : 'Sound: Off';
    dom.soundToggleBtn.setAttribute('aria-pressed', String(gameState.soundEnabled));
  });

  // Speed selector
  dom.speedButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const speed = btn.dataset.speed;
      if (!SPEED_INTERVALS[speed]) return;
      gameState.speedKey = speed;
      gameState.tickInterval = SPEED_INTERVALS[speed];
      dom.speedButtons.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  // Mobile D-pad controls (work cleanly alongside keyboard controls)
  dom.dpadButtons.forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      queueDirection(btn.dataset.dir);
    });
  });

  // Keyboard controls
  window.addEventListener('keydown', handleKeyDown);
}

function bootstrap() {
  loadBestScore();
  bindEvents();
  initializeGame();
  showScreen('home');

  if (gameState.animationFrameId !== null) {
    cancelAnimationFrame(gameState.animationFrameId);
  }
  gameState.animationFrameId = requestAnimationFrame(renderLoop);
}

document.addEventListener('DOMContentLoaded', bootstrap);
