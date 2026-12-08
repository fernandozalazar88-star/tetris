/* ============================================================
   Tetris — lógica del juego
   JavaScript puro. Sin librerías, sin imágenes, sin red.
   ============================================================ */

(function () {
  'use strict';

  /* ----------------------- constantes ----------------------- */

  var COLS = 10;
  var ROWS = 22;

  var LOCK_DELAY = 500;        // ms para poder ajustar la pieza antes de fijarla
  var MAX_LOCK_RESETS = 15;
  var DAS_DELAY = 160;         // ms antes de que el movimiento se repita
  var ARR = 45;                // ms entre repeticiones
  var CLEAR_TIME = 140;        // duración del destello al borrar líneas

  var LINE_SCORES = [0, 100, 300, 500, 800];

  // ms por fila según el nivel
  var GRAVITY = [
    700, 600, 500, 420, 350, 290, 240, 190, 150, 120,
    100, 90, 80, 70, 60, 50, 45, 40, 35, 30
  ];

  var TYPES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

  // Formas en su estado inicial (rotación 0), tal como las define el SRS.
  var SHAPES = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
    O: [[1, 1], [1, 1]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]]
  };

  var COLORS = {
    I: '#22d3ee',
    J: '#3b82f6',
    L: '#f59e0b',
    O: '#facc15',
    S: '#22c55e',
    T: '#a855f7',
    Z: '#ef4444'
  };

  /* Tablas de patadas (wall kicks) del SRS.
     Ya convertidas a coordenadas de pantalla: "y" positiva = hacia abajo. */
  var KICKS_JLSTZ = {
    '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]]
  };

  var KICKS_I = {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]]
  };

  /* ----------------------- elementos ------------------------ */

  var el = {
    board: document.getElementById('board'),
    hold: document.getElementById('hold'),
    next: document.getElementById('next'),
    score: document.getElementById('score'),
    level: document.getElementById('level'),
    lines: document.getElementById('lines'),
    best: document.getElementById('best'),
    overlay: document.getElementById('overlay'),
    overlayText: document.getElementById('overlay-text'),
    overlayBtn: document.getElementById('overlay-btn'),
    mute: document.getElementById('mute'),
    pause: document.getElementById('pause'),
    touch: document.getElementById('touch'),
    game: document.querySelector('.game'),
    panel: document.querySelector('.panel')
  };

  /* ------------------------- estado ------------------------- */

  var board;
  var current;          // pieza en juego
  var queue = [];       // las siguientes piezas
  var bag = [];         // bolsa de 7
  var holdType = null;
  var holdUsed = false;

  var score = 0;
  var lines = 0;
  var level = 1;
  var combo = -1;

  var best = 0;
  try {
    best = parseInt(localStorage.getItem('tetris.best'), 10) || 0;
  } catch (e) {
    best = 0;
  }

  var state = 'menu';   // menu | playing | clearing | paused | over
  var prevState = 'playing';

  var dropInterval = GRAVITY[0];
  var gravityTimer = 0;
  var lockTimer = 0;
  var lockResets = 0;
  var softDrop = false;

  var clearingRows = null;
  var clearTimer = 0;

  // movimiento automático al mantener pulsado
  var heldLeft = false;
  var heldRight = false;
  var dir = 0;
  var dirTimer = 0;

  /* ---------------------- tablero / piezas ------------------ */

  function createBoard() {
    var rows = [];
    for (var y = 0; y < ROWS; y++) {
      rows.push(new Array(COLS).fill(null));
    }
    return rows;
  }

  function shuffleBag() {
    var b = TYPES.slice();
    for (var i = b.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = b[i];
      b[i] = b[j];
      b[j] = t;
    }
    return b;
  }

  function popBag() {
    if (!bag.length) bag = shuffleBag();
    return bag.pop();
  }

  function makePiece(type) {
    var matrix = SHAPES[type].map(function (row) { return row.slice(); });
    return {
      type: type,
      matrix: matrix,
      rot: 0,
      x: Math.floor((COLS - matrix[0].length) / 2),
      y: 0
    };
  }

  function rotateCW(m) {
    var n = m.length;
    var out = [];
    for (var i = 0; i < n; i++) {
      var row = [];
      for (var j = 0; j < n; j++) row.push(m[n - 1 - j][i]);
      out.push(row);
    }
    return out;
  }

  function rotateCCW(m) {
    var n = m.length;
    var out = [];
    for (var i = 0; i < n; i++) {
      var row = [];
      for (var j = 0; j < n; j++) row.push(m[j][n - 1 - i]);
      out.push(row);
    }
    return out;
  }

  function collides(matrix, px, py) {
    for (var y = 0; y < matrix.length; y++) {
      for (var x = 0; x < matrix[y].length; x++) {
        if (!matrix[y][x]) continue;
        var bx = px + x;
        var by = py + y;
        if (bx < 0 || bx >= COLS || by >= ROWS || by < 0) return true;
        if (board[by][bx]) return true;
      }
    }
    return false;
  }

  function isGrounded() {
    return !!current && collides(current.matrix, current.x, current.y + 1);
  }

  /* ------------------------ acciones ------------------------ */

  function resetLockOnAction() {
    if (state !== 'playing') return;
    if (isGrounded() && lockResets < MAX_LOCK_RESETS) {
      lockTimer = 0;
      lockResets++;
    }
  }

  function move(dx, playSound) {
    if (state !== 'playing' || !current) return false;
    if (collides(current.matrix, current.x + dx, current.y)) return false;
    current.x += dx;
    resetLockOnAction();
    if (playSound) sfx('move');
    return true;
  }

  function step() {
    if (!current) return false;
    if (collides(current.matrix, current.x, current.y + 1)) return false;
    current.y++;
    return true;
  }

  function ghostRow() {
    if (!current) return 0;
    var gy = current.y;
    var guard = 0;
    while (!collides(current.matrix, current.x, gy + 1) && guard++ < ROWS + 4) gy++;
    return gy;
  }

  function rotate(dirSign) {
    if (state !== 'playing' || !current) return false;

    var p = current;
    var from = p.rot;
    var to = (from + (dirSign > 0 ? 1 : 3)) % 4;
    var matrix = dirSign > 0 ? rotateCW(p.matrix) : rotateCCW(p.matrix);

    var kicks;
    if (p.type === 'O') {
      kicks = [[0, 0]];
    } else {
      var table = p.type === 'I' ? KICKS_I : KICKS_JLSTZ;
      kicks = table[from + '>' + to] || [[0, 0]];
    }

    for (var i = 0; i < kicks.length; i++) {
      var dx = kicks[i][0];
      var dy = kicks[i][1];
      if (!collides(matrix, p.x + dx, p.y + dy)) {
        p.matrix = matrix;
        p.rot = to;
        p.x += dx;
        p.y += dy;
        resetLockOnAction();
        sfx('rotate');
        return true;
      }
    }
    return false;
  }

  function hardDrop() {
    if (state !== 'playing' || !current) return;
    var cells = 0;
    while (!collides(current.matrix, current.x, current.y + 1)) {
      current.y++;
      cells++;
    }
    score += cells * 2;
    updateHUD();
    sfx('drop');
    lockPiece();
  }

  function doHold() {
    if (state !== 'playing' || !current || holdUsed) return;

    var type = current.type;

    if (holdType === null) {
      holdType = type;
      current = null;
      spawnNext();
    } else {
      var swap = holdType;
      holdType = type;
      current = makePiece(swap);
      gravityTimer = 0;
      lockTimer = 0;
      lockResets = 0;
      if (collides(current.matrix, current.x, current.y)) gameOver();
    }

    holdUsed = true;   // spawnNext() lo pone a false, por eso se asigna al final
    sfx('hold');
  }

  /* ------------------------- ciclo -------------------------- */

  function spawnNext() {
    if (!queue.length) queue.push(popBag());
    current = makePiece(queue.shift());
    while (queue.length < 5) queue.push(popBag());

    holdUsed = false;
    gravityTimer = 0;
    lockTimer = 0;
    lockResets = 0;

    if (collides(current.matrix, current.x, current.y)) {
      gameOver();
    }
  }

  function lockPiece() {
    if (!current) return;

    var m = current.matrix;
    for (var y = 0; y < m.length; y++) {
      for (var x = 0; x < m[y].length; x++) {
        if (!m[y][x]) continue;
        var by = current.y + y;
        var bx = current.x + x;
        if (by >= 0 && by < ROWS && bx >= 0 && bx < COLS) {
          board[by][bx] = current.type;
        }
      }
    }

    var full = [];
    for (var r = 0; r < ROWS; r++) {
      var completo = true;
      for (var c = 0; c < COLS; c++) {
        if (!board[r][c]) { completo = false; break; }
      }
      if (completo) full.push(r);
    }

    current = null;
    sfx('lock');

    if (full.length) {
      clearingRows = full;
      clearTimer = CLEAR_TIME;
      state = 'clearing';
      sfx('clear', full.length);
    } else {
      combo = -1;
      spawnNext();
    }
  }

  function finishClear() {
    var rows = clearingRows || [];

    board = board.filter(function (_, i) { return rows.indexOf(i) === -1; });
    while (board.length < ROWS) board.unshift(new Array(COLS).fill(null));

    var n = rows.length;
    score += LINE_SCORES[n] * level;
    lines += n;
    combo += 1;
    if (combo > 0) score += 50 * combo * level;

    var nuevoNivel = Math.floor(lines / 10) + 1;
    if (nuevoNivel !== level) {
      level = nuevoNivel;
      dropInterval = GRAVITY[Math.min(level - 1, GRAVITY.length - 1)];
    }

    clearingRows = null;
    state = 'playing';
    updateHUD();
    spawnNext();
  }

  function gameOver() {
    state = 'over';
    current = null;

    if (score > best) {
      best = score;
      try { localStorage.setItem('tetris.best', String(best)); } catch (e) { /* sin almacenamiento */ }
    }

    updateHUD();
    showOverlay(
      'Fin del juego',
      score + ' puntos · ' + lines + ' líneas · nivel ' + level,
      'Jugar otra vez',
      'start'
    );
    sfx('over');
  }

  function update(dt) {
    if (state === 'clearing') {
      clearTimer -= dt;
      if (clearTimer <= 0) finishClear();
      return;
    }

    if (state !== 'playing') return;

    // auto-repetición del movimiento lateral
    if (dir !== 0) {
      dirTimer -= dt;
      var guard = 0;
      while (dirTimer <= 0 && guard++ < 6) {
        if (move(dir, false)) dirTimer += ARR;
        else dirTimer = ARR;
        if (state !== 'playing') return;
      }
    }

    // gravedad
    var interval = softDrop ? Math.min(dropInterval, 45) : dropInterval;
    gravityTimer += dt;
    var pasos = 0;
    while (gravityTimer >= interval && pasos++ < 24) {
      gravityTimer -= interval;
      if (step()) {
        if (softDrop) {
          score += 1;
          updateHUD();
        }
      } else {
        gravityTimer = 0;
        break;
      }
    }

    // retardo de bloqueo
    if (isGrounded()) {
      lockTimer += dt;
      if (lockTimer >= LOCK_DELAY) lockPiece();
    } else {
      lockTimer = 0;
      lockResets = 0;
    }
  }

  /* ------------------------ partida ------------------------- */

  function startGame() {
    board = createBoard();
    bag = [];
    queue = [];
    for (var i = 0; i < 5; i++) queue.push(popBag());

    current = null;
    holdType = null;
    holdUsed = false;

    score = 0;
    lines = 0;
    level = 1;
    combo = -1;

    dropInterval = GRAVITY[0];
    gravityTimer = 0;
    lockTimer = 0;
    lockResets = 0;
    softDrop = false;
    clearingRows = null;
    clearTimer = 0;

    heldLeft = false;
    heldRight = false;
    dir = 0;
    dirTimer = 0;

    updateHUD();
    updatePauseIcon();

    // spawnNext() puede terminar la partida si el tablero está lleno
    state = 'playing';
    spawnNext();

    if (state !== 'over') hideOverlay();

    lastTime = performance.now();
  }

  function togglePause() {
    if (state === 'playing' || state === 'clearing') {
      prevState = state;
      state = 'paused';
      heldLeft = false;
      heldRight = false;
      dir = 0;
      softDrop = false;
      showOverlay('Pausa', 'La partida sigue donde la dejaste.', 'Continuar', 'resume');
    } else if (state === 'paused') {
      state = prevState === 'clearing' ? 'clearing' : 'playing';
      hideOverlay();
      lastTime = performance.now();
    }
    updatePauseIcon();
  }

  function updatePauseIcon() {
    if (!el.pause) return;
    el.pause.textContent = state === 'paused' ? '▶' : '⏸';
  }

  function showOverlay(title, text, btnLabel, action) {
    el.overlayText.textContent = text;
    el.overlayBtn.textContent = btnLabel;
    el.overlayBtn.dataset.action = action;
    var h1 = el.overlay.querySelector('h1');
    if (h1) h1.textContent = title;
    el.overlay.classList.add('show');
  }

  function hideOverlay() {
    el.overlay.classList.remove('show');
  }

  /* --------------------------- HUD -------------------------- */

  function updateHUD() {
    el.score.textContent = String(score);
    el.level.textContent = String(level);
    el.lines.textContent = String(lines);
    el.best.textContent = String(Math.max(best, score));
  }

  /* ------------------------- dibujado ----------------------- */

  function prep(canvas) {
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    if (!w || !h) return { ctx: null, w: 0, h: 0 };

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var bw = Math.round(w * dpr);
    var bh = Math.round(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawBlock(ctx, x, y, size, color, ghost) {
    var pad = Math.max(1, size * 0.05);
    var s = size - pad * 2;
    var r = size * 0.16;

    if (ghost) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = color;
      roundRect(ctx, x + pad, y + pad, s, s, r);
      ctx.fill();

      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.2, size * 0.055);
      roundRect(ctx, x + pad, y + pad, s, s, r);
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }

    // cuerpo
    ctx.fillStyle = color;
    roundRect(ctx, x + pad, y + pad, s, s, r);
    ctx.fill();

    // brillo superior
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    roundRect(ctx, x + pad * 2.4, y + pad * 2.4, s - pad * 4.8, s * 0.26, r * 0.6);
    ctx.fill();

    // sombra inferior
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    roundRect(ctx, x + pad * 2.4, y + size - pad * 2.4 - s * 0.2, s - pad * 4.8, s * 0.2, r * 0.5);
    ctx.fill();
  }

  function renderBoard() {
    var c = prep(el.board);
    if (!c.ctx) return;
    var ctx = c.ctx;
    var w = c.w;
    var h = c.h;
    var cell = w / COLS;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#080e1b';
    ctx.fillRect(0, 0, w, h);

    // rejilla
    ctx.strokeStyle = 'rgba(120, 160, 220, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = 1; gx < COLS; gx++) {
      var px = Math.round(gx * cell) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
    }
    for (var gy = 1; gy < ROWS; gy++) {
      var py = Math.round(gy * cell) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
    }
    ctx.stroke();

    // piezas fijadas
    for (var y = 0; y < ROWS; y++) {
      var row = board[y];
      for (var x = 0; x < COLS; x++) {
        var t = row[x];
        if (t) drawBlock(ctx, x * cell, y * cell, cell, COLORS[t], false);
      }
    }

    // destello de líneas completas
    if (clearingRows) {
      var k = Math.max(0, clearTimer / CLEAR_TIME);
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.25 + 0.6 * (1 - k)).toFixed(3) + ')';
      for (var i = 0; i < clearingRows.length; i++) {
        ctx.fillRect(0, clearingRows[i] * cell, w, cell);
      }
    }

    // fantasma + pieza activa
    if (current) {
      var m = current.matrix;
      var gy2 = ghostRow();

      if (gy2 !== current.y) {
        for (var yy = 0; yy < m.length; yy++) {
          for (var xx = 0; xx < m[yy].length; xx++) {
            if (!m[yy][xx]) continue;
            drawBlock(ctx, (current.x + xx) * cell, (gy2 + yy) * cell, cell, COLORS[current.type], true);
          }
        }
      }

      for (var y2 = 0; y2 < m.length; y2++) {
        for (var x2 = 0; x2 < m[y2].length; x2++) {
          if (!m[y2][x2]) continue;
          drawBlock(ctx, (current.x + x2) * cell, (current.y + y2) * cell, cell, COLORS[current.type], false);
        }
      }
    }
  }

  function drawPieceInBox(ctx, type, ox, oy, w, h, alpha) {
    var shape = SHAPES[type];

    var minX = 99, maxX = -1, minY = 99, maxY = -1;
    for (var y = 0; y < shape.length; y++) {
      for (var x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) return;

    var pw = maxX - minX + 1;
    var ph = maxY - minY + 1;

    var cell = Math.min(w / 4.6, h / 2.9);
    var dx = ox + (w - pw * cell) / 2 - minX * cell;
    var dy = oy + (h - ph * cell) / 2 - minY * cell;

    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    for (var yy = 0; yy < shape.length; yy++) {
      for (var xx = 0; xx < shape[yy].length; xx++) {
        if (!shape[yy][xx]) continue;
        drawBlock(ctx, dx + xx * cell, dy + yy * cell, cell, COLORS[type], false);
      }
    }
    ctx.globalAlpha = 1;
  }

  function renderHold() {
    var c = prep(el.hold);
    if (!c.ctx) return;
    c.ctx.clearRect(0, 0, c.w, c.h);
    if (holdType) {
      drawPieceInBox(c.ctx, holdType, 0, 0, c.w, c.h, holdUsed ? 0.32 : 1);
    }
  }

  function renderNext() {
    var c = prep(el.next);
    if (!c.ctx) return;
    var ctx = c.ctx;
    var w = c.w;
    var h = c.h;

    ctx.clearRect(0, 0, w, h);

    var count = Math.max(3, Math.min(5, Math.floor(h / 74)));
    var slot = h / count;

    for (var i = 0; i < count; i++) {
      var type = queue[i];
      if (!type) break;
      if (i > 0) {
        ctx.strokeStyle = 'rgba(120, 160, 220, 0.10)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(2, Math.round(i * slot) + 0.5);
        ctx.lineTo(w - 2, Math.round(i * slot) + 0.5);
        ctx.stroke();
      }
      drawPieceInBox(ctx, type, 0, i * slot, w, slot, i === 0 ? 1 : 0.7);
    }
  }

  function render() {
    renderBoard();
    renderHold();
    renderNext();
  }

  /* ---------------------- sonido (WebAudio) ----------------- */

  var audioCtx = null;
  var muted = false;
  try {
    muted = localStorage.getItem('tetris.muted') === '1';
  } catch (e) {
    muted = false;
  }

  function ensureAudio() {
    if (muted) return null;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended' && audioCtx.resume) audioCtx.resume();
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function tone(freq, dur, type, vol) {
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(vol || 0.04, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (e) { /* el sonido nunca debe romper el juego */ }
  }

  function sfx(name, n) {
    if (muted) return;
    switch (name) {
      case 'move': tone(180, 0.03, 'square', 0.025); break;
      case 'rotate': tone(330, 0.045, 'square', 0.025); break;
      case 'lock': tone(120, 0.06, 'triangle', 0.05); break;
      case 'drop': tone(90, 0.08, 'triangle', 0.06); break;
      case 'hold': tone(430, 0.05, 'sine', 0.04); break;
      case 'clear':
        tone(520, 0.09, 'square', 0.045);
        setTimeout(function () { tone(680 + (n || 1) * 60, 0.1, 'square', 0.045); }, 70);
        break;
      case 'over':
        tone(300, 0.18, 'sawtooth', 0.05);
        setTimeout(function () { tone(170, 0.32, 'sawtooth', 0.05); }, 150);
        break;
      default: break;
    }
  }

  function updateMuteIcon() {
    el.mute.textContent = muted ? '🔇' : '🔊';
    el.mute.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar sonido');
  }

  /* ------------------------ tamaño -------------------------- */

  var lastW = 0;
  var lastH = 0;

  function layoutBoard() {
    if (!el.game || !el.panel) return;
    var g = el.game.getBoundingClientRect();
    var p = el.panel.getBoundingClientRect();
    var styles = window.getComputedStyle(el.game);
    var gap = parseFloat(styles.columnGap || styles.gap) || 12;

    var availW = Math.max(0, g.width - p.width - gap);
    var availH = Math.max(0, g.height);
    if (!availW || !availH) return;

    var cell = Math.floor(Math.min(availW / COLS, availH / ROWS));
    if (cell < 8) cell = 8;

    var w = cell * COLS;
    var h = cell * ROWS;

    if (w !== lastW || h !== lastH) {
      lastW = w;
      lastH = h;
      el.board.style.width = w + 'px';
      el.board.style.height = h + 'px';
      if (el.panel) el.panel.style.height = h + 'px';
    }
  }

  /* -------------------------- entrada ----------------------- */

  function pressDir(d) {
    if (state !== 'playing') return;
    if (d < 0) heldLeft = true; else heldRight = true;
    dir = d;
    dirTimer = DAS_DELAY;
    move(d, true);
  }

  function releaseDir(d) {
    if (d < 0) heldLeft = false; else heldRight = false;
    if (d === dir) {
      dir = heldLeft ? -1 : (heldRight ? 1 : 0);
      dirTimer = DAS_DELAY;
    }
  }

  function onKeyDown(e) {
    var code = e.code;

    if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' ||
        code === 'ArrowLeft' || code === 'ArrowRight') {
      e.preventDefault();
    }

    if (e.repeat) return;

    if (state === 'menu' || state === 'over') {
      if (code === 'Space' || code === 'Enter' || code === 'KeyR') {
        e.preventDefault();
        startGame();
      }
      return;
    }

    switch (code) {
      case 'ArrowLeft': pressDir(-1); break;
      case 'ArrowRight': pressDir(1); break;
      case 'ArrowDown': softDrop = true; break;
      case 'ArrowUp':
      case 'KeyX': rotate(1); break;
      case 'KeyZ':
      case 'ControlLeft':
      case 'ControlRight': rotate(-1); break;
      case 'Space': hardDrop(); break;
      case 'KeyC':
      case 'ShiftLeft':
      case 'ShiftRight': doHold(); break;
      case 'KeyP':
      case 'Escape': togglePause(); break;
      case 'KeyR': startGame(); break;
      default: break;
    }
  }

  function onKeyUp(e) {
    switch (e.code) {
      case 'ArrowLeft': releaseDir(-1); break;
      case 'ArrowRight': releaseDir(1); break;
      case 'ArrowDown': softDrop = false; break;
      default: break;
    }
  }

  function bindTouchControls() {
    var buttons = el.touch.querySelectorAll('button[data-key]');

    function start(e) {
      var btn = e.currentTarget;
      var key = btn.dataset.key;
      e.preventDefault();

      switch (key) {
        case 'left': pressDir(-1); break;
        case 'right': pressDir(1); break;
        case 'down': softDrop = true; break;
        case 'rotcw': rotate(1); break;
        case 'rotccw': rotate(-1); break;
        case 'drop': hardDrop(); break;
        case 'hold': doHold(); break;
        case 'pause': togglePause(); break;
        default: break;
      }
    }

    function end(e) {
      var key = e.currentTarget.dataset.key;
      if (key === 'left') releaseDir(-1);
      else if (key === 'right') releaseDir(1);
      else if (key === 'down') softDrop = false;
    }

    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      b.addEventListener('pointerdown', start);
      b.addEventListener('pointerup', end);
      b.addEventListener('pointercancel', end);
      b.addEventListener('pointerleave', end);
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
  }

  /* ----------------------- arranque ------------------------- */

  var lastTime = performance.now();

  function frame(now) {
    var dt = now - lastTime;
    if (dt < 0 || dt > 100) dt = 16;
    lastTime = now;

    update(dt);
    render();

    requestAnimationFrame(frame);
  }

  function init() {
    board = createBoard();
    queue = [];
    for (var i = 0; i < 5; i++) queue.push(popBag());

    updateHUD();
    updateMuteIcon();
    layoutBoard();
    bindTouchControls();

    el.overlayBtn.addEventListener('click', function () {
      var action = el.overlayBtn.dataset.action;
      el.overlayBtn.blur();
      if (action === 'resume') {
        togglePause();
      } else {
        startGame();
      }
    });

    el.mute.addEventListener('click', function () {
      muted = !muted;
      try { localStorage.setItem('tetris.muted', muted ? '1' : '0'); } catch (e) { /* nada */ }
      updateMuteIcon();
      if (!muted) sfx('hold');
    });

    el.pause.addEventListener('click', function () {
      el.pause.blur();
      togglePause();
    });

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    window.addEventListener('resize', layoutBoard);
    window.addEventListener('orientationchange', function () {
      setTimeout(layoutBoard, 250);
    });

    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { layoutBoard(); });
      ro.observe(el.game);
      if (el.panel) ro.observe(el.panel);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && (state === 'playing' || state === 'clearing')) {
        togglePause();
      }
    });

    // Al cambiar de tamaño, recalcular el canvas después del layout.
    setTimeout(layoutBoard, 60);

    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
