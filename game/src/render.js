// render.js — every pixel of BridgeLab, drawn in code: sky, cliffs, river,
// stress-coloured beams, the test truck, particles, toolbar and HUD panels.

import { PARTS, TOOL_ORDER, VEHICLES } from './parts.js';
import { DECK_Y, RIVER_Y, gapEdges } from './levels.js';

export const W = 1280;
export const H = 720;
export const TOOLBAR_H = 64;
export const STATUS_H = 34;

// Toolbar buttons, laid out left to right after the logo. main.js hit-tests these rects.
export function toolbarButtons(state) {
  const buttons = [];
  let x = 216;
  for (const id of TOOL_ORDER) {
    const part = PARTS[id];
    buttons.push({ id: `tool:${id}`, x, y: 8, w: 96, h: 48, label: part.short, sub: `$${part.cost}`, key: part.key });
    x += 102;
  }
  x += 6;
  buttons.push({ id: 'test', x, y: 8, w: 92, h: 48, label: state.mode === 'test' ? '■ STOP' : '▶ TEST', sub: 'drive it', key: 'Space' });
  x += 98;
  buttons.push({ id: 'clear', x, y: 8, w: 80, h: 48, label: 'CLEAR', sub: 'rebuild', key: 'C' });
  return buttons;
}

function stressColor(stress) {
  // green -> amber -> red as a beam approaches its breaking point
  if (stress < 0.45) return `rgba(125, 208, 105, ${0.25 + stress})`;
  if (stress < 0.75) return `rgba(255, 210, 63, ${0.35 + stress * 0.5})`;
  return `rgba(255, 77, 77, ${0.45 + stress * 0.5})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawGame(ctx, s) {
  const { challenge, engine, builder, truck, particles } = s;
  const { left, right } = gapEdges(challenge);
  const t = s.time;

  // --- sky ---
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#7ec8f7');
  sky.addColorStop(0.55, '#bfe6fb');
  sky.addColorStop(1, '#e8f6ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // sun + drifting clouds
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(1120, 110, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 3; i++) {
    const cx = ((t * 12 + i * 430) % 1500) - 120;
    const cy = 70 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 64, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40, cy + 8, 44, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // distant hills
  ctx.fillStyle = '#8ec98f';
  ctx.beginPath();
  ctx.moveTo(0, DECK_Y);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, DECK_Y - 40 - Math.sin(x * 0.01 + 2) * 22);
  ctx.lineTo(W, DECK_Y); ctx.closePath(); ctx.fill();

  // --- river ---
  ctx.fillStyle = '#2f7fc9';
  ctx.fillRect(0, RIVER_Y, W, H - RIVER_Y);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const wx = ((t * 40 + i * 180) % 1400) - 60;
    const wy = RIVER_Y + 18 + (i % 3) * 26;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + 18, wy - 6, wx + 36, wy);
    ctx.stroke();
  }

  // --- cliffs ---
  drawCliff(ctx, 0, left, t);
  drawCliff(ctx, right, W, t);

  // gap depth markers: danger stripes on the cliff faces
  ctx.fillStyle = 'rgba(255,210,63,0.9)';
  ctx.fillRect(left - 6, DECK_Y, 6, 60);
  ctx.fillRect(right, DECK_Y, 6, 60);

  // --- build grid dots (build mode only) ---
  if (s.mode === 'build') {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let x = left - 80; x <= right + 80; x += 40) {
      for (let y = 140; y <= DECK_Y; y += 40) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
  }

  // --- beams, cables, joints ---
  for (const l of engine.links) {
    if (l.broken) continue;
    drawBeam(ctx, l);
  }
  for (const n of builder.allNodes()) {
    drawNode(ctx, n);
  }

  // --- ghost preview while dragging ---
  if (s.ghost && s.mode === 'build') {
    const part = PARTS[s.tool];
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = part.color;
    ctx.lineWidth = part.width || 4;
    ctx.beginPath();
    ctx.moveTo(s.ghost.from.x, s.ghost.from.y);
    ctx.lineTo(s.ghost.to.x, s.ghost.to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#1d2b3a';
    ctx.font = 'bold 14px system-ui, sans-serif';
    const len = Math.hypot(s.ghost.to.x - s.ghost.from.x, s.ghost.to.y - s.ghost.from.y);
    const cost = Math.max(1, Math.ceil(len / 40)) * part.cost;
    ctx.fillText(`$${cost}`, s.ghost.to.x + 10, s.ghost.to.y - 8);
    ctx.restore();
  }

  // --- truck ---
  if (truck) drawTruck(ctx, truck, s);

  // --- particles (debris, dust, splash, confetti) ---
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // --- wind / quake weather strip ---
  if (challenge.wind > 0 || challenge.quake > 0) {
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(29,43,58,0.85)';
    const label = `${challenge.wind > 0 ? '💨 WIND ' + challenge.wind : ''}${challenge.wind > 0 && challenge.quake > 0 ? '   ' : ''}${challenge.quake > 0 ? '🌋 QUAKE' : ''}`;
    ctx.fillText(label, 16, TOOLBAR_H + 26);
  }

  drawToolbar(ctx, s);
  drawSidePanel(ctx, s);
  drawStatusBar(ctx, s);
  if (s.mode === 'test') drawTestBanner(ctx, s);
  if (s.result) drawResultPanel(ctx, s);
}

function drawCliff(ctx, x0, x1, t) {
  // rock face with grass top
  ctx.fillStyle = '#8a6a4b';
  ctx.beginPath();
  ctx.moveTo(x0, DECK_Y);
  ctx.lineTo(x1, DECK_Y);
  ctx.lineTo(x1, RIVER_Y + 40);
  ctx.lineTo(x0, RIVER_Y + 40);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6d5238';
  for (let i = 0; i < 5; i++) {
    const rx = x0 + ((x1 - x0) * (i + 0.5)) / 5;
    ctx.fillRect(rx - 8, DECK_Y + 30 + (i % 2) * 40, 16, 60);
  }
  ctx.fillStyle = '#5da24a';
  ctx.fillRect(x0, DECK_Y - 8, x1 - x0, 12);
  ctx.fillStyle = '#7cc35e';
  ctx.fillRect(x0, DECK_Y - 8, x1 - x0, 4);
}

function drawBeam(ctx, l) {
  const part = PARTS[l.partId] || PARTS.wood;
  const { a, b } = l;
  ctx.save();
  ctx.lineCap = 'round';
  if (part.kind === 'cable') {
    ctx.strokeStyle = part.color;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    // sag: cables droop slightly
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 + 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke();
  } else {
    // wood grain / steel body
    ctx.strokeStyle = part.dark;
    ctx.lineWidth = part.width + 2;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = part.color;
    ctx.lineWidth = part.width;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    if (part.id === 'steel') {
      ctx.strokeStyle = part.light;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(a.x, a.y - 1); ctx.lineTo(b.x, b.y - 1); ctx.stroke();
    } else {
      ctx.strokeStyle = part.light;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // stress glow: the beam warns before it snaps
    if (l.stress > 0.3) {
      ctx.strokeStyle = stressColor(l.stress);
      ctx.lineWidth = part.width + 4;
      ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function drawNode(ctx, n) {
  ctx.save();
  if (n.anchor) {
    ctx.fillStyle = '#3a3f46';
    ctx.beginPath(); ctx.arc(n.x, n.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(n.x, n.y, 4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(n.x, n.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6d1f';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(n.x, n.y, 6, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawTruck(ctx, truck, s) {
  const p = truck.points;
  const body = truck.body;
  ctx.save();
  // body polygon (4 corners)
  ctx.fillStyle = body.color;
  ctx.beginPath();
  ctx.moveTo(p.bl.x, p.bl.y);
  ctx.lineTo(p.tl.x, p.tl.y);
  ctx.lineTo(p.tr.x, p.tr.y);
  ctx.lineTo(p.br.x, p.br.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // cab + cargo
  const cx = (p.tl.x + p.tr.x) / 2;
  const cy = (p.tl.y + p.tr.y) / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(cx + 8, cy - 18, 22, 18);
  ctx.fillStyle = '#1d2b3a';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(truck.label, cx - 26, cy + 4);
  // wheels with spinning spokes
  for (const w of [p.w1, p.w2]) {
    ctx.fillStyle = '#22262b';
    ctx.beginPath(); ctx.arc(w.x, w.y, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c8d0d8';
    ctx.beginPath(); ctx.arc(w.x, w.y, 7, 0, Math.PI * 2); ctx.fill();
    const a = truck.wheelAngle;
    ctx.strokeStyle = '#22262b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w.x - Math.cos(a) * 13, w.y - Math.sin(a) * 13);
    ctx.lineTo(w.x + Math.cos(a) * 13, w.y + Math.sin(a) * 13);
    ctx.stroke();
  }
  ctx.restore();
}

function drawToolbar(ctx, s) {
  const { builder, challenge } = s;
  ctx.fillStyle = '#1d2b3a';
  ctx.fillRect(0, 0, W, TOOLBAR_H);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('🌉 BRIDGELAB', 14, 26);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('build · test · break · rebuild', 14, 46);

  // tool buttons start after the logo (x=210)
  const buttons = toolbarButtons(s);
  for (const b of buttons) {
    const isTool = b.id.startsWith('tool:');
    const active = isTool && s.tool === b.id.slice(5);
    const isTest = b.id === 'test';
    ctx.fillStyle = active ? '#ffd23f' : isTest ? (s.mode === 'test' ? '#ff5d5d' : '#3fae5a') : '#2c3e50';
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.strokeStyle = active ? '#fff' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = active ? 2 : 1;
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.stroke();
    ctx.fillStyle = active ? '#1d2b3a' : '#fff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 22);
    if (b.sub) {
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = active ? '#4a3b00' : '#c8d6e5';
      ctx.fillText(b.sub, b.x + b.w / 2, b.y + 38);
    }
    if (b.key) {
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.textAlign = 'right';
      ctx.fillText(`[${b.key}]`, b.x + b.w - 6, b.y + 12);
      ctx.textAlign = 'center';
    }
    ctx.textAlign = 'left';
  }

  // budget + score, right side
  const bx = W - 300;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`💰 $${builder.budgetLeft} left`, W - 16, 26);
  ctx.fillStyle = builder.budgetLeft < 0 ? '#ff8a8a' : '#9fb3c8';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`spent $${builder.spent} / $${challenge.budget}   ★ ${s.score}`, W - 16, 46);
  ctx.textAlign = 'left';
}

function drawSidePanel(ctx, s) {
  const { challenge } = s;
  const x = 14;
  const y = TOOLBAR_H + 12;
  ctx.save();
  ctx.fillStyle = 'rgba(29,43,58,0.88)';
  roundRect(ctx, x, y, 250, 132, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`CHALLENGE ${challenge.id} / 12`, x + 14, y + 24);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(challenge.name, x + 14, y + 46);
  ctx.fillStyle = '#c8d6e5';
  ctx.font = '13px system-ui, sans-serif';
  const v = VEHICLES[challenge.vehicle];
  ctx.fillText(`🚛 Load: ${v.name} (${v.weight})`, x + 14, y + 68);
  ctx.fillText(`🎯 Par: ${challenge.par} beams · Gap ${challenge.gap}px`, x + 14, y + 88);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'italic 12px system-ui, sans-serif';
  ctx.fillText(challenge.hint, x + 14, y + 110);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('N / P — switch challenge', x + 14, y + 128);
  ctx.restore();
}

function drawStatusBar(ctx, s) {
  ctx.fillStyle = 'rgba(29,43,58,0.92)';
  ctx.fillRect(0, H - STATUS_H, W, STATUS_H);
  ctx.fillStyle = '#fff';
  ctx.font = '14px system-ui, sans-serif';
  const hint = s.mode === 'build'
    ? 'Drag from a bolt to another bolt to place a part · Click empty ground to add a joint · Keys 1–5 tools, Space = test'
    : s.mode === 'test'
      ? 'TEST RUN — watch the stress colours! Red beams are about to snap.'
      : 'Press Space to test again, C to clear, N for the next challenge.';
  ctx.fillText(s.builder.message || hint, 14, H - 11);
}

function drawTestBanner(ctx, s) {
  const { left, right } = gapEdges(s.challenge);
  const cx = s.truck ? (s.truck.points.w1.x + s.truck.points.w2.x) / 2 : left;
  const progress = Math.max(0, Math.min(1, (cx - left) / (right - left)));
  ctx.save();
  ctx.fillStyle = 'rgba(29,43,58,0.85)';
  roundRect(ctx, W / 2 - 190, TOOLBAR_H + 10, 380, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#3fae5a';
  roundRect(ctx, W / 2 - 180, TOOLBAR_H + 20, 360 * progress, 10, 5);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`🚛 CROSSING… ${Math.round(progress * 100)}%`, W / 2, TOOLBAR_H + 30);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawResultPanel(ctx, s) {
  const r = s.result;
  const cx = W / 2;
  // High on the screen, so the bridge you just built stays visible below.
  const cy = 210;
  ctx.save();
  ctx.fillStyle = 'rgba(10,18,28,0.35)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  roundRect(ctx, cx - 280, cy - 150, 560, 300, 16);
  ctx.fill();
  ctx.strokeStyle = r.win ? '#3fae5a' : '#ff5d5d';
  ctx.lineWidth = 5;
  roundRect(ctx, cx - 280, cy - 150, 560, 300, 16);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = r.win ? '#2c7a3f' : '#c0392b';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(r.win ? '🏆 BRIDGE HOLDS!' : '💥 BRIDGE FAILED', cx, cy - 100);
  ctx.fillStyle = '#1d2b3a';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(r.line, cx, cy - 64);
  ctx.font = 'bold 15px system-ui, sans-serif';
  const rows = [
    [`Score`, `${r.score}`],
    [`Parts used`, `${r.beams} beams · $${r.spent} spent`],
    [`Budget left`, `$${r.budgetLeft}`],
    [`Time`, `${r.seconds.toFixed(1)}s · ${r.broken} beam${r.broken === 1 ? '' : 's'} snapped`],
  ];
  let y = cy - 30;
  for (const [k, v] of rows) {
    ctx.fillStyle = '#5a6b7d';
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(k, cx - 220, y);
    ctx.fillStyle = '#1d2b3a';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(v, cx + 220, y);
    y += 30;
  }
  ctx.fillStyle = '#2c7a3f';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(r.win ? 'Press N — next challenge   ·   C — rebuild it cheaper' : 'Press C — rebuild stronger   ·   Space — try again', cx, cy + 116);
  ctx.restore();
}
