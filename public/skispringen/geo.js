import * as THREE from 'three';
// kleine Geometrien (nicht indiziert zusammengeführt)
export function mergeGeometries(list) {
  const P = [], N = [], U = []; for (let g of list) { if (g.index) g = g.toNonIndexed(); const n = g.getAttribute('position').count; P.push(g.getAttribute('position').array); N.push(g.getAttribute('normal').array); U.push(g.getAttribute('uv')?.array || new Float32Array(n * 2)); }
  const cat = (l, k) => { const o = new Float32Array(l.reduce((a, b) => a + b.length, 0)); let i = 0; for (const a of l) { o.set(a, i); i += a.length; } return new THREE.BufferAttribute(o, k); };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', cat(P, 3)); g.setAttribute('normal', cat(N, 3)); g.setAttribute('uv', cat(U, 2)); return g;
}
