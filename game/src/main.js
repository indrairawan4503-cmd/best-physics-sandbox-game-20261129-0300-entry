// main.js — BridgeLab game loop: build mode, load-test mode, results, input,
// and the deterministic ?shot= scenes the screenshots are taken from.

import { VerletEngine, makePoint, makeLink } from './physics.js';
import { Builder, snapToGrid } from './build.js';
import { PARTS, VEHICLES } from './parts.js';
import { CHALLENGES, challengeById, gapEdges, scoreRun, DECK_Y, RIVER_Y } from './levels.js';
import { drawGame, toolbarButtons, W, H } from './render.js';
import { SoundBank } from './audio.js';
import { mulberry32, hashSeed } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = W;
canvas.height = H;

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
const SEED = parseInt(params.get('seed') || '1', 10) || 1;
const rand = mulberry32(hashSeed(`bridgelab-${SHOT}-${SEED}`));

const sounds = new SoundBank();
let muted = false;

const state = {
  challenge: CHALLENGES[2], // default: Truck Route
  mode: 'build', // build | test | result
  engine: null,
  builder: null,
  truck: null,
  particles: [],
  score: 0,
  result: null,
  time: 0,
  testTime: 0,
  mouse: { x: 0, y: 0, down: false },
  ghost: null,
  tool: 'wood',
  shotFrozen: false,
};

function setupChallenge(challenge) {
  state.challenge = challenge;
  state.engine = new VerletEngine();
  state.engine.wind = challenge.wind;
  state.engine.shake = challenge.quake;
  const { left, right } = gapEdges(challenge);
  // Static collision: cliff tops, cliff walls, river bed.
  state.engine.addSegment({ x1: -50, y1: DECK_Y, x2: left, y2: DECK_Y, ground: true });
  state.engine.addSegment({ x1: left, y1: DECK_Y, x2: left, y2: RIVER_Y + 60, ground: false });
  state.engine.addSegment({ x1: right, y1: DECK_Y, x2: right, y2: RIVER_Y + 60, ground: false });
  state.engine.addSegment({ x1: right, y1: DECK_Y, x2: W + 50, y2: DECK_Y, ground: true });
  state.engine.addSegment({ x1: -50, y1: RIVER_Y + 60, x2: W + 50, y2: RIVER_Y + 60, ground: true });
  state.builder = new Builder(state.engine, challenge);
  state.truck = null;
  state.particles = [];
  state.result = null;
  state.mode = 'build';
  state.testTime = 0;
  state.ghost = null;
}

// ---- the test vehicle: a truck of verlet points and struts ----
function spawnTruck() {
  const challenge = state.challenge;
  const vehicle = VEHICLES[challenge.vehicle];
  const { left } = gapEdges(challenge);
  const engine = state.engine;
  const x0 = left - 150;
  const top = DECK_Y - 50;
  const inv = 1 / vehicle.load;
  const mk = (x, y, r) => {
    const p = makePoint(x, y, false);
    p.invMass = inv;
    p.radius = r;
    engine.addPoint(p);
    return p;
  };
  const tl = mk(x0, top, 8);
  const tr = mk(x0 + 88, top, 8);
  const br = mk(x0 + 88, top + 26, 8);
  const bl = mk(x0, top + 26, 8);
  const w1 = mk(x0 + 20, DECK_Y - 16, 16);
  const w2 = mk(x0 + 68, DECK_Y - 16, 16);
  w1.invMass = 0.8 * inv;
  w2.invMass = 0.8 * inv;
  const links = [];
  const strut = (a, b) => {
    const l = makeLink(a, b, 'strut', 1);
    engine.addLink(l);
    links.push(l);
    return l;
  };
  strut(tl, tr); strut(tr, br); strut(br, bl); strut(bl, tl);
  strut(tl, br); strut(tr, bl);
  strut(bl, w1); strut(br, w2); strut(tl, w1); strut(tr, w2);
  state.truck = {
    points: { tl, tr, br, bl, w1, w2 },
    links, body: vehicle, label: vehicle.name.toUpperCase(),
    wheelAngle: 0, grounded: false,
  };
  return state.truck;
}

function removeTruck() {
  if (!state.truck) return;
  const engine = state.engine;
  for (const l of state.truck.links) engine.removeLink(l);
  for (const p of Object.values(state.truck.points)) {
    const i = engine.points.indexOf(p);
    if (i >= 0) engine.points.splice(i, 1);
  }
  state.truck = null;
}

// ---- particles: debris, dust, splash, confetti ----
function burst(x, y, color, n, speed = 160) {
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2;
    const v = speed * (0.3 + rand() * 0.7);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.9, maxLife: 0.9, size: 3 + rand() * 5, color,
    });
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.vy += 500 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0 && p.y < H + 40);
}

// ---- one physics step: engine, wheels, win/fail ----
function stepSim(dt) {
  const { engine, truck, challenge } = state;
  const { left, right } = gapEdges(challenge);
  if (truck && state.mode === 'test') {
    // drive: engine force on grounded wheels, capped at top speed
    const v = truck.body;
    for (const w of [truck.points.w1, truck.points.w2]) {
      const vx = w.x - w.px;
      if (truck.grounded && vx * 60 < v.topSpeed) w.fx += v.engine;
    }
  }
  engine.step(dt, rand);
  if (truck) {
    let grounded = false;
    for (const w of [truck.points.w1, truck.points.w2]) {
      if (engine.collideCircleWithLinks(w, 16, 10000 * truck.body.load)) grounded = true;
      if (w.y > DECK_Y - 18 && (w.x < left + 2 || w.x > right - 2)) grounded = true;
    }
    truck.grounded = grounded;
    const vx = (truck.points.w1.x - truck.points.w1.px) + (truck.points.w2.x - truck.points.w2.px);
    truck.wheelAngle += (vx / 2) * dt * 60 * 0.05;
    // dust puffs under rolling wheels
    if (grounded && rand() < 0.3) {
      const w = rand() < 0.5 ? truck.points.w1 : truck.points.w2;
      state.particles.push({
        x: w.x, y: w.y + 14, vx: -20 - rand() * 30, vy: -20 - rand() * 20,
        life: 0.5, maxLife: 0.5, size: 4, color: '#c9b18a',
      });
    }
  }
  // snapped beams burst into debris
  const snapped = engine.links.filter((l) => l.broken && !l.counted);
  for (const l of snapped) {
    l.counted = true;
    const mx = (l.a.x + l.b.x) / 2;
    const my = (l.a.y + l.b.y) / 2;
    burst(mx, my, (PARTS[l.partId] || PARTS.wood).color, 10);
    if (!state.shotFrozen) sounds.snap();
    state.builder.pruneBroken();
  }
  if (state.mode === 'test' && truck && !state.suppressEnd) {
    state.testTime += dt;
    const cx = (truck.points.w1.x + truck.points.w2.x) / 2;
    const inWater = Object.values(truck.points).some((p) => p.y > RIVER_Y + 5);
    if (inWater) {
      burst(cx, RIVER_Y, '#7ec8f7', 26, 220);
      sounds.splash();
      endTest(false, 'The truck went for a swim. Build it stronger!');
    } else if (cx > right + 40) {
      endTest(true, `${truck.body.name} rolled straight across the gap!`);
    } else if (state.testTime > 75) {
      endTest(false, 'Out of time — the truck never made it across.');
    }
  }
}

function endTest(win, line) {
  state.mode = 'result';
  const b = state.builder;
  const seconds = state.testTime;
  const score = win ? scoreRun(state.challenge, b.spent, seconds, b.brokenCount) : 0;
  if (win) {
    state.score += score;
    sounds.win();
    const { right } = gapEdges(state.challenge);
    for (let i = 0; i < 5; i++) burst(right - 60 + rand() * 160, 200 + rand() * 120, ['#ffd23f', '#3fae5a', '#e4572e', '#2e86e4'][i % 4], 12, 200);
  } else {
    sounds.fail();
  }
  state.result = {
    win, line, score,
    beams: b.beams.length, spent: b.spent,
    budgetLeft: b.budgetLeft, seconds, broken: b.brokenCount,
  };
  statusEl.textContent = line;
}

// ---- preset bridges (used by shot scenes) ----
function presetBeam(b, x1, y1, x2, y2, partId) {
  const findOrMake = (x, y) => {
    const n = b.nearestNode(x, y, 6);
    if (n) return n;
    const p = makePoint(x, y, false);
    p.joint = true;
    state.engine.addPoint(p);
    b.nodes.push(p);
    return p;
  };
  const a = findOrMake(x1, y1);
  const c = findOrMake(x2, y2);
  if (!a.anchor) a.fixed = false;
  if (!c.anchor) c.fixed = false;
  const part = PARTS[partId];
  const link = makeLink(a, c, part.kind, part.strength);
  link.partId = partId;
  state.engine.addLink(link);
  b.beams.push(link);
  return link;
}

function presetTruss(b, challenge, style) {
  const { left, right } = gapEdges(challenge);
  const deck = DECK_Y;
  const top = DECK_Y - 80;
  const xs = [];
  for (let x = left; x <= right; x += 40) xs.push(x);
  // deck beams
  for (let i = 0; i < xs.length - 1; i++) presetBeam(b, xs[i], deck, xs[i + 1], deck, style === 'weak' ? 'wood' : 'steel');
  if (style === 'weak') return; // deck only: it will snap under the hauler
  // top chord + diagonals (Warren truss)
  for (let i = 0; i < xs.length - 1; i += 2) {
    const x = xs[i];
    presetBeam(b, x, deck, x + 40, top, 'wood');
    presetBeam(b, x + 40, top, x + 80 <= right ? x + 80 : right, deck, 'wood');
  }
  for (let i = 0; i < xs.length - 2; i += 2) {
    presetBeam(b, xs[i] + 40, top, xs[i + 2] + 40 > right ? right : xs[i + 2] + 40, top, 'cable');
  }
}

function presetSuspension(b, challenge) {
  const { left, right } = gapEdges(challenge);
  const deck = DECK_Y;
  const towerTop = DECK_Y - 160;
  // two towers
  presetBeam(b, left + 40, deck, left + 40, towerTop, 'steel');
  presetBeam(b, right - 40, deck, right - 40, towerTop, 'steel');
  // main cable + suspenders + deck
  for (let x = left; x < right; x += 40) {
    presetBeam(b, x, deck, x + 40, deck, 'wood');
  }
  for (let x = left; x <= right; x += 40) {
    const sag = towerTop + Math.abs(x - 640) * 0.18;
    presetBeam(b, x, sag, x, deck, 'cable');
  }
  presetBeam(b, left + 40, towerTop, right - 40, towerTop, 'cable');
}

// ---- deterministic shot scenes ----
function applyShot() {
  if (!SHOT) return;
  if (SHOT === 'cover') {
    setupChallenge(CHALLENGES[2]); // Truck Route
    presetTruss(state.builder, state.challenge, 'full');
    spawnTruck();
    state.mode = 'test';
    // run until the truck is mid-gap, then freeze
    state.suppressEnd = true;
    for (let i = 0; i < 400; i++) {
      stepSim(1 / 60);
      const cx = (state.truck.points.w1.x + state.truck.points.w2.x) / 2;
      const { left, right } = gapEdges(state.challenge);
      if (cx > left + (right - left) * 0.45) break;
    }
    state.suppressEnd = false;
    state.shotFrozen = true;
  } else if (SHOT === 'build') {
    setupChallenge(CHALLENGES[0]); // First Span
    state.tool = 'steel';
    const b = state.builder;
    const { left } = gapEdges(state.challenge);
    presetBeam(b, left, DECK_Y, left + 40, DECK_Y, 'wood');
    presetBeam(b, left + 40, DECK_Y, left + 80, DECK_Y, 'wood');
    presetBeam(b, left, DECK_Y, left + 40, DECK_Y - 40, 'wood');
    // ghost preview: a steel beam reaching across the gap
    const from = b.nearestNode(left + 80, DECK_Y, 8);
    state.ghost = { from, to: { x: left + 120, y: DECK_Y - 40 } };
    state.mouse = { x: left + 120, y: DECK_Y - 40, down: true };
    state.shotFrozen = true;
  } else if (SHOT === 'collapse') {
    setupChallenge(CHALLENGES[4]); // Heavy Haul
    presetTruss(state.builder, state.challenge, 'weak');
    spawnTruck();
    state.mode = 'test';
    state.suppressEnd = true;
    for (let i = 0; i < 700; i++) {
      stepSim(1 / 60);
      if (state.builder.brokenCount >= 1) {
        for (let j = 0; j < 25; j++) stepSim(1 / 60);
        break;
      }
    }
    state.suppressEnd = false;
    state.shotFrozen = true;
  } else if (SHOT === 'result') {
    setupChallenge(CHALLENGES[2]);
    presetSuspension(state.builder, state.challenge);
    spawnTruck();
    // park the truck on the far cliff, bridge standing, clear of the panel
    const { right } = gapEdges(state.challenge);
    const t = state.truck.points;
    const dx = right + 190 - t.w1.x;
    for (const p of Object.values(t)) { p.x += dx; p.px += dx; }
    state.mode = 'result';
    state.result = {
      win: true, line: 'The delivery truck rolled straight across!',
      score: 1284, beams: 18, spent: 486, budgetLeft: 164, seconds: 12.4, broken: 0,
    };
    for (let i = 0; i < 6; i++) burst(260 + rand() * 760, 150 + rand() * 110, ['#ffd23f', '#3fae5a', '#e4572e'][i % 3], 10, 160);
    state.shotFrozen = true;
  }
}

// ---- input ----
function toLogical(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
  };
}

function toolbarHit(x, y) {
  for (const b of toolbarButtons(state)) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}

canvas.addEventListener('mousedown', (e) => {
  sounds.ensure();
  const { x, y } = toLogical(e);
  state.mouse = { x, y, down: true };
  const hit = toolbarHit(x, y);
  if (hit) {
    handleToolbar(hit);
    return;
  }
  if (y < TOOLBAR_H || y > H - STATUS_H || state.mode !== 'build') return;
  const b = state.builder;
  if (state.tool === 'eraser') {
    if (b.eraseAt(x, y)) sounds.click();
    return;
  }
  const node = b.nearestNode(x, y, 26);
  if (node) {
    b.dragStart = node;
  } else {
    const joint = b.addJoint(x, y);
    if (joint) {
      b.dragStart = joint;
      sounds.place();
    }
  }
});

canvas.addEventListener('mousemove', (e) => {
  const { x, y } = toLogical(e);
  state.mouse = { x, y, down: state.mouse.down };
  const b = state.builder;
  if (state.mouse.down && b.dragStart && state.mode === 'build') {
    const target = b.nearestNode(x, y, 26)
      || b.nodeAtGrid(x, y)
      || { x: snapToGrid(x), y: snapToGrid(y) };
    state.ghost = { from: b.dragStart, to: target };
  } else {
    state.ghost = null;
  }
});

canvas.addEventListener('mouseup', (e) => {
  const { x, y } = toLogical(e);
  state.mouse = { x, y, down: false };
  const b = state.builder;
  if (b.dragStart && state.ghost && state.mode === 'build' && state.tool !== 'eraser') {
    const target = b.nearestNode(x, y, 26);
    if (target && target !== b.dragStart) {
      const link = b.placeBeam(b.dragStart, target, state.tool);
      if (link) {
        // a joint becomes free-floating physics once it carries a beam
        for (const n of [b.dragStart, target]) if (!n.anchor) n.fixed = false;
        sounds.place();
      }
    }
  }
  b.dragStart = null;
  state.ghost = null;
});

function handleToolbar(id) {
  sounds.click();
  if (id.startsWith('tool:')) {
    state.tool = id.slice(5);
    return;
  }
  if (id === 'test') {
    if (state.mode === 'test') stopTest();
    else startTest();
  }
  if (id === 'clear') {
    removeTruck();
    state.builder.clearAll();
    state.result = null;
    state.mode = 'build';
  }
}

function startTest() {
  if (state.builder.beams.length === 0) {
    state.builder.message = 'Build something first — drag between the bolts!';
    return;
  }
  removeTruck();
  state.result = null;
  state.mode = 'test';
  state.testTime = 0;
  spawnTruck();
  sounds.tone(440, 0.15, 'triangle', 0.1, 660);
}

function stopTest() {
  removeTruck();
  state.mode = 'build';
  state.result = null;
}

window.addEventListener('keydown', (e) => {
  if (e.key >= '1' && e.key <= '5') {
    state.tool = ['wood', 'steel', 'cable', 'joint', 'eraser'][parseInt(e.key, 10) - 1];
  } else if (e.key === ' ') {
    e.preventDefault();
    if (state.mode === 'test') stopTest();
    else startTest();
  } else if (e.key === 'c' || e.key === 'C') {
    removeTruck();
    state.builder.clearAll();
    state.result = null;
    state.mode = 'build';
  } else if (e.key === 'n' || e.key === 'N') {
    const next = challengeById(((state.challenge.id % 12) + 1));
    setupChallenge(next);
  } else if (e.key === 'p' || e.key === 'P') {
    const prev = challengeById(((state.challenge.id + 10) % 12) + 1);
    setupChallenge(prev);
  } else if (e.key === 'm' || e.key === 'M') {
    muted = !muted;
    sounds.muted = muted;
  }
});

// ---- main loop ----
let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!state.shotFrozen) {
    state.time += dt;
    acc += dt;
    let steps = 0;
    while (acc >= 1 / 60 && steps < 3) {
      stepSim(1 / 60);
      acc -= 1 / 60;
      steps++;
    }
    updateParticles(dt);
  }
  drawGame(ctx, {
    challenge: state.challenge,
    engine: state.engine,
    builder: state.builder,
    truck: state.truck,
    particles: state.particles,
    mode: state.mode,
    score: state.score,
    result: state.result,
    time: state.time,
    tool: state.tool,
    ghost: state.ghost,
    mouse: state.mouse,
  });
  requestAnimationFrame(frame);
}

setupChallenge(state.challenge);
applyShot();
requestAnimationFrame(frame);
