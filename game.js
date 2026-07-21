(() => {
  const canvas = document.querySelector('#game-board');
  const startButton = document.querySelector('#start-game');
  const pauseButton = document.querySelector('#pause-game');
  const restartButton = document.querySelector('#restart-game');
  const scoreElement = document.querySelector('#score');
  const highScoreElement = document.querySelector('#high-score');
  const leaderboardElement = document.querySelector('#leaderboard');
  const statusElement = document.querySelector('#game-status');
  const controlButtons = document.querySelectorAll('[data-action]');

  if (!canvas || !startButton || !pauseButton || !restartButton) return;

  const context = canvas.getContext('2d');
  const columns = 10;
  const rows = 20;
  const cellSize = canvas.width / columns;
  const colors = ['#6dff9c', '#66d9ff', '#ffd166', '#ff8f8f', '#c5a3ff', '#ff9f68', '#e3f5e9'];
  const shapes = [[[1, 1, 1, 1]], [[1, 1], [1, 1]], [[0, 1, 0], [1, 1, 1]], [[1, 1, 0], [0, 1, 1]], [[0, 1, 1], [1, 1, 0]], [[1, 0, 0], [1, 1, 1]], [[0, 0, 1], [1, 1, 1]]];
  let board;
  let current;
  let bag;
  let score;
  let lines;
  let level;
  let timerId = null;
  let isRunning = false;
  let isPaused = false;

  const highScore = () => Number.parseInt(localStorage.getItem('tetris-high-score') || '0', 10);
  const setHighScore = (value) => localStorage.setItem('tetris-high-score', String(value));
  const readScores = () => {
    try {
      const scores = JSON.parse(localStorage.getItem('tetris-top-scores') || '[]');
      return Array.isArray(scores) ? scores.filter((value) => Number.isFinite(value)).sort((a, b) => b - a).slice(0, 3) : [];
    } catch { return []; }
  };
  const updateLeaderboard = () => {
    if (!leaderboardElement) return;
    const scores = readScores();
    leaderboardElement.replaceChildren(...(scores.length ? scores : ['기록 없음']).map((value) => {
      const item = document.createElement('li');
      item.textContent = scores.length ? String(value) : value;
      return item;
    }));
  };
  const recordScore = () => {
    const scores = [...readScores(), score].sort((a, b) => b - a).slice(0, 3);
    localStorage.setItem('tetris-top-scores', JSON.stringify(scores));
    updateLeaderboard();
  };
  const emptyBoard = () => Array.from({ length: rows }, () => Array(columns).fill(0));
  const copyShape = (shape) => shape.map((row) => [...row]);
  const updateStatus = (message) => { statusElement.textContent = message; };
  const updateScore = () => { scoreElement.textContent = String(score); highScoreElement.textContent = String(Math.max(score, highScore())); };

  const shuffleBag = () => {
    bag = [0, 1, 2, 3, 4, 5, 6];
    for (let index = bag.length - 1; index > 0; index -= 1) { const swapIndex = Math.floor(Math.random() * (index + 1)); [bag[index], bag[swapIndex]] = [bag[swapIndex], bag[index]]; }
  };
  const nextPiece = () => { if (!bag || bag.length === 0) shuffleBag(); const type = bag.pop(); const shape = copyShape(shapes[type]); return { type, shape, x: Math.floor((columns - shape[0].length) / 2), y: 0 }; };
  const collides = (piece, offsetX = 0, offsetY = 0, shape = piece.shape) => shape.some((row, rowIndex) => row.some((cell, columnIndex) => { if (!cell) return false; const x = piece.x + columnIndex + offsetX; const y = piece.y + rowIndex + offsetY; return x < 0 || x >= columns || y >= rows || (y >= 0 && board[y][x]); }));
  const drawCell = (x, y, color) => { context.fillStyle = color; context.fillRect(x * cellSize + 1, y * cellSize + 1, cellSize - 2, cellSize - 2); };
  const landingY = () => { const ghost = { ...current, y: current.y }; while (!collides(ghost, 0, 1)) ghost.y += 1; return ghost.y; };
  const draw = () => {
    context.fillStyle = '#030806'; context.fillRect(0, 0, canvas.width, canvas.height); context.strokeStyle = 'rgba(44, 111, 81, 0.22)';
    for (let x = 1; x < columns; x += 1) { context.beginPath(); context.moveTo(x * cellSize, 0); context.lineTo(x * cellSize, canvas.height); context.stroke(); }
    for (let y = 1; y < rows; y += 1) { context.beginPath(); context.moveTo(0, y * cellSize); context.lineTo(canvas.width, y * cellSize); context.stroke(); }
    board.forEach((row, y) => row.forEach((value, x) => { if (value) drawCell(x, y, colors[value - 1]); }));
    if (current) {
      const ghostY = landingY();
      context.save(); context.globalAlpha = 0.28;
      current.shape.forEach((row, y) => row.forEach((value, x) => { if (value && ghostY + y >= 0) drawCell(current.x + x, ghostY + y, colors[current.type]); }));
      context.restore();
      current.shape.forEach((row, y) => row.forEach((value, x) => { if (value && current.y + y >= 0) drawCell(current.x + x, current.y + y, colors[current.type]); }));
    }
  };
  const rotate = (shape) => shape[0].map((_, columnIndex) => shape.map((row) => row[columnIndex]).reverse());
  const move = (offsetX) => { if (current && !collides(current, offsetX, 0)) { current.x += offsetX; draw(); } };
  const rotateCurrent = () => { if (!current) return; const rotated = rotate(current.shape); if (!collides(current, 0, 0, rotated)) { current.shape = rotated; draw(); } };
  const clearLines = () => { const remaining = board.filter((row) => row.some((cell) => !cell)); const cleared = rows - remaining.length; while (remaining.length < rows) remaining.unshift(Array(columns).fill(0)); board = remaining; if (cleared) { lines += cleared; level = Math.floor(lines / 10) + 1; score += [0, 100, 300, 500, 800][cleared] * level; updateScore(); } };
  const endGame = () => { isRunning = false; isPaused = false; if (timerId !== null) { clearInterval(timerId); timerId = null; } if (score > highScore()) setHighScore(score); recordScore(); updateScore(); updateStatus(`게임 오버 · 최종 점수 ${score}`); pauseButton.disabled = true; };
  const lockPiece = () => { current.shape.forEach((row, y) => row.forEach((value, x) => { if (value && current.y + y >= 0) board[current.y + y][current.x + x] = current.type + 1; })); clearLines(); current = nextPiece(); if (collides(current)) endGame(); };
  const tick = () => { if (!isRunning || isPaused) return; if (!collides(current, 0, 1)) current.y += 1; else lockPiece(); draw(); };
  const drop = () => { while (current && !collides(current, 0, 1)) current.y += 1; if (current) lockPiece(); draw(); };
  const reset = () => { if (timerId !== null) { clearInterval(timerId); timerId = null; } board = emptyBoard(); bag = []; current = nextPiece(); score = 0; lines = 0; level = 1; isRunning = false; isPaused = false; updateScore(); updateStatus('대기 중'); pauseButton.disabled = true; pauseButton.textContent = '일시정지'; draw(); };
  const start = () => { if (isRunning) return; if (statusElement.textContent === '게임 오버') reset(); isRunning = true; isPaused = false; pauseButton.disabled = false; updateStatus('진행 중'); if (timerId !== null) clearInterval(timerId); timerId = setInterval(tick, Math.max(100, 700 - (level - 1) * 60)); };
  const togglePause = () => { if (!isRunning) return; isPaused = !isPaused; pauseButton.textContent = isPaused ? '계속하기' : '일시정지'; updateStatus(isPaused ? '일시정지' : '진행 중'); };
  const actions = { left: () => move(-1), right: () => move(1), down: tick, rotate: rotateCurrent, drop };
  const keyActions = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowDown: 'down', s: 'down', S: 'down', ArrowUp: 'rotate', w: 'rotate', W: 'rotate', Space: 'drop' };
  document.addEventListener('keydown', (event) => { const action = keyActions[event.key] || keyActions[event.code]; if (action) { event.preventDefault(); actions[action](); } if (event.key === 'p' || event.key === 'P') { event.preventDefault(); togglePause(); } });
  controlButtons.forEach((button) => button.addEventListener('click', () => actions[button.dataset.action]?.()));
  startButton.addEventListener('click', start); pauseButton.addEventListener('click', togglePause); restartButton.addEventListener('click', reset);
  highScoreElement.textContent = String(highScore()); updateLeaderboard(); reset();
})();
