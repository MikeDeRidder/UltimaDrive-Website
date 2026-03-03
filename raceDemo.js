const STORAGE_KEY = 'ultima-best-score';

export function createRaceDemo({
  canvas,
  hud,
  statusEl,
  overlayEl,
  startButton,
  restartButton,
}) {
  if (!canvas || !hud?.score || !hud?.speed || !hud?.best) {
    return null;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  const road = {
    x: 30,
    width: 360,
    laneWidth: 120,
  };

  const player = {
    x: road.x + road.laneWidth + 35,
    y: 530,
    width: 50,
    height: 90,
    speed: 8,
  };

  const state = {
    running: false,
    score: 0,
    speed: 4,
    best: Number(localStorage.getItem(STORAGE_KEY) ?? 0),
  };

  const input = {
    left: false,
    right: false,
  };

  let animationFrame = 0;
  let lastTimestamp = 0;
  let obstacleSpawnTimer = 0;
  let nearMissCooldown = 0;

  let laneMarkers = [];
  let mountains = [];
  let stars = [];
  let enemies = [];
  let particles = [];

  function updateHud() {
    hud.score.textContent = String(state.score);
    hud.speed.textContent = String(Math.floor(80 + state.speed * 18));
    hud.best.textContent = String(state.best);
  }

  function setStatus(message) {
    if (statusEl) {
      statusEl.textContent = message;
    }
  }

  function setOverlay(visible, title = '', subtitle = '') {
    if (!overlayEl) {
      return;
    }

    overlayEl.classList.toggle('visible', visible);
    overlayEl.setAttribute('aria-hidden', String(!visible));

    const titleEl = overlayEl.querySelector('[data-overlay-title]');
    const subtitleEl = overlayEl.querySelector('[data-overlay-subtitle]');

    if (titleEl) titleEl.textContent = title;
    if (subtitleEl) subtitleEl.textContent = subtitle;
  }

  function randomLaneX() {
    const lane = Math.floor(Math.random() * 3);
    return road.x + lane * road.laneWidth + 35;
  }

  function resetWorld() {
    laneMarkers = Array.from({ length: 8 }, (_, index) => ({ y: index * 96 - 96 }));
    mountains = Array.from({ length: 6 }, (_, index) => ({
      x: index * 95,
      y: 70 + (index % 2) * 25,
      width: 120,
      height: 80 + (index % 3) * 20,
    }));
    stars = Array.from({ length: 40 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * (canvas.height * 0.55),
      r: Math.random() * 1.6 + 0.4,
    }));
    enemies = [];
    particles = [];
    obstacleSpawnTimer = 0;
    nearMissCooldown = 0;
    player.x = road.x + road.laneWidth + 35;
    updateHud();
  }

  function spawnEnemy() {
    enemies.push({
      x: randomLaneX(),
      y: -120,
      width: 50,
      height: 90,
      color: ['#ff5c8a', '#ffd34d', '#42f5ff'][Math.floor(Math.random() * 3)],
      countedNearMiss: false,
    });
  }

  function createParticles(x, y, color, amount) {
    for (let index = 0; index < amount; index += 1) {
      particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 5 - 1,
        life: 30 + Math.random() * 24,
        size: Math.random() * 2.6 + 1.2,
        color,
      });
    }
  }

  function intersects(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  function drawCar(x, y, color, isPlayer = false) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 50, 90);

    ctx.fillStyle = isPlayer ? '#86b7ff' : '#f7fbff';
    ctx.fillRect(x + 9, y + 12, 32, 18);
    ctx.fillRect(x + 9, y + 58, 32, 18);

    ctx.fillStyle = '#0a1022';
    ctx.fillRect(x + 4, y + 6, 8, 18);
    ctx.fillRect(x + 38, y + 6, 8, 18);
    ctx.fillRect(x + 4, y + 65, 8, 18);
    ctx.fillRect(x + 38, y + 65, 8, 18);

    if (isPlayer && state.running) {
      createParticles(player.x + 24, player.y + 88, 'rgba(140, 210, 255, 0.45)', 1);
    }
  }

  function drawBackground() {
    const roadOffset = (performance.now() * 0.012 * state.speed) % canvas.height;

    ctx.fillStyle = '#080d1b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    stars.forEach((star, index) => {
      const twinkle = 0.6 + Math.sin((performance.now() * 0.003) + index) * 0.4;
      ctx.fillStyle = `rgba(190, 210, 255, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#101938';
    mountains.forEach((mountain, index) => {
      const parallaxX = (mountain.x - roadOffset * (0.06 + index * 0.004) + canvas.width) % (canvas.width + 120) - 120;
      ctx.beginPath();
      ctx.moveTo(parallaxX, canvas.height * 0.5);
      ctx.lineTo(parallaxX + mountain.width / 2, mountain.y);
      ctx.lineTo(parallaxX + mountain.width, canvas.height * 0.5);
      ctx.closePath();
      ctx.fill();
    });

    ctx.fillStyle = '#1a1f35';
    ctx.fillRect(road.x, 0, road.width, canvas.height);

    const roadGradient = ctx.createLinearGradient(road.x, 0, road.x + road.width, 0);
    roadGradient.addColorStop(0, 'rgba(80, 115, 210, 0.18)');
    roadGradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.03)');
    roadGradient.addColorStop(1, 'rgba(80, 115, 210, 0.18)');
    ctx.fillStyle = roadGradient;
    ctx.fillRect(road.x, 0, road.width, canvas.height);

    ctx.strokeStyle = '#5f6b9d';
    ctx.lineWidth = 3;
    ctx.strokeRect(road.x, 0, road.width, canvas.height);

    ctx.fillStyle = '#dbe4ff';
    laneMarkers.forEach((marker) => {
      ctx.fillRect(road.x + road.laneWidth - 4, marker.y, 8, 70);
      ctx.fillRect(road.x + road.laneWidth * 2 - 4, marker.y, 8, 70);
    });
  }

  function updateParticles(delta) {
    particles.forEach((particle) => {
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.vy += 0.08 * delta;
      particle.life -= 1.5 * delta;
    });

    particles = particles.filter((particle) => particle.life > 0);

    particles.forEach((particle) => {
      ctx.globalAlpha = Math.max(0, particle.life / 40);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    });
    ctx.globalAlpha = 1;
  }

  function handlePlayerInput(delta) {
    if (input.left) {
      player.x -= player.speed * delta;
    }
    if (input.right) {
      player.x += player.speed * delta;
    }

    const minX = road.x + 5;
    const maxX = road.x + road.width - player.width - 5;
    player.x = Math.max(minX, Math.min(maxX, player.x));
  }

  function handleEnemySpawning(delta) {
    const spawnDelay = Math.max(280, 820 - state.speed * 75);
    obstacleSpawnTimer += delta * 16.67;

    if (obstacleSpawnTimer >= spawnDelay) {
      obstacleSpawnTimer = 0;
      spawnEnemy();
      if (Math.random() < Math.min(0.34, state.speed / 20)) {
        spawnEnemy();
      }
    }
  }

  function updateLaneMarkers(delta) {
    laneMarkers.forEach((marker) => {
      marker.y += state.speed * 3.3 * delta;
      if (marker.y > canvas.height + 72) {
        marker.y = -72;
      }
    });
  }

  function checkNearMiss(enemy) {
    const passedPlayer = enemy.y > player.y + player.height + 12;
    const closeHorizontal = Math.abs((enemy.x + enemy.width / 2) - (player.x + player.width / 2)) < 58;

    if (!enemy.countedNearMiss && passedPlayer && closeHorizontal && nearMissCooldown <= 0) {
      enemy.countedNearMiss = true;
      nearMissCooldown = 20;
      state.score += 45;
      createParticles(player.x + 24, player.y + 10, 'rgba(255, 190, 70, 0.95)', 16);
      setStatus('⚡ Near miss! Bonus +45.');
      updateHud();
    }
  }

  function gameOver() {
    state.running = false;
    cancelAnimationFrame(animationFrame);

    createParticles(player.x + 24, player.y + 45, 'rgba(255, 90, 90, 0.95)', 80);

    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(STORAGE_KEY, String(state.best));
      setStatus(`Crash! Eindscore ${state.score}. Nieuw record!`);
    } else {
      setStatus(`Crash! Eindscore ${state.score}. Probeer opnieuw.`);
    }

    updateHud();
    setOverlay(true, 'Game Over', 'Druk op Herstart of Enter om opnieuw te racen.');
    drawFrame(1);
  }

  function updateEnemies(delta) {
    enemies.forEach((enemy) => {
      enemy.y += (state.speed + 2) * delta;
      checkNearMiss(enemy);

      if (intersects(player, enemy)) {
        gameOver();
      }
    });

    enemies = enemies.filter((enemy) => enemy.y < canvas.height + 140);
  }

  function drawFrame(delta) {
    drawBackground();
    drawCar(player.x, player.y, '#6b8cff', true);
    enemies.forEach((enemy) => drawCar(enemy.x, enemy.y, enemy.color));
    updateParticles(delta);
  }

  function tick(timestamp) {
    if (!state.running) {
      return;
    }

    const delta = Math.min(2.2, (timestamp - lastTimestamp) / 16.67 || 1);
    lastTimestamp = timestamp;

    nearMissCooldown -= delta;

    handlePlayerInput(delta);
    handleEnemySpawning(delta);
    updateLaneMarkers(delta);
    updateEnemies(delta);

    state.score += Math.round(delta * (1.1 + state.speed * 0.11));
    state.speed = Math.min(11.2, 4 + state.score / 620);

    updateHud();
    drawFrame(delta);

    animationFrame = requestAnimationFrame(tick);
  }

  function start() {
    cancelAnimationFrame(animationFrame);
    state.running = true;
    state.score = 0;
    state.speed = 4;
    resetWorld();
    setOverlay(false);
    setStatus('Race actief. Ontwijk verkeer en pak near-miss bonussen!');
    lastTimestamp = performance.now();
    animationFrame = requestAnimationFrame(tick);
  }

  function setInput(event, pressed) {
    const key = event.key.toLowerCase();
    if (event.key === 'ArrowLeft' || key === 'a') {
      input.left = pressed;
    }
    if (event.key === 'ArrowRight' || key === 'd') {
      input.right = pressed;
    }
    if (!pressed && key === 'enter' && !state.running) {
      start();
    }
  }

  window.addEventListener('keydown', (event) => setInput(event, true));
  window.addEventListener('keyup', (event) => setInput(event, false));

  startButton?.addEventListener('click', () => {
    if (!state.running) {
      start();
    }
  });

  restartButton?.addEventListener('click', start);

  resetWorld();
  drawFrame(1);
  setOverlay(true, 'Klaar voor de race?', 'Klik op Start race en stuur met A/D of ←/→.');

  return {
    start,
    getState: () => ({ ...state }),
  };
}