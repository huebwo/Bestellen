// Schanzenprofil und Flugphysik. x = Sprungrichtung, y = Höhe, z = rechts. Alles in Metern und Sekunden.
export const RAD = Math.PI / 180;
const G = 9.81, RHO = 1.13;

export const HILLS = {
  gross: { id: 'gross', name: 'Großschanze', K: 125, HS: 140, x0: 0, y0: 0, gamma: 35, alpha: 11, r1: 92, table: 6.6, inrun: 91, lip: 3.2,
    slopes: [[0, 7], [12, 14], [30, 25], [52, 32], [74, 34.6], [100, 34], [112, 32.5], [126, 27.5], [142, 18], [158, 9], [174, 2], [186, -1], [205, -1.2], [260, .6], [330, 1.2]], meter: 1.8, base: 60, jump: 2.9, lift: .89 },
  flug: { id: 'flug', name: 'Skiflugschanze', K: 200, HS: 240, x0: -118, y0: 56, gamma: 35, alpha: 11.2, r1: 112, table: 7.6, inrun: 122, lip: 3.0,
    slopes: [[0, 8], [14, 15], [38, 25], [75, 32.5], [120, 35.2], [172, 34.6], [186, 32.6], [206, 27.5], [228, 19.5], [250, 10.5], [272, 3], [290, -1], [312, -1.2], [370, .6], [450, 1.2]], meter: 1.2, base: 120, jump: 2.8, lift: .86 }
};

function monotone(pts, x) {
  let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
  const [a, b] = [pts[i], pts[i + 1]], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))), s = t * t * (3 - 2 * t);
  return a[1] + (b[1] - a[1]) * (s * .5 + t * .5);
}

export class Hill {
  constructor(def) {
    Object.assign(this, def);
    // Aufsprunghang: Winkel integrieren
    const h = .25, X = [0], Y = [-this.lip], D = [0]; let y = -this.lip, d = 0;
    this.xmax = this.slopes.at(-1)[0];
    for (let x = h; x <= this.xmax; x += h) {
      const a = monotone(this.slopes, x - h / 2) * RAD; y -= Math.tan(a) * h; d += h / Math.cos(a); X.push(x); Y.push(y); D.push(d);
    }
    this.h = h; this.X = X; this.Y = Y; this.D = D;
    // Anlauf: Schanzentisch, Radius, Gerade. s = Abstand zur Kante entlang der Spur.
    const a = this.alpha * RAD, g = this.gamma * RAD, r = this.r1, t = this.table;
    this.arc = r * (g - a); this.len = this.inrun; this.straight = this.inrun - t - this.arc;
    const p1 = { x: -t * Math.cos(a), y: t * Math.sin(a) }, c = { x: p1.x + r * Math.sin(a), y: p1.y + r * Math.cos(a) };
    this._in = { a, g, r, t, p1, c, p2: { x: c.x - r * Math.sin(g), y: c.y - r * Math.cos(g) } };
  }
  _i(x) { const f = Math.min(this.X.length - 1.001, Math.max(0, x / this.h)), i = Math.floor(f); return [i, f - i]; }
  // relative Koordinaten (Kante = 0,0)
  y(x) { const [i, f] = this._i(x); return this.Y[i] + (this.Y[i + 1] - this.Y[i]) * f; }
  dist(x) { const [i, f] = this._i(x); return this.D[i] + (this.D[i + 1] - this.D[i]) * f; }
  slope(x) { return monotone(this.slopes, x) * RAD; }
  xAt(dist) { let a = 0, b = this.D.length - 1; while (b - a > 1) { const m = (a + b) >> 1; this.D[m] < dist ? a = m : b = m; } return (a + (dist - this.D[a]) / (this.D[b] - this.D[a])) * this.h; }
  track(s) { // Punkt im Anlauf, s Meter vor der Kante (darf > inrun sein für das Gerüst)
    const q = this._in;
    if (s <= q.t) return { x: -s * Math.cos(q.a), y: s * Math.sin(q.a), a: q.a };
    s -= q.t;
    if (s <= this.arc) { const a = q.a + s / q.r; return { x: q.c.x - q.r * Math.sin(a), y: q.c.y - q.r * Math.cos(a), a }; }
    s -= this.arc; return { x: q.p2.x - s * Math.cos(q.g), y: q.p2.y + s * Math.sin(q.g), a: q.g };
  }
}

export const MASS = 66;
// Auftriebs- und Widerstandsfläche in Abhängigkeit von der Haltung. lean: 0 = ideal, + = zu weit vorn, - = zu aufrecht
export function aero(lean, roll, build, brake, lift = 1) {
  const l = lean, back = Math.max(0, -l), fwd = Math.max(0, l);
  let L = .34 + .58 * build, D = .30 + .19 * build;
  L *= Math.max(.12, 1 - .34 * back * back - .15 * back - .30 * fwd * fwd - .07 * fwd);
  D *= 1 + .62 * back + .25 * back * back - .06 * Math.min(fwd, .6) + .20 * fwd * fwd;
  L *= 1 - .30 * Math.min(1.3, Math.abs(roll)) ** 1.5;
  L *= 1 - .42 * brake; D *= 1 + .55 * brake;
  return [L * lift, D];
}

export function flightStep(s, dt, hill, wind) {
  const sl = hill.slope(Math.max(0, s.x)), wx = -Math.cos(sl) * wind, wy = Math.sin(sl) * wind;
  const rx = s.vx - wx, ry = s.vy - wy, v = Math.hypot(rx, ry), [L, D] = aero(s.lean, s.roll, s.build, s.brake, hill.lift), k = RHO / 2 / MASS * v;
  s.vx += (-k * D * rx - k * L * ry) * dt; s.vy += (-G - k * D * ry + k * L * rx) * dt;
  s.x += s.vx * dt; s.y += s.vy * dt; s.v = Math.hypot(s.vx, s.vy);
}

export function inrunStep(s, dt, hill) {
  const p = hill.track(s.s), k = RHO / 2 / MASS * .235, mu = .035;
  s.v += (G * Math.sin(p.a) - mu * G * Math.cos(p.a) - k * s.v * s.v) * dt; if (s.v < 0) s.v = 0; s.s -= s.v * dt;
}
