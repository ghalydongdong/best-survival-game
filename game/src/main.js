// Emberwild — Survive the Long Night.
// A complete little survival game in plain canvas: move with WASD, aim with
// the mouse, swing the axe to gather and fight, build a campfire and walls,
// eat to stay alive, and hold out against the wolves that hunt at night.

import { WORLD_W, WORLD_H, generateWorld, inPond } from './world.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

// ---------------------------------------------------------------- state
const DAY_LENGTH = 150; // seconds per full day/night cycle
const state = {
  mode: 'menu', // menu | play | over
  time: 0.06, // 0..1 through the day; 0.55..0.95 is night
  day: 1,
  elapsed: 0,
  world: generateWorld(),
  player: {
    x: 340, y: 320, r: 16, speed: 178,
    hp: 100, maxHp: 100, hunger: 100, maxHunger: 100,
    face: 0, swing: 0, swingCd: 0, hurtFlash: 0,
  },
  inv: { wood: 0, stone: 0, berry: 0, meat: 0 },
  built: [], // {kind:'fire'|'wall', x, y, hp}
  wolves: [],
  floats: [], // floating feedback text {x,y,text,color,t}
  gathered: 0,
  kills: 0,
  wolfTimer: 4,
  toast: '',
  toastT: 0,
};

const keys = {};
const mouse = { x: W / 2, y: H / 2, down: false };
let cam = { x: 0, y: 0 };

const isNight = () => state.time > 0.55 && state.time < 0.95;
const darkness = () => {
  const t = state.time;
  if (t < 0.45) return 0;
  if (t < 0.55) return (t - 0.45) / 0.10 * 0.74;
  if (t < 0.95) return 0.74;
  return (1 - (t - 0.95) / 0.05) * 0.74;
};
const phaseName = () => {
  const t = state.time;
  if (t < 0.25) return 'Morning';
  if (t < 0.45) return 'Afternoon';
  if (t < 0.55) return 'Dusk — build your fire!';
  if (t < 0.95) return 'Night — the wolves are out';
  return 'Dawn';
};

// ---------------------------------------------------------------- input
addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (state.mode !== 'play') return;
  const k = e.key.toLowerCase();
  if (k === 'e') eat('berry');
  if (k === 'r') eat('meat');
  if (k === '1') build('fire');
  if (k === '2') build('wall');
  if (k === ' ') { trySwing(); e.preventDefault(); }
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * (W / r.width);
  mouse.y = (e.clientY - r.top) * (H / r.height);
});
canvas.addEventListener('mousedown', () => { mouse.down = true; if (state.mode === 'play') trySwing(); });
addEventListener('mouseup', () => { mouse.down = false; });

document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('again-btn').addEventListener('click', startGame);

function startGame() {
  const keep = state.world;
  Object.assign(state, {
    mode: 'play', time: 0.06, day: 1, elapsed: 0, world: generateWorld(),
    inv: { wood: 0, stone: 0, berry: 0, meat: 0 },
    built: [], wolves: [], floats: [], gathered: 0, kills: 0, wolfTimer: 4,
  });
  void keep;
  Object.assign(state.player, { x: 340, y: 320, hp: 100, hunger: 100, swing: 0, swingCd: 0, hurtFlash: 0 });
  document.getElementById('start-screen').style.display = 'none';
  document.getElementById('over-screen').style.display = 'none';
  showToast('Day 1 — gather wood, stone and berries before dark!');
}

// ---------------------------------------------------------------- helpers
function showToast(text) {
  state.toast = text; state.toastT = 3.4;
  const el = document.getElementById('toast');
  el.textContent = text; el.style.opacity = '1';
}
function floatText(x, y, text, color = '#ffe9a8') {
  state.floats.push({ x, y, text, color, t: 0 });
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function solids() {
  return [
    ...state.world.nodes.filter((n) => n.kind !== 'bush'),
    ...state.built.filter((b) => b.kind === 'wall'),
  ];
}
function collide(p, r) {
  p.x = Math.max(r, Math.min(WORLD_W - r, p.x));
  p.y = Math.max(r, Math.min(WORLD_H - r, p.y));
  if (inPond(p.x, p.y)) {
    // Water blocks movement: push back out toward the nearest bank.
    const dx = p.x - 2050, dy = p.y - 1330;
    const d = Math.hypot(dx, dy) || 1;
    p.x = 2050 + (dx / d) * 302;
    p.y = 1330 + (dy / d) * 302;
  }
  for (const s of solids()) {
    const d = Math.hypot(p.x - s.x, p.y - s.y);
    const min = r + (s.r ?? 22) - 6;
    if (d > 0.01 && d < min) {
      p.x = s.x + (p.x - s.x) / d * min;
      p.y = s.y + (p.y - s.y) / d * min;
    }
  }
}

// ---------------------------------------------------------------- actions
function eat(kind) {
  const p = state.player;
  if (state.inv[kind] <= 0) { showToast(kind === 'berry' ? 'No berries — pick a berry bush!' : 'No meat — hunt a wolf!'); return; }
  if (p.hunger >= p.maxHunger - 1) { showToast('You are full.'); return; }
  state.inv[kind]--;
  p.hunger = Math.min(p.maxHunger, p.hunger + (kind === 'berry' ? 22 : 48));
  sfx.eat();
  floatText(p.x, p.y - 30, kind === 'berry' ? '+22 food' : '+48 food', '#a8e07a');
}

const COSTS = { fire: { wood: 4, stone: 2 }, wall: { wood: 3, stone: 0 } };
function build(kind) {
  const cost = COSTS[kind];
  if (state.inv.wood < cost.wood || state.inv.stone < cost.stone) {
    showToast(kind === 'fire' ? 'Campfire needs 4 wood + 2 stone' : 'Wall needs 3 wood');
    return;
  }
  const p = state.player;
  const x = p.x + Math.cos(p.face) * 52;
  const y = p.y + Math.sin(p.face) * 52;
  if (state.built.some((b) => Math.hypot(b.x - x, b.y - y) < 40)) { showToast('Too close to another build.'); return; }
  state.inv.wood -= cost.wood; state.inv.stone -= cost.stone;
  state.built.push({ kind, x, y, hp: kind === 'fire' ? 999 : 60, r: 22 });
  sfx.build();
  floatText(x, y - 26, kind === 'fire' ? '🔥 campfire built' : '🧱 wall built', '#ffd27a');
  showToast(kind === 'fire' ? 'The fire will heal you and hold back wolves.' : 'A sturdy wall. Wolves cannot pass.');
}

function trySwing() {
  const p = state.player;
  if (p.swingCd > 0) return;
  p.swingCd = 0.38; p.swing = 0.22;
  sfx.swing();
  const reach = 66;
  const tx = p.x + Math.cos(p.face) * reach * 0.7;
  const ty = p.y + Math.sin(p.face) * reach * 0.7;
  // Wolves first — fighting back matters most.
  for (const w of state.wolves) {
    if (Math.hypot(w.x - tx, w.y - ty) < 40) {
      w.hp -= 15; w.flash = 0.15;
      sfx.wolfHit();
      w.x += Math.cos(p.face) * 26; w.y += Math.sin(p.face) * 26;
      floatText(w.x, w.y - 24, '-15', '#ff9a8a');
      if (w.hp <= 0) killWolf(w);
      return;
    }
  }
  // Then resource nodes.
  let best = null, bestD = 1e9;
  for (const n of state.world.nodes) {
    const d = Math.hypot(n.x - tx, n.y - ty);
    if (d < n.r + 26 && d < bestD) { best = n; bestD = d; }
  }
  if (!best) return;
  if (best.kind === 'bush') {
    if (best.berries > 0) {
      best.berries--; state.inv.berry++; state.gathered++;
      sfx.pick();
      floatText(best.x, best.y - 26, '+1 🫐', '#c9a8ff');
    } else showToast('That bush is picked clean — berries regrow over time.');
    return;
  }
  best.hp--; best.shake = 0.18;
  sfx.chop();
  if (best.hp > 0) return;
  state.world.nodes.splice(state.world.nodes.indexOf(best), 1);
  if (best.kind === 'tree') {
    state.inv.wood += 3; state.gathered += 3;
    floatText(best.x, best.y - 30, '+3 🪵 wood', '#ffd27a');
  } else {
    state.inv.stone += 2; state.gathered += 2;
    floatText(best.x, best.y - 30, '+2 🪨 stone', '#cfd6dd');
  }
}

function killWolf(w) {
  state.wolves.splice(state.wolves.indexOf(w), 1);
  state.kills++;
  state.inv.meat++;
  sfx.wolfDie();
  floatText(w.x, w.y - 20, 'wolf down! +1 🥩', '#ffb84d');
}

function spawnWolf() {
  const p = state.player;
  const a = Math.random() * Math.PI * 2;
  const d = 430 + Math.random() * 160;
  const x = Math.max(40, Math.min(WORLD_W - 40, p.x + Math.cos(a) * d));
  const y = Math.max(40, Math.min(WORLD_H - 40, p.y + Math.sin(a) * d));
  state.wolves.push({ x, y, hp: 30, r: 15, biteCd: 0, flash: 0, wob: Math.random() * 6 });
}

// ---------------------------------------------------------------- update
function update(dt) {
  if (state.mode !== 'play') return;
  const p = state.player;
  state.elapsed += dt;
  const prev = state.time;
  state.time += dt / DAY_LENGTH;
  if (state.time >= 1) {
    state.time -= 1; state.day++;
    showToast(`☀ Day ${state.day} — you survived the night!`);
  }
  if (prev < 0.55 && state.time >= 0.55) showToast('🌙 Night falls. Stay near your fire!');
  if (prev < 0.45 && state.time >= 0.45) { showToast('🌇 Dusk is coming — build a campfire (1) if you have none!'); sfx.dusk(); }
  if (prev < 0.95 && state.time >= 0.95) sfx.dawn();

  // Movement
  let mx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  let my = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
  if (mx && my) { mx *= 0.707; my *= 0.707; }
  p.x += mx * p.speed * dt; p.y += my * p.speed * dt;
  collide(p, p.r);
  p.face = Math.atan2(mouse.y - (p.y - cam.y), mouse.x - (p.x - cam.x));
  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.swing > 0) p.swing -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
  if (mouse.down) trySwing();

  // Hunger & health
  const nearFire = state.built.some((b) => b.kind === 'fire' && Math.hypot(b.x - p.x, b.y - p.y) < 140);
  p.hunger -= dt * (100 / 260) * (nearFire ? 0.55 : 1);
  if (p.hunger <= 0) {
    p.hunger = 0; p.hp -= dt * 2.4;
    if (Math.random() < dt * 0.5) floatText(p.x, p.y - 34, 'starving!', '#ff9a8a');
  }
  if (nearFire && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + dt * 3.2);
  if (p.hp <= 0) return gameOver();

  // Bushes regrow berries slowly.
  for (const n of state.world.nodes) {
    if (n.shake > 0) n.shake -= dt;
    if (n.kind === 'bush' && n.berries < 3 && Math.random() < dt * 0.01) n.berries++;
  }

  // Wolves: hunt at night; at dawn they melt back into the hills.
  if (isNight()) {
    state.wolfTimer -= dt;
    const want = Math.min(2 + state.day, 6);
    if (state.wolfTimer <= 0 && state.wolves.length < want) {
      spawnWolf(); state.wolfTimer = 5 + Math.random() * 4;
    }
  } else if (state.time >= 0.95 && state.wolves.length > 0) {
    state.wolves.length = 0;
  }
  for (const w of [...state.wolves]) {
    if (w.flash > 0) w.flash -= dt;
    if (w.biteCd > 0) w.biteCd -= dt;
    const d = dist(w, p);
    const fireNear = state.built.find((b) => b.kind === 'fire' && Math.hypot(b.x - w.x, b.y - w.y) < 120);
    if (fireNear && d > 60) {
      // Wolves circle the firelight instead of entering it.
      const a = Math.atan2(w.y - fireNear.y, w.x - fireNear.x) + dt * 0.7;
      w.x = fireNear.x + Math.cos(a) * 128; w.y = fireNear.y + Math.sin(a) * 128;
    } else if (d > 30) {
      w.x += (p.x - w.x) / d * 96 * dt;
      w.y += (p.y - w.y) / d * 96 * dt;
      collide(w, w.r);
    } else if (w.biteCd <= 0) {
      w.biteCd = 0.95;
      p.hp -= 8; p.hurtFlash = 0.25;
      sfx.hurt();
      floatText(p.x, p.y - 36, 'bitten! -8', '#ff9a8a');
      if (p.hp <= 0) return gameOver();
    }
  }

  for (const f of state.floats) { f.t += dt; f.y -= dt * 26; }
  state.floats = state.floats.filter((f) => f.t < 1.1);
  if (state.toastT > 0) {
    state.toastT -= dt;
    if (state.toastT <= 0) document.getElementById('toast').style.opacity = '0';
  }
  updateHud();
}

function gameOver() {
  state.mode = 'over';
  document.getElementById('over-stats').innerHTML =
    `You survived <b>${state.day - 1 + (state.time > 0.55 ? 1 : 0)} night${state.day > 1 ? 's' : ''}</b>, ` +
    `gathered <b>${state.gathered}</b> resources and slew <b>${state.kills}</b> wolves ` +
    `in ${Math.floor(state.elapsed / 60)}m ${Math.floor(state.elapsed % 60)}s.`;
  document.getElementById('over-screen').style.display = 'flex';
}

function updateHud() {
  const p = state.player;
  document.getElementById('hp-fill').style.width = Math.max(0, p.hp) + '%';
  document.getElementById('food-fill').style.width = Math.max(0, p.hunger) + '%';
  const icon = isNight() ? '🌙' : state.time > 0.45 ? '🌇' : '☀';
  document.getElementById('clock').textContent = `${icon} Day ${state.day} — ${phaseName()}`;
  document.getElementById('inv-wood').textContent = state.inv.wood;
  document.getElementById('inv-stone').textContent = state.inv.stone;
  document.getElementById('inv-berry').textContent = state.inv.berry;
  document.getElementById('inv-meat').textContent = state.inv.meat;
  const hint = nearestHint();
  document.getElementById('hint').innerHTML = hint;
}
function nearestHint() {
  const p = state.player;
  let best = null, bestD = 92;
  for (const n of state.world.nodes) {
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) { best = n; bestD = d; }
  }
  if (best) {
    if (best.kind === 'tree') return '🪓 Click / Space to chop this pine for <b>wood</b>';
    if (best.kind === 'rock') return '⛏ Click / Space to mine this boulder for <b>stone</b>';
    return best.berries > 0 ? '🫐 Click / Space to pick <b>berries</b>, then <b>E</b> to eat' : 'This bush is picked clean';
  }
  if (state.wolves.length) return '🐺 A wolf! <b>Click / Space</b> to swing your axe at it!';
  return 'Gather by day — <b>1</b> campfire (4🪵 2🪨), <b>2</b> wall (3🪵)';
}

// ---------------------------------------------------------------- render
function draw() {
  const p = state.player;
  cam.x = Math.max(0, Math.min(WORLD_W - W, p.x - W / 2));
  cam.y = Math.max(0, Math.min(WORLD_H - H, p.y - H / 2));
  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // Ground
  ctx.fillStyle = '#3d6034';
  ctx.fillRect(cam.x - 10, cam.y - 10, W + 20, H + 20);
  ctx.fillStyle = '#466b3a';
  for (let gx = Math.floor(cam.x / 130) * 130; gx < cam.x + W + 130; gx += 130)
    for (let gy = Math.floor(cam.y / 130) * 130; gy < cam.y + H + 130; gy += 130)
      if ((gx + gy) % 260 === 0) ctx.fillRect(gx, gy, 130, 130);
  // Pond
  const pond = state.world.pond;
  ctx.fillStyle = '#3f7ea6';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.r, pond.r * 0.82, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#57a3cc';
  ctx.beginPath(); ctx.ellipse(pond.x - 30, pond.y - 22, pond.r * 0.8, pond.r * 0.6, 0, 0, 7); ctx.fill();
  // Decor
  for (const d of state.world.decor) {
    if (d.x < cam.x - 20 || d.x > cam.x + W + 20 || d.y < cam.y - 20 || d.y > cam.y + H + 20) continue;
    if (d.kind === 'grass') {
      ctx.strokeStyle = '#527a43'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(d.x - 4, d.y); ctx.lineTo(d.x - 2, d.y - 9 * d.s);
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 1, d.y - 11 * d.s);
      ctx.moveTo(d.x + 4, d.y); ctx.lineTo(d.x + 5, d.y - 8 * d.s);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#e8e4f2';
      ctx.beginPath(); ctx.arc(d.x, d.y, 2.4 * d.s, 0, 7); ctx.fill();
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath(); ctx.arc(d.x, d.y, 1.2 * d.s, 0, 7); ctx.fill();
    }
  }

  // Builds, nodes, creatures — sorted by y for a light depth feel.
  const drawables = [];
  for (const b of state.built) drawables.push({ y: b.y, fn: () => drawBuild(b) });
  for (const n of state.world.nodes) drawables.push({ y: n.y, fn: () => drawNode(n) });
  for (const w of state.wolves) drawables.push({ y: w.y, fn: () => drawWolf(w) });
  drawables.push({ y: p.y, fn: drawPlayer });
  drawables.sort((a, b) => a.y - b.y).forEach((d) => d.fn());

  // Floating texts
  ctx.font = '700 14px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floats) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawNight();
}

function drawNode(n) {
  const shake = n.shake > 0 ? Math.sin(performance.now() / 28) * 3 : 0;
  ctx.save(); ctx.translate(n.x + shake, n.y);
  if (n.kind === 'tree') {
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(0, 8, 24, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#6d4a2f'; ctx.fillRect(-4, -6, 8, 16);
    const sway = Math.sin(performance.now() / 900 + n.sway) * 1.6;
    ctx.fillStyle = '#2c5a30';
    for (let i = 0; i < 3; i++) {
      const wdt = 34 - i * 8, yy = -12 - i * 13;
      ctx.beginPath();
      ctx.moveTo(-wdt / 2 + sway * i * 0.4, yy);
      ctx.lineTo(wdt / 2 + sway * i * 0.4, yy);
      ctx.lineTo(sway * (i + 1) * 0.4, yy - 24);
      ctx.closePath(); ctx.fill();
    }
  } else if (n.kind === 'rock') {
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(0, 8, 24, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#8d949c';
    ctx.beginPath();
    ctx.moveTo(-22, 8); ctx.lineTo(-14, -12); ctx.lineTo(2, -20); ctx.lineTo(18, -8); ctx.lineTo(22, 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a9b1b9';
    ctx.beginPath();
    ctx.moveTo(-14, -12); ctx.lineTo(2, -20); ctx.lineTo(8, -4); ctx.lineTo(-6, -2);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,.2)';
    ctx.beginPath(); ctx.ellipse(0, 6, 20, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#3f7a37';
    ctx.beginPath(); ctx.arc(-9, -4, 13, 0, 7); ctx.arc(9, -4, 13, 0, 7); ctx.arc(0, -13, 14, 0, 7); ctx.fill();
    if (n.berries > 0) {
      ctx.fillStyle = '#7a5fd0';
      const spots = [[-10, -8], [8, -14], [0, -4], [12, -2], [-4, -18]];
      for (let i = 0; i < n.berries + 1 && i < spots.length; i++) {
        ctx.beginPath(); ctx.arc(spots[i][0], spots[i][1], 3.4, 0, 7); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawBuild(b) {
  ctx.save(); ctx.translate(b.x, b.y);
  if (b.kind === 'wall') {
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(-24, 10, 48, 8);
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(-23, -20, 46, 34);
    ctx.fillStyle = '#9c7142';
    ctx.fillRect(-23, -20, 46, 10); ctx.fillRect(-23, -1, 46, 10);
    ctx.strokeStyle = '#5f4125'; ctx.lineWidth = 2;
    ctx.strokeRect(-23, -20, 46, 34);
    ctx.beginPath(); ctx.moveTo(-23, -10); ctx.lineTo(23, -10); ctx.moveTo(-23, 9); ctx.lineTo(23, 9); ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(0, 8, 26, 8, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#cfd6dd'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 2, 19, 0, 7); ctx.stroke();
    ctx.fillStyle = '#6d4a2f';
    ctx.save(); ctx.rotate(0.6); ctx.fillRect(-13, -3, 26, 6); ctx.restore();
    ctx.save(); ctx.rotate(-0.6); ctx.fillRect(-13, -3, 26, 6); ctx.restore();
    const fl = 1 + Math.sin(performance.now() / 90) * 0.16 + Math.sin(performance.now() / 37) * 0.07;
    ctx.fillStyle = '#e86a17';
    ctx.beginPath(); ctx.ellipse(0, -4, 9 * fl, 15 * fl, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath(); ctx.ellipse(0, -2, 5.5 * fl, 10 * fl, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.ellipse(0, 0, 2.6, 5 * fl, 0, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawWolf(w) {
  ctx.save(); ctx.translate(w.x, w.y);
  const p = state.player;
  const dir = Math.sign(p.x - w.x) || 1;
  ctx.scale(dir, 1);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(0, 8, 20, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = w.flash > 0 ? '#c9ced6' : '#6e7683';
  ctx.beginPath(); ctx.ellipse(0, 0, 19, 10, 0, 0, 7); ctx.fill(); // body
  ctx.beginPath(); ctx.arc(17, -6, 8, 0, 7); ctx.fill(); // head
  ctx.beginPath(); // snout
  ctx.moveTo(22, -4); ctx.lineTo(30, -1); ctx.lineTo(22, 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = w.flash > 0 ? '#c9ced6' : '#5d646f';
  ctx.beginPath(); // ears
  ctx.moveTo(11, -12); ctx.lineTo(14, -19); ctx.lineTo(17, -12); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(17, -13); ctx.lineTo(21, -19); ctx.lineTo(23, -12); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = w.flash > 0 ? '#c9ced6' : '#6e7683'; ctx.lineWidth = 4; // tail
  ctx.beginPath(); ctx.moveTo(-18, -2);
  ctx.quadraticCurveTo(-27, -8 + Math.sin(performance.now() / 200 + w.wob) * 3, -30, -2); ctx.stroke();
  ctx.fillStyle = '#ff5347'; // eyes
  ctx.beginPath(); ctx.arc(19, -7, 1.8, 0, 7); ctx.fill();
  ctx.restore();
  if (w.hp < 30) { // hp tick
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(w.x - 14, w.y - 26, 28, 4);
    ctx.fillStyle = '#e0564b'; ctx.fillRect(w.x - 14, w.y - 26, 28 * (w.hp / 30), 4);
  }
}

function drawPlayer() {
  const p = state.player;
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath(); ctx.ellipse(0, 10, 15, 5.5, 0, 0, 7); ctx.fill();
  // legs
  ctx.fillStyle = '#3c4657';
  ctx.fillRect(-8, 4, 6, 9); ctx.fillRect(2, 4, 6, 9);
  // body — a rust-red jacket
  ctx.fillStyle = p.hurtFlash > 0 ? '#e88' : '#b5502e';
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill();
  // head
  ctx.fillStyle = '#eec39a';
  ctx.beginPath(); ctx.arc(0, -4, 7.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#5f4125'; // cap
  ctx.beginPath(); ctx.arc(0, -7, 7.5, Math.PI, 0); ctx.fill();
  // axe, swung toward the mouse facing
  ctx.save();
  ctx.rotate(p.face);
  const swingA = p.swing > 0 ? -0.9 + (0.22 - p.swing) / 0.22 * 1.7 : -0.25;
  ctx.rotate(swingA);
  ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(26, 0); ctx.stroke();
  ctx.fillStyle = '#cfd6dd';
  ctx.beginPath();
  ctx.moveTo(22, -5); ctx.lineTo(30, -2); ctx.lineTo(30, 3); ctx.lineTo(22, 4);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawNight() {
  const dark = darkness();
  if (dark <= 0.01) return;
  ctx.fillStyle = `rgba(8, 10, 34, ${dark})`;
  ctx.fillRect(0, 0, W, H);
  drawNightOverlay(dark);
}

function drawNightOverlay(dark) {
  // Repaint a soft warm glow over the dark layer at light positions.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = (sx, sy, r, a) => {
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(255, 176, 84, ${a})`);
    g.addColorStop(1, 'rgba(255,176,84,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
  };
  const p = state.player;
  glow(p.x - cam.x, p.y - cam.y, 150, 0.12 * dark + 0.05);
  for (const b of state.built) {
    if (b.kind === 'fire') glow(b.x - cam.x, b.y - cam.y, 165, 0.22 * dark + 0.05);
  }
  // Wolf eyes burn through the dark — the threat stays readable at night.
  for (const w of state.wolves) {
    const dir = Math.sign(p.x - w.x) || 1;
    const ex = w.x - cam.x + 19 * dir, ey = w.y - cam.y - 7;
    ctx.fillStyle = 'rgba(255, 70, 55, 0.95)';
    ctx.beginPath(); ctx.arc(ex, ey, 2.1, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255, 70, 55, 0.28)';
    ctx.beginPath(); ctx.arc(ex, ey, 5.5, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
updateHud();
requestAnimationFrame(frame);

// Test/debug handles: lets automated play-tests drive and inspect the game.
window.__emberwild = state;
window.__emberwildCam = cam;
