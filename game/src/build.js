// build.js — placement, snapping and the ghost preview: turning mouse drags
// into beams, cables and joints, and keeping the budget honest.

import { makeLink, makePoint } from './physics.js';
import { PARTS, beamCost } from './parts.js';
import { GRID, DECK_Y, gapEdges } from './levels.js';

export const SNAP = GRID;

export function snapToGrid(v) {
  return Math.round(v / SNAP) * SNAP;
}

// Anchor bolts baked into the cliff edges: fixed points a bridge can hang from.
export function buildAnchorPoints(engine, challenge) {
  const { left, right } = gapEdges(challenge);
  const anchors = [];
  const rows = [DECK_Y, DECK_Y - GRID, DECK_Y - 2 * GRID, DECK_Y - 3 * GRID];
  for (const y of rows) {
    for (const x of [left - GRID, left, right, right + GRID]) {
      const p = makePoint(x, y, true);
      p.anchor = true;
      engine.addPoint(p);
      anchors.push(p);
    }
  }
  // Tall tower anchors for suspension challenges (top corners).
  const towerY = DECK_Y - 4 * GRID;
  for (const x of [left - GRID, right + GRID]) {
    const p = makePoint(x, towerY, true);
    p.anchor = true;
    engine.addPoint(p);
    anchors.push(p);
  }
  return anchors;
}

export class Builder {
  constructor(engine, challenge) {
    this.engine = engine;
    this.challenge = challenge;
    this.nodes = [];      // free joint points (not anchors)
    this.beams = [];      // links placed by the player (or presets)
    this.anchors = buildAnchorPoints(engine, challenge);
    this.spent = 0;
    this.tool = 'wood';
    this.dragStart = null; // node where a drag began
    this.ghost = null;     // {from, to} preview while dragging
    this.message = '';
  }

  get budgetLeft() { return this.challenge.budget - this.spent; }

  allNodes() { return [...this.anchors, ...this.nodes]; }

  nearestNode(x, y, maxDist = 26) {
    let best = null;
    let bestD = maxDist;
    for (const n of this.allNodes()) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  nodeAtGrid(x, y) {
    const gx = snapToGrid(x);
    const gy = snapToGrid(y);
    if (gy > DECK_Y + GRID || gy < 100) return null;
    const { left, right } = gapEdges(this.challenge);
    if (gx < left - 2 * GRID || gx > right + 2 * GRID) return null;
    return { x: gx, y: gy };
  }

  addJoint(x, y) {
    const g = this.nodeAtGrid(x, y);
    if (!g) return null;
    const existing = this.nearestNode(g.x, g.y, 8);
    if (existing) return existing;
    if (this.spent + PARTS.joint.cost > this.challenge.budget) {
      this.message = 'Out of budget! Erase something first.';
      return null;
    }
    const p = makePoint(g.x, g.y, false);
    p.joint = true;
    this.engine.addPoint(p);
    this.nodes.push(p);
    this.spent += PARTS.joint.cost;
    return p;
  }

  // Place a beam/cable between two nodes. Returns the link or null.
  placeBeam(from, to, partId) {
    const part = PARTS[partId];
    if (!part || part.kind === 'joint' || part.kind === 'eraser') return null;
    if (from === to) return null;
    for (const l of this.beams) {
      if (!l.broken && ((l.a === from && l.b === to) || (l.a === to && l.b === from))) {
        this.message = 'Already connected.';
        return null;
      }
    }
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    if (len > 320) { this.message = 'Too long — split it with a joint.'; return null; }
    if (len < 12) return null;
    const cost = beamCost(part, len);
    if (this.spent + cost > this.challenge.budget) {
      this.message = 'Out of budget! Erase something first.';
      return null;
    }
    const link = makeLink(from, to, part.kind, part.strength);
    link.partId = partId;
    this.engine.addLink(link);
    this.beams.push(link);
    this.spent += cost;
    this.message = '';
    return link;
  }

  eraseAt(x, y) {
    // Erase the nearest beam first, else the nearest free joint.
    let best = null;
    let bestD = 16;
    for (const l of this.beams) {
      if (l.broken) continue;
      const mx = (l.a.x + l.b.x) / 2;
      const my = (l.a.y + l.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bestD) { bestD = d; best = l; }
    }
    if (best) {
      const part = PARTS[best.partId];
      const refund = Math.floor(beamCost(part, best.rest) / 2);
      this.engine.removeLink(best);
      this.beams.splice(this.beams.indexOf(best), 1);
      this.spent = Math.max(0, this.spent - refund);
      this.message = `Removed — refunded $${refund}.`;
      return true;
    }
    const n = this.nearestNode(x, y, 20);
    if (n && !n.anchor) {
      const attached = this.beams.filter((l) => l.a === n || l.b === n);
      for (const l of attached) this.engine.removeLink(l);
      this.beams = this.beams.filter((l) => l.a !== n && l.b !== n);
      this.engine.points.splice(this.engine.points.indexOf(n), 1);
      this.nodes.splice(this.nodes.indexOf(n), 1);
      this.spent = Math.max(0, this.spent - 2);
      this.message = 'Joint removed.';
      return true;
    }
    return false;
  }

  // Remove broken links from the beam list (they stay as debris in the world).
  pruneBroken() {
    this.beams = this.beams.filter((l) => !l.broken);
  }

  get brokenCount() {
    return this.engine.links.filter((l) => l.broken && l.partId).length;
  }

  clearAll() {
    for (const l of [...this.beams]) this.engine.removeLink(l);
    for (const n of [...this.nodes]) this.engine.points.splice(this.engine.points.indexOf(n), 1);
    this.beams = [];
    this.nodes = [];
    this.spent = 0;
    this.message = 'Cleared. Build again!';
  }
}
