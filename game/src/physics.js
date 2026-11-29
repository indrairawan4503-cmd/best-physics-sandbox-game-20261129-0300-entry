// physics.js — a small original 2D verlet physics engine for BridgeLab.
// Rigid points, breakable beam/cable constraints, circle-vs-segment collision.
// No libraries: gravity, verlet integration, distance constraints, stress.

export const GRAVITY = 900; // px / s^2

export function makePoint(x, y, fixed = false) {
  return { x, y, px: x, py: y, fx: 0, fy: 0, fixed, invMass: fixed ? 0 : 1 };
}

// A beam holds its length in both directions and snaps under overload.
// A cable only resists stretching (it goes slack under compression).
// A strut is a stiff beam used inside the test vehicle.
export function makeLink(a, b, kind, strength) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b, kind, strength,
    rest: Math.hypot(dx, dy),
    broken: false,
    stress: 0,      // 0..1, smoothed overload ratio (drives colour + snap)
    strain: 0,      // signed length error this step
  };
}

export class VerletEngine {
  constructor() {
    this.points = [];
    this.links = [];
    this.segments = []; // static collision segments {x1,y1,x2,y2, ground:boolean}
    this.wind = 0;      // lateral acceleration, px/s^2 (challenge weather)
    this.shake = 0;     // quake amplitude, px/s^2 jitter
    this.time = 0;
  }

  addPoint(p) { this.points.push(p); return p; }
  addLink(l) { this.links.push(l); return l; }
  addSegment(s) { this.segments.push(s); return s; }

  removeLink(l) {
    const i = this.links.indexOf(l);
    if (i >= 0) this.links.splice(i, 1);
  }

  // One fixed step. Substeps keep stiff bridges stable under a heavy truck.
  step(dt, rand) {
    const sub = 2;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      this.integrate(h, rand);
      for (let i = 0; i < 4; i++) this.solveConstraints();
      this.collidePoints();
    }
    this.measureStress();
    this.time += dt;
  }

  integrate(h, rand) {
    const damp = 0.999;
    const shakeX = this.shake ? (rand() * 2 - 1) * this.shake : 0;
    for (const p of this.points) {
      if (p.fixed) continue;
      const vx = (p.x - p.px) * damp;
      const vy = (p.y - p.py) * damp;
      p.px = p.x; p.py = p.y;
      p.x += vx + (p.fx + this.wind + shakeX) * h * h;
      p.y += vy + (p.fy + GRAVITY) * h * h;
      p.fx = 0; p.fy = 0;
    }
  }

  solveConstraints() {
    for (const l of this.links) {
      if (l.broken) continue;
      const { a, b } = l;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - l.rest) / dist;
      // Cables go slack when compressed: they never push points apart.
      if (l.kind === 'cable' && diff < 0) continue;
      const w = a.invMass + b.invMass;
      if (w === 0) continue;
      // Soft beams stretch visibly under load, so strain (and snapping) is real.
      const stiff = l.kind === 'strut' ? 1 : l.kind === 'cable' ? 0.8 : 0.35;
      const corr = diff * stiff;
      const ax = dx * corr * (a.invMass / w);
      const ay = dy * corr * (a.invMass / w);
      const bx = dx * corr * (b.invMass / w);
      const by = dy * corr * (b.invMass / w);
      if (!a.fixed) { a.x += ax; a.y += ay; }
      if (!b.fixed) { b.x -= bx; b.y -= by; }
    }
  }

  // Push points out of static segments (cliffs, ground, river banks).
  collidePoints() {
    for (const p of this.points) {
      if (p.fixed) continue;
      for (const s of this.segments) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t;
        const cy = s.y1 + dy * t;
        const ox = p.x - cx;
        const oy = p.y - cy;
        const d = Math.hypot(ox, oy);
        const r = p.radius || 0;
        if (d < r && d > 0.0001) {
          const push = (r - d);
          p.x += (ox / d) * push;
          p.y += (oy / d) * push;
          // ground friction: mild, per substep — wheels must still roll.
          // (A harsh factor here kills all drive: it compounds every substep.)
          if (s.ground) {
            const vx = p.x - p.px;
            p.px = p.x - vx * 0.98;
          }
        } else if (d <= 0.0001 && r > 0) {
          p.y -= r;
        }
      }
    }
  }

  // Circle (wheel) vs beam segment: the wheel treats near-horizontal beams as
  // a road deck and rests on top of them. Platform-style (vertical only) on
  // purpose: pushing a wheel out along a steep diagonal, or wedging it between
  // two sagging beams, ejects it into the air like a watermelon seed.
  // `load` is the wheel's weight: resting on a beam pushes the beam's ends
  // down, so the bridge genuinely carries the truck — and can snap under it.
  collideCircleWithLinks(circle, radius, load = 0) {
    let grounded = false;
    for (const l of this.links) {
      if (l.broken || l.kind === 'cable') continue;
      const ax = l.a.x, ay = l.a.y, bx = l.b.x, by = l.b.y;
      // only near-horizontal beams are drivable road; diagonals are scenery
      if (Math.abs(ay - by) > 0.45 * Math.abs(ax - bx)) continue;
      const minX = Math.min(ax, bx) - radius;
      const maxX = Math.max(ax, bx) + radius;
      if (circle.x < minX || circle.x > maxX) continue;
      const t = Math.abs(bx - ax) < 0.001 ? 0.5 : (circle.x - ax) / (bx - ax);
      const ySeg = ay + (by - ay) * Math.max(0, Math.min(1, t));
      // wheel above the beam, bottom dipping into it: rest on top
      if (circle.y < ySeg && circle.y + radius > ySeg) {
        circle.y = ySeg - radius;
        // rolling friction: gentle, or the truck can never build speed
        const vx = circle.x - circle.px;
        circle.px = circle.x - vx * 0.99;
        grounded = true;
        // the beam carries the wheel: push its ends down, split by position
        const tc = Math.max(0, Math.min(1, t));
        l.a.fy += load * (1 - tc);
        l.b.fy += load * tc;
      }
    }
    return grounded;
  }

  // Stress = how far a link is stretched past its rest length, smoothed.
  // Returns links that snapped this step (so the game can burst particles).
  measureStress() {
    const snapped = [];
    for (const l of this.links) {
      if (l.broken) continue;
      const dx = l.b.x - l.a.x;
      const dy = l.b.y - l.a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const strain = (dist - l.rest) / l.rest;
      l.strain = strain;
      const overload = Math.max(0, Math.abs(strain) / l.strength);
      l.stress = l.stress * 0.85 + Math.min(1.4, overload) * 0.15;
      if (Math.abs(strain) > l.strength) {
        l.broken = true;
        l.stress = 1;
        snapped.push(l);
      }
    }
    return snapped;
  }
}
