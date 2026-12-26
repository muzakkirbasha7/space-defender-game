"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const levelEl = document.getElementById("level");
const bestEl = document.getElementById("best");
const overlay = document.getElementById("overlay");
const startButton = document.getElementById("startButton");
const pauseButton = document.getElementById("pauseButton");
const restartButton = document.getElementById("restartButton");

const W = canvas.width;
const H = canvas.height;
const keys = new Set();
let best = Number(localStorage.getItem("space-defender-best") || 0);
let state;

function resetGame() {
  state = {
    running: false,
    paused: false,
    over: false,
    score: 0,
    lives: 3,
    level: 1,
    frame: 0,
    player: { x: W / 2, y: H - 62, r: 20, speed: 5.2 },
    bullets: [],
    enemies: [],
    particles: [],
    stars: Array.from({ length: 90 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: Math.random() * 2 + 0.4,
      v: Math.random() * 1.6 + 0.4,
    })),
    lastShot: 0,
    lastEnemy: 0,
    invincibleUntil: 0,
  };
  updateHud();
  draw();
}

function updateHud() {
  scoreEl.textContent = state.score;
  livesEl.textContent = state.lives;
  levelEl.textContent = state.level;
  bestEl.textContent = best;
  pauseButton.textContent = state.paused ? "Resume" : "Pause";
}

function startGame() {
  if (state.over) resetGame();
  state.running = true;
  state.paused = false;
  overlay.classList.add("hidden");
  updateHud();
}

function endGame() {
  state.running = false;
  state.over = true;
  best = Math.max(best, state.score);
  localStorage.setItem("space-defender-best", String(best));
  overlay.querySelector("h1").textContent = "Game over";
  overlay.querySelector("p").textContent = `Your score was ${state.score}. Best score: ${best}.`;
  startButton.textContent = "Play again";
  overlay.classList.remove("hidden");
  updateHud();
}

function spawnEnemy() {
  const r = 16 + Math.random() * 15;
  state.enemies.push({
    x: r + Math.random() * (W - r * 2),
    y: -r,
    r,
    hp: state.level >= 3 && Math.random() < 0.35 ? 2 : 1,
    speed: 1.25 + Math.random() * 1.1 + state.level * 0.18,
    drift: (Math.random() - 0.5) * 1.1,
    spin: Math.random() * Math.PI,
  });
}

function explode(x, y, color) {
  for (let i = 0; i < 18; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 3.4;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 28 + Math.random() * 18,
      color,
    });
  }
}

function hitPlayer() {
  const now = performance.now();
  if (now < state.invincibleUntil) return;
  state.lives -= 1;
  state.invincibleUntil = now + 1400;
  explode(state.player.x, state.player.y, "#7dd3fc");
  if (state.lives <= 0) endGame();
  updateHud();
}

function update(now) {
  state.frame += 1;

  for (const star of state.stars) {
    star.y += star.v;
    if (star.y > H) { star.y = -2; star.x = Math.random() * W; }
  }

  const p = state.player;
  if (keys.has("arrowleft") || keys.has("a")) p.x -= p.speed;
  if (keys.has("arrowright") || keys.has("d")) p.x += p.speed;
  if (keys.has("arrowup") || keys.has("w")) p.y -= p.speed;
  if (keys.has("arrowdown") || keys.has("s")) p.y += p.speed;
  p.x = Math.max(p.r, Math.min(W - p.r, p.x));
  p.y = Math.max(H * 0.35, Math.min(H - p.r - 8, p.y));

  if (now - state.lastShot > 175) {
    state.bullets.push({ x: p.x, y: p.y - p.r - 6, vy: -8.5, r: 4 });
    state.lastShot = now;
  }

  const enemyDelay = Math.max(360, 850 - state.level * 65);
  if (now - state.lastEnemy > enemyDelay) {
    spawnEnemy();
    state.lastEnemy = now;
  }

  state.bullets = state.bullets.filter((b) => {
    b.y += b.vy;
    return b.y > -12;
  });

  for (const enemy of state.enemies) {
    enemy.y += enemy.speed;
    enemy.x += enemy.drift;
    enemy.spin += 0.025;
    if (enemy.x < enemy.r || enemy.x > W - enemy.r) enemy.drift *= -1;
  }

  for (const bullet of state.bullets) {
    for (const enemy of state.enemies) {
      const dx = bullet.x - enemy.x;
      const dy = bullet.y - enemy.y;
      if (dx * dx + dy * dy < (bullet.r + enemy.r) ** 2) {
        bullet.y = -99;
        enemy.hp -= 1;
        if (enemy.hp <= 0) {
          enemy.y = H + 99;
          state.score += 10;
          explode(enemy.x, enemy.y, "#fda4af");
          const newLevel = 1 + Math.floor(state.score / 150);
          if (newLevel !== state.level) state.level = newLevel;
          updateHud();
        }
      }
    }
  }

  state.enemies = state.enemies.filter((enemy) => {
    if (enemy.y > H + enemy.r) {
      if (enemy.y < H + 90) hitPlayer();
      return false;
    }
    const dx = enemy.x - p.x;
    const dy = enemy.y - p.y;
    if (dx * dx + dy * dy < (enemy.r + p.r - 5) ** 2) {
      explode(enemy.x, enemy.y, "#fda4af");
      hitPlayer();
      return false;
    }
    return true;
  });

  state.particles = state.particles.filter((particle) => {
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.life -= 1;
    return particle.life > 0;
  });
}

function drawShip(x, y, r, blink) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = blink ? 0.35 : 1;
  ctx.fillStyle = "#38bdf8";
  ctx.beginPath();
  ctx.moveTo(0, -r - 8);
  ctx.lineTo(r, r);
  ctx.lineTo(0, r - 8);
  ctx.lineTo(-r, r);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e0f2fe";
  ctx.beginPath();
  ctx.arc(0, -3, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f59e0b";
  ctx.beginPath();
  ctx.moveTo(-7, r);
  ctx.lineTo(0, r + 14 + Math.random() * 7);
  ctx.lineTo(7, r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, "#0b1530");
  gradient.addColorStop(1, "#050914");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#ffffff";
  for (const star of state.stars) {
    ctx.globalAlpha = 0.45 + star.s / 4;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#fde68a";
  for (const bullet of state.bullets) {
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const enemy of state.enemies) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.rotate(enemy.spin);
    ctx.fillStyle = enemy.hp > 1 ? "#a855f7" : "#f43f5e";
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const radius = i % 2 ? enemy.r * 0.72 : enemy.r;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-enemy.r * 0.28, -2, 3.5, 0, Math.PI * 2);
    ctx.arc(enemy.r * 0.28, -2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const particle of state.particles) {
    ctx.globalAlpha = Math.max(0, particle.life / 40);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const blink = performance.now() < state.invincibleUntil && Math.floor(state.frame / 5) % 2 === 0;
  drawShip(state.player.x, state.player.y, state.player.r, blink);

  if (state.paused && state.running) {
    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 36px Arial";
    ctx.textAlign = "center";
    ctx.fillText("Paused", W / 2, H / 2);
  }
}

function loop(now) {
  if (state.running && !state.paused) update(now);
  draw();
  requestAnimationFrame(loop);
}

function pointerMove(event) {
  const rect = canvas.getBoundingClientRect();
  const clientX = event.touches ? event.touches[0].clientX : event.clientX;
  const clientY = event.touches ? event.touches[0].clientY : event.clientY;
  state.player.x = ((clientX - rect.left) / rect.width) * W;
  state.player.y = ((clientY - rect.top) / rect.height) * H;
}

canvas.addEventListener("pointerdown", pointerMove);
canvas.addEventListener("pointermove", (event) => {
  if (event.buttons || event.pointerType === "touch") pointerMove(event);
});

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) event.preventDefault();
  if (key === " ") {
    if (state.running) { state.paused = !state.paused; updateHud(); }
    return;
  }
  keys.add(key);
});
document.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));

startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", () => { resetGame(); startGame(); });
pauseButton.addEventListener("click", () => {
  if (!state.running) return;
  state.paused = !state.paused;
  updateHud();
});

resetGame();
requestAnimationFrame(loop);
