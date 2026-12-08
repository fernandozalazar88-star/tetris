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
    lbl1: document.getElementById('lbl-1'),
    lbl2: document.getElementById('lbl-2'),
    lbl3: document.getElementById('lbl-3'),
    lbl4: document.getElementById('lbl-4'),
    val1: document.getElementById('val-1'),
    val2: document.getElementById('val-2'),
    val3: document.getElementById('val-3'),
    val4: document.getElementById('val-4'),
    overlay: document.getElementById('overlay'),
    overlayTitle: document.getElementById('overlay-title'),
    overlayText: document.getElementById('overlay-text'),
    overlayBtn: document.getElementById('overlay-btn'),
    hud: document.querySelector('.hud'),
    modes: document.getElementById('modes'),
    mute: document.getElementById('mute'),
    music: document.getElementById('music'),
    pause: document.getElementById('pause'),
    pauseTouch: document.querySelector('.touch button[data-key="pause"]'),
    touch: document.getElementById('touch'),
    game: document.querySelector('.game'),
    panel: document.querySelector('.panel')
  };

  /* ------------------------- estado ------------------------- */

  var MODE_MARATHON = 'marathon';
  var MODE_SPRINT = 'sprint';
  var SPRINT_LINES = 40;
  var SPRINT_GRAVITY = 320;   // ms por fila, velocidad fija del sprint

  var mode = MODE_MARATHON;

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
  var elapsed = 0;      // ms jugados (sprint)
  var lastTimerTick = 0;

  var best = 0;
  var sprintBest = 0;
  try {
    best = parseInt(localStorage.getItem('tetris.best'), 10) || 0;
    sprintBest = parseInt(localStorage.getItem('tetris.sprintBest'), 10) || 0;
  } catch (e) {
    best = 0;
    sprintBest = 0;
  }

  var state = 'menu';   // menu | playing | clearing | paused | over
  var prevState = 'playing';
  var needsRender = true;   // ahorro: solo dibujar cuando algo cambia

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
    needsRender = true;
    resetLockOnAction();
    if (playSound) sfx('move');
    return true;
  }

  function step() {
    if (!current) return false;
    if (collides(current.matrix, current.x, current.y + 1)) return false;
    current.y++;
    needsRender = true;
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
        needsRender = true;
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
    needsRender = true;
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
    needsRender = true;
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
    needsRender = true;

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
    needsRender = true;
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

    if (mode === MODE_MARATHON) {
      var nuevoNivel = Math.floor(lines / 10) + 1;
      if (nuevoNivel !== level) {
        level = nuevoNivel;
        dropInterval = GRAVITY[Math.min(level - 1, GRAVITY.length - 1)];
      }
    }

    clearingRows = null;
    needsRender = true;
    updateHUD();

    // en sprint se gana al llegar a 40 lineas
    if (mode === MODE_SPRINT && lines >= SPRINT_LINES) {
      sprintWin();
      return;
    }

    state = 'playing';
    spawnNext();
  }

  function sprintWin() {
    state = 'over';
    current = null;
    needsRender = true;
    stopMusic();

    if (!sprintBest || elapsed < sprintBest) {
      sprintBest = elapsed;
      try { localStorage.setItem('tetris.sprintBest', String(sprintBest)); } catch (e) { /* nada */ }
    }

    updateHUD();
    showOverlay(
      '¡Completado!',
      '40 líneas en ' + formatTime(elapsed) + ' · ' + score + ' puntos',
      'Jugar otra vez',
      'start'
    );
    sfx('win');
  }

  function gameOver() {
    state = 'over';
    current = null;
    needsRender = true;

    stopMusic();

    if (mode === MODE_MARATHON && score > best) {
      best = score;
      try { localStorage.setItem('tetris.best', String(best)); } catch (e) { /* sin almacenamiento */ }
    }

    updateHUD();

    if (mode === MODE_SPRINT) {
      showOverlay(
        'Fin del juego',
        Math.min(lines, SPRINT_LINES) + '/40 líneas · ' + formatTime(elapsed),
        'Jugar otra vez',
        'start'
      );
    } else {
      showOverlay(
        'Fin del juego',
        score + ' puntos · ' + lines + ' líneas · nivel ' + level,
        'Jugar otra vez',
        'start'
      );
    }
    sfx('over');
  }

  function update(dt) {
    if (state === 'clearing') {
      needsRender = true;               // el destello se anima
      clearTimer -= dt;
      if (clearTimer <= 0) finishClear();
      return;
    }

    if (state !== 'playing') return;

    // cronómetro del sprint (se actualiza 20 veces por segundo, no cada frame)
    if (mode === MODE_SPRINT) {
      elapsed += dt;
      var tick = Math.floor(elapsed / 50);
      if (tick !== lastTimerTick) {
        lastTimerTick = tick;
        updateHUD();
      }
    }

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

  function startGame(nextMode) {
    if (nextMode === MODE_SPRINT || nextMode === MODE_MARATHON) mode = nextMode;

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
    elapsed = 0;
    lastTimerTick = 0;

    dropInterval = mode === MODE_SPRINT ? SPRINT_GRAVITY : GRAVITY[0];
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

    updateModeUI();
    updateHUD();
    updatePauseIcon();

    // spawnNext() puede terminar la partida si el tablero está lleno
    state = 'playing';
    spawnNext();
    needsRender = true;

    if (state !== 'over') {
      hideOverlay();
      startMusic();
    }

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
      stopMusic();
      showOverlay('Pausa', 'La partida sigue donde la dejaste.', 'Continuar', 'resume');
    } else if (state === 'paused') {
      state = prevState === 'clearing' ? 'clearing' : 'playing';
      hideOverlay();
      startMusic();
      lastTime = performance.now();
    }
    updatePauseIcon();
  }

  function updatePauseIcon() {
    var pausado = state === 'paused';
    var botones = [el.pause, el.pauseTouch];
    for (var i = 0; i < botones.length; i++) {
      var b = botones[i];
      if (!b) continue;
      b.classList.toggle('ico-play', pausado);
      b.classList.toggle('ico-pause', !pausado);
      b.setAttribute('aria-label', pausado ? 'Continuar' : 'Pausa');
      b.setAttribute('title', pausado ? 'Continuar' : 'Pausa');
    }
  }

  function showOverlay(title, text, btnLabel, action) {
    el.overlayTitle.textContent = title;
    el.overlayText.textContent = text;
    el.overlayBtn.textContent = btnLabel;
    el.overlayBtn.dataset.action = action;

    // durante la pausa no tiene sentido cambiar de modo
    el.modes.style.display = action === 'resume' ? 'none' : '';

    el.overlay.classList.add('show');
  }

  function hideOverlay() {
    el.overlay.classList.remove('show');
  }

  /* --------------------------- HUD -------------------------- */

  function setStat(i, label, value) {
    var l = el['lbl' + i];
    var v = el['val' + i];
    if (l && l.textContent !== label) l.textContent = label;
    if (v && v.textContent !== value) v.textContent = value;
  }

  function updateHUD() {
    if (mode === MODE_SPRINT) {
      setStat(1, 'Tiempo', formatTime(elapsed));
      setStat(2, 'Líneas', Math.min(lines, SPRINT_LINES) + '/' + SPRINT_LINES);
      setStat(3, 'Puntos', String(score));
      setStat(4, 'Mejor', sprintBest ? formatTime(sprintBest) : '--:--');
    } else {
      setStat(1, 'Puntos', String(score));
      setStat(2, 'Nivel', String(level));
      setStat(3, 'Líneas', String(lines));
      setStat(4, 'Récord', String(Math.max(best, score)));
    }
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  // ms -> "1:23.45"
  function formatTime(ms) {
    if (!ms || ms < 0) return '0:00.00';
    var cs = Math.floor(ms / 10);
    var m = Math.floor(cs / 6000);
    var sec = Math.floor((cs % 6000) / 100);
    var c = cs % 100;
    return m + ':' + pad2(sec) + '.' + pad2(c);
  }

  function updateModeUI() {
    if (el.hud) {
      if (mode === MODE_SPRINT) el.hud.classList.add('is-sprint');
      else el.hud.classList.remove('is-sprint');
    }
    var botones = el.modes.querySelectorAll('.mode');
    for (var i = 0; i < botones.length; i++) {
      var b = botones[i];
      if (b.dataset.mode === mode) b.classList.add('is-active');
      else b.classList.remove('is-active');
    }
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
  var musicBus = null;

  var muted = readFlag('tetris.muted', false);          // efectos
  var musicEnabled = !readFlag('tetris.musicOff', false);

  function readFlag(key, def) {
    try {
      var v = localStorage.getItem(key);
      if (v === null) return def;
      return v === '1';
    } catch (e) {
      return def;
    }
  }

  function writeFlag(key, value) {
    try { localStorage.setItem(key, value ? '1' : '0'); } catch (e) { /* nada */ }
  }

  function ensureAudio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended' && audioCtx.resume) {
        var p = audioCtx.resume();
        if (p && p.catch) p.catch(function () { /* sin gesto todavía */ });
      }
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  /* --- efectos --- */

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
      case 'win':
        tone(523, 0.12, 'square', 0.05);
        setTimeout(function () { tone(659, 0.12, 'square', 0.05); }, 110);
        setTimeout(function () { tone(784, 0.2, 'square', 0.05); }, 220);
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
    el.mute.setAttribute('aria-label', muted ? 'Activar efectos' : 'Silenciar efectos');
    el.mute.title = muted ? 'Efectos: no' : 'Efectos: sí';
  }

  /* --- música generativa (sin archivos, así el APK pesa poco) --- */

  var MUSIC_BPM = 126;
  var MUSIC_STEP = 60 / MUSIC_BPM / 4;          // duración de una semicorchea
  var MUSIC_BASS = [110.00, 87.31, 130.81, 98.00];        // A2 F2 C3 G2
  var MUSIC_CHORDS = [
    [220.00, 261.63, 329.63],   // Am
    [174.61, 220.00, 261.63],   // F
    [261.63, 329.63, 392.00],   // C
    [196.00, 246.94, 293.66]    // G
  ];

  var musicTimer = null;
  var musicPlaying = false;
  var musicNext = 0;
  var musicStep = 0;

  function musicOut() {
    var ctx = audioCtx;
    if (!ctx) return null;
    if (!musicBus) {
      musicBus = ctx.createGain();
      musicBus.gain.value = 0.0001;
      musicBus.connect(ctx.destination);
    }
    return musicBus;
  }

  function musicPlay(freq, when, dur, type, vol) {
    var ctx = audioCtx;
    var bus = musicBus;
    if (!ctx || !bus) return;
    try {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      o.connect(g);
      g.connect(bus);
      o.start(when);
      o.stop(when + dur + 0.03);
    } catch (e) { /* nada */ }
  }

  function musicSchedule(step, t) {
    var bar = Math.floor(step / 16) % 4;
    var s = step % 16;
    var chord = MUSIC_CHORDS[bar];

    // bajo
    if (s === 0 || s === 8) musicPlay(MUSIC_BASS[bar], t, 0.36, 'triangle', 0.32);
    if (s === 6 || s === 14) musicPlay(MUSIC_BASS[bar] * 2, t, 0.12, 'triangle', 0.10);

    // arpegio
    if (s % 2 === 0) {
      var idx = ((s / 2) + (s >= 8 ? 1 : 0)) % 3;
      musicPlay(chord[idx], t, 0.12, 'square', 0.085);
    }

    // pulso
    if (s === 4 || s === 12) musicPlay(150, t, 0.06, 'sine', 0.16);
  }

  function musicTick() {
    var ctx = audioCtx;
    if (!ctx || !musicPlaying) return;
    var horizon = ctx.currentTime + 0.30;
    var guard = 0;
    while (musicNext < horizon && guard++ < 24) {
      if (musicNext < ctx.currentTime) musicNext = ctx.currentTime + 0.02;
      musicSchedule(musicStep, musicNext);
      musicStep = (musicStep + 1) % 64;
      musicNext += MUSIC_STEP;
    }
  }

  function startMusic() {
    if (!musicEnabled) return;
    if (!ensureAudio()) return;
    musicOut();
    if (!musicBus || musicPlaying) return;

    musicPlaying = true;
    musicStep = 0;
    musicNext = audioCtx.currentTime + 0.08;
    try {
      musicBus.gain.cancelScheduledValues(audioCtx.currentTime);
      musicBus.gain.setTargetAtTime(0.45, audioCtx.currentTime, 0.06);
    } catch (e) {
      musicBus.gain.value = 0.45;
    }
    if (!musicTimer) musicTimer = setInterval(musicTick, 80);
  }

  function stopMusic() {
    musicPlaying = false;
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
    if (musicBus && audioCtx) {
      try {
        musicBus.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
      } catch (e) {
        musicBus.gain.value = 0.0001;
      }
    }
  }

  function updateMusicIcon() {
    if (!el.music) return;
    if (musicEnabled) el.music.classList.remove('is-off');
    else el.music.classList.add('is-off');
    el.music.setAttribute('aria-label', musicEnabled ? 'Silenciar música' : 'Activar música');
    el.music.title = musicEnabled ? 'Música: sí' : 'Música: no';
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
      needsRender = true;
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

    if (needsRender) {
      render();
      needsRender = false;
    }

    requestAnimationFrame(frame);
  }

  function init() {
    board = createBoard();
    queue = [];
    for (var i = 0; i < 5; i++) queue.push(popBag());

    updateModeUI();
    updateHUD();
    updateMuteIcon();
    updateMusicIcon();
    layoutBoard();
    bindTouchControls();
    needsRender = true;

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
      writeFlag('tetris.muted', muted);
      updateMuteIcon();
      if (!muted) sfx('hold');
    });

    el.music.addEventListener('click', function () {
      musicEnabled = !musicEnabled;
      writeFlag('tetris.musicOff', !musicEnabled);
      updateMusicIcon();
      if (musicEnabled) {
        if (state === 'playing' || state === 'clearing') startMusic();
      } else {
        stopMusic();
      }
      sfx('hold');
    });

    var modeButtons = el.modes.querySelectorAll('.mode');
    for (var m = 0; m < modeButtons.length; m++) {
      modeButtons[m].addEventListener('click', function (e) {
        mode = e.currentTarget.dataset.mode === MODE_SPRINT ? MODE_SPRINT : MODE_MARATHON;
        updateModeUI();
        updateHUD();
        needsRender = true;
      });
    }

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
      if (document.hidden) {
        stopMusic();
        if (audioCtx && audioCtx.suspend) {
          try { audioCtx.suspend(); } catch (e) { /* nada */ }
        }
        if (state === 'playing' || state === 'clearing') togglePause();
      }
    });

    window.addEventListener('pagehide', function () {
      stopMusic();
    });

    // Al cambiar de tamaño, recalcular el canvas después del layout.
    setTimeout(layoutBoard, 60);

    // Usado por el APK: el botón "atrás" pausa en vez de cerrar si hay partida.
    window.tetrisBack = function () {
      if (state === 'playing' || state === 'clearing') {
        togglePause();
        return true;
      }
      return false;
    };

    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
