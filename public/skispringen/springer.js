// Skispringer: Netz mit Skelett, Haltungen, Ski
import * as THREE from 'three';
import { lit } from './licht.js';
const D = Math.PI / 180, Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const b64 = (s, T) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); };

// Haltungen: Winkel der Körperteile gegen die Senkrechte (Grad, + = nach vorn schwingend), bezogen auf die Skiebene
// p Becken, w Wirbel, c Brust, n Hals, k Kopf; tl/tr Oberschenkel, sl/sr Unterschenkel, fl/fr Fuß; ul/ur Oberarm, vl/vr Unterarm
// al/ar Arm abspreizen, bl/br Bein abspreizen, yl/yr Ski ausdrehen, ol/or Ski kanten, el/er Ski-Anstellung gegen Fuß
const P = {
  sitz: { p: -14, w: -20, c: -24, n: -16, k: -8, tl: 74, tr: 74, sl: -4, sr: -4, fl: 0, fr: 0, ul: -30, ur: -30, vl: -8, vr: -8, al: 15, ar: 15, bl: 2, br: 2, yl: 0, yr: 0, ol: 0, or: 0, el: 0, er: 0 },
  hocke: { p: -66, w: -80, c: -90, n: -58, k: -24, tl: 66, tr: 66, sl: -40, sr: -40, fl: 0, fr: 0, ul: -92, ur: -92, vl: -90, vr: -90, al: 0, ar: 0, bl: 0, br: 0, yl: 0, yr: 0, ol: 0, or: 0, el: 0, er: 0 },
  streck: { p: -44, w: -48, c: -52, n: -36, k: -18, tl: -10, tr: -10, sl: -36, sr: -36, fl: -4, fr: -4, ul: -66, ur: -66, vl: -58, vr: -58, al: 10, ar: 10, bl: 1, br: 1, yl: 1, yr: 1, ol: 0, or: 0, el: 4, er: 4 },
  flug: { p: -62, w: -67, c: -72, n: -52, k: -30, tl: -52, tr: -52, sl: -57, sr: -57, fl: -30, fr: -30, ul: -70, ur: -70, vl: -64, vr: -64, al: 17, ar: 17, bl: 7, br: 7, yl: 17, yr: 17, ol: 5, or: 5, el: 27, er: 27 },
  auf: { p: -30, w: -33, c: -36, n: -24, k: -14, tl: -14, tr: -14, sl: -40, sr: -40, fl: -8, fr: -8, ul: -34, ur: -34, vl: -26, vr: -26, al: 52, ar: 52, bl: 5, br: 5, yl: 9, yr: 9, ol: 8, or: 8, el: 8, er: 8 },
  tele: { p: -13, w: -11, c: -9, n: -8, k: -10, tl: 56, tr: -8, sl: -20, sr: -76, fl: 0, fr: -30, ul: -4, ur: -4, vl: 2, vr: 2, al: 84, ar: 84, bl: 2, br: 2, yl: 0, yr: 0, ol: 0, or: 0, el: 0, er: 30 },
  zwei: { p: -34, w: -36, c: -36, n: -22, k: -12, tl: 62, tr: 62, sl: -34, sr: -34, fl: 0, fr: 0, ul: 34, ur: 34, vl: 52, vr: 52, al: 56, ar: 56, bl: 6, br: 6, yl: 0, yr: 0, ol: 0, or: 0, el: 0, er: 0 },
  aus: { p: -20, w: -20, c: -18, n: -10, k: -4, tl: 30, tr: 30, sl: -20, sr: -20, fl: 0, fr: 0, ul: 6, ur: 6, vl: 34, vr: 34, al: 30, ar: 30, bl: 5, br: 5, yl: 2, yr: 2, ol: 0, or: 0, el: 0, er: 0 },
  brems: { p: -22, w: -18, c: -14, n: -8, k: -2, tl: 40, tr: 40, sl: -26, sr: -26, fl: 0, fr: 0, ul: 16, ur: 16, vl: 50, vr: 50, al: 46, ar: 46, bl: 13, br: 13, yl: -17, yr: -17, ol: -16, or: -16, el: 0, er: 0 },
  jubel: { p: -4, w: 0, c: 4, n: 4, k: 4, tl: 10, tr: 10, sl: -8, sr: -8, fl: 0, fr: 0, ul: 168, ur: 168, vl: 176, vr: 176, al: 30, ar: 30, bl: 5, br: 5, yl: 0, yr: 0, ol: 0, or: 0, el: 0, er: 0 },
  steh: { p: -4, w: -3, c: -3, n: -4, k: -4, tl: 8, tr: 8, sl: -8, sr: -8, fl: 0, fr: 0, ul: -4, ur: -4, vl: 14, vr: 14, al: 12, ar: 12, bl: 4, br: 4, yl: 0, yr: 0, ol: 0, or: 0, el: 0, er: 0 },
  sturz: { p: -96, w: -100, c: -104, n: -80, k: -60, tl: -60, tr: -80, sl: -96, sr: -120, fl: -40, fr: -60, ul: 70, ur: 120, vl: 100, vr: 130, al: 50, ar: 70, bl: 16, br: 10, yl: 26, yr: 18, ol: 10, or: 10, el: 40, er: 60 }
};
export const KEYS = Object.keys(P.sitz);
export const POSES = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, KEYS.map(q => v[q])]));
const I = Object.fromEntries(KEYS.map((k, i) => [k, i]));
export { I as PI_ };

function skiTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 2048; const g = c.getContext('2d');
  const l = g.createLinearGradient(0, 0, 0, 2048); l.addColorStop(0, '#d8261c'); l.addColorStop(.3, '#d8261c'); l.addColorStop(.302, '#f3f4f6'); l.addColorStop(.36, '#f3f4f6'); l.addColorStop(.362, '#14306f'); l.addColorStop(1, '#0d1f4d'); g.fillStyle = l; g.fillRect(0, 0, 128, 2048);
  g.fillStyle = '#f3f4f6'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, 1500 + i * 90); g.lineTo(128, 1440 + i * 90); g.lineTo(128, 1440 + i * 90 + 34 - i * 6); g.lineTo(0, 1500 + i * 90 + 34 - i * 6); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, 5, 2048); g.fillRect(123, 0, 5, 2048); g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 5; i++) g.fillRect(62, 0, 4, 2048);
  g.save(); g.translate(64, 420); g.rotate(-Math.PI / 2); g.fillStyle = '#fff'; g.font = '800 74px "Barlow Condensed",Arial Narrow,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GRAT 2.45', 0, 4); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function skiGeo() { // Länge 2.45 m, Bindung bei x=0
  const n = 64, pos = [], uv = [], idx = [], back = -1.02, L = 2.45;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = back + t * L, tip = Math.max(0, (t - .80) / .20), tail = Math.max(0, (.03 - t) / .03);
    let w = .0525 + .0045 * Math.pow(Math.abs(t - .45) * 2, 2); w *= Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - .955) / .045), 2.2))) * .999 + .001; w *= 1 - .22 * tail;
    const y = .215 * Math.pow(tip, 2.1) + .012 * Math.pow(Math.max(0, 1 - Math.abs(t - .45) * 3.2), 2), h = .0065 + .006 * Math.max(0, 1 - Math.abs(t - .43) * 2.4);
    for (const [a, b] of [[-w, 0], [w, 0], [w, h], [-w, h]]) { pos.push(x, y + b, a); uv.push(.5 - a / .115, 1 - t); }
    if (i) { const k = i * 4, j = k - 4; for (let q = 0; q < 4; q++) { const a = j + q, b = j + (q + 1) % 4, c = k + (q + 1) % 4, d = k + q; idx.push(a, b, c, a, c, d); } }
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}

export class Jumper {
  constructor(data, envSharp) {
    this.group = new THREE.Group(); this.root = new THREE.Group(); this.group.add(this.root); this.pose = POSES.sitz.slice();
    const J = data.joint.map(j => new THREE.Vector3(...j)); this.bones = data.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; const p = data.parent[i]; b.position.copy(p < 0 ? new THREE.Vector3() : J[i].clone().sub(J[p])); return b; });
    data.parent.forEach((p, i) => { if (p >= 0) this.bones[p].add(this.bones[i]); }); this.J = J; this.B = Object.fromEntries(data.bones.map((n, i) => [n, this.bones[i]]));
    const geo = k => {
      const q = data.parts[k], g = new THREE.BufferGeometry(), pu = b64(q.p, Uint16Array), pf = new Float32Array(q.n * 3); for (let i = 0; i < q.n; i++) for (let a = 0; a < 3; a++) pf[i * 3 + a] = q.lo[a] + pu[i * 3 + a] / 65535 * (q.hi[a] - q.lo[a]);
      g.setAttribute('position', new THREE.BufferAttribute(pf, 3)); g.setAttribute('normal', new THREE.BufferAttribute(b64(q.nr, Int8Array), 3, true)); g.setIndex(new THREE.BufferAttribute(b64(q.i, Uint16Array), 1));
      if (q.c) { const c = b64(q.c, Uint8Array), cf = new Float32Array(q.n * 3), ro = new Float32Array(q.n); for (let i = 0; i < q.n; i++) { for (let a = 0; a < 3; a++) cf[i * 3 + a] = (c[i * 4 + a] / 255) ** 2; ro[i] = c[i * 4 + 3] / 255; } g.setAttribute('color', new THREE.BufferAttribute(cf, 3)); g.setAttribute('aR', new THREE.BufferAttribute(ro, 1)); }
      if (q.si) { g.setAttribute('skinIndex', new THREE.BufferAttribute(b64(q.si, Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(b64(q.sw, Uint8Array), 4, true)); }
      return g;
    };
    const rough = tag => { const f = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aR; varying float vR; varying vec3 vO; varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR; vO=position; vS=step(.6,aR);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vR; varying vec3 vO; varying float vS;').replace('float roughnessFactor = roughness;', 'float roughnessFactor = vR;');
      if (tag === 'stoff') sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
        { vec3 o=vO; float z=abs(o.z); vec2 ad=vec2(-.766,.643); vec2 r=vec2(o.y-1.425,z-.178); float t=dot(r,ad), q=r.y*.766+r.x*.643; // Arm: t entlang, q quer (außen)
          vec3 blau=vec3(.010,.028,.105), tief=vec3(.006,.012,.040), rot=vec3(.50,.026,.016), weiss=vec3(.74,.77,.80); vec3 c=blau; float e=.0016;
          bool arm=(t>.045&&abs(q)<.085&&z>.17&&o.y<1.46)&&o.y>.78; bool bein=!arm&&o.y<.90;
          #define KL(a,b,v) (smoothstep((a)-e,(a)+e,v)*(1.-smoothstep((b)-e,(b)+e,v)))
          if(arm){ c=mix(c,rot,KL(-1.,.105,t)); c=mix(c,weiss,KL(.105,.125,t)); c=mix(c,tief,KL(-.014,.2,q)*KL(.125,.9,t)); c=mix(c,weiss,KL(.40,.412,t)); c=mix(c,rot,KL(.412,.445,t)); }
          else if(bein){ float a=atan(o.x,z-.095); c=mix(c,tief,KL(-.62,.62,a)); c=mix(c,weiss,KL(.62,.74,abs(a))*step(.0,z-.095)); float k=o.y; c=mix(c,rot,KL(.330,.372,k)); c=mix(c,weiss,KL(.318,.330,k)); }
          else { float d=o.y+z*.42; c=mix(c,rot,smoothstep(1.442-e,1.442+e,d)); c=mix(c,weiss,KL(1.424,1.442,d)); float s=z-(.112+.030*smoothstep(1.02,1.35,o.y)); c=mix(c,tief,smoothstep(-e,e,s)*(1.-smoothstep(1.424-e,1.424+e,d)));
            // Startnummernleibchen
            float lb=KL(1.135,1.405,o.y+z*.16)*(1.-smoothstep(.128-e,.128+e,z)); c=mix(c,vec3(.74,.50,.025),lb); 
            if(lb>.5){ vec2 p=vec2(o.z*(o.x<0.?1.:-1.),o.y-1.262); float n=0.; p.x+=.004; n=max(n,step(abs(p.x-.006),.012)*step(abs(p.y),.062)); n=max(n,step(abs(p.x+.008),.009)*step(abs(p.y-.044-p.x*-.4),.010)); c=mix(c,vec3(.01),n); }
            c=mix(c,vec3(.01),KL(-.0015,.0015,o.z)*step(.03,o.x)*.7); }
          diffuseColor.rgb=mix(vColor.rgb,c,step(.5,vS)); }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 q=vO*vec3(620.,480.,620.); float fd=1.-smoothstep(1.5,5.,length(vViewPosition)); vec3 k=vec3(sin(q.x+q.y),sin(q.y*1.7),sin(q.z-q.y))*.10*fd; normal=normalize(normal+k);
        if(vS>.5){ vec3 o=vO; float z=abs(o.z); float mk=exp(-pow((o.y-.50)/.10,2.))+exp(-pow((o.y-.90)/.10,2.))*.9+exp(-pow((o.y-1.12)/.07,2.))*.8+exp(-pow(length(vec2(o.y-1.21,z-.36))/.07,2.))+exp(-pow(length(vec2(o.y-1.36,z-.20))/.07,2.))*.7+exp(-pow((o.y-.28)/.05,2.)); mk=min(mk,1.)+.18;
          float a=o.y*74.+sin(o.z*31.+o.y*17.)*1.7+sin(o.x*39.)*1.3, b=o.y*47.-o.x*36.+sin(o.z*23.)*1.5, c=o.y*126.+o.x*44.+sin(o.z*51.)*1.1;
          vec3 g=vec3(cos(b)*-.5+cos(a)*cos(o.x*39.)*.5,cos(a)+cos(b)*.6+cos(c)*.5,cos(a)*cos(o.z*31.+o.y*17.)*.55); normal=normalize(normal+(viewMatrix*vec4(g,0.)).xyz*.115*mk); } }`)
        .replace('#include <opaque_fragment>', `{ float f=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); outgoingLight+=diffuseColor.rgb*f*.35*vec3(.5); }\n#include <opaque_fragment>`);
    }; f.key = tag; return f; };
    const M = (o, t) => lit(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), rough(t));
    const body = this.body = new THREE.SkinnedMesh(geo('body'), M({ envMapIntensity: .9 }, 'stoff'));
    this.root.add(this.bones[0]); this.bones[0].position.set(0, 0, 0);
    // Bindung in Ruhelage
    const inv = this.bones.map((b, i) => new THREE.Matrix4().makeTranslation(-J[i].x, -J[i].y, -J[i].z)); this.root.add(body); body.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4()); body.frustumCulled = false;
    const head = new THREE.Group(); head.position.copy(J[4]).negate(); this.B.head.add(head); this.headG = head;
    const add = (k, m) => { const h = new THREE.Mesh(geo(k), m); h.castShadow = true; h.receiveShadow = true; head.add(h); return h; };
    add('head', M({}, 'haut')); const hm = lit(new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: .8, clearcoatRoughness: .08, envMapIntensity: 1 }), rough('helm')); add('helmet', hm); add('frame', M({}, 'haut'));
    this.lens = add('lens', lit(new THREE.MeshStandardMaterial({ color: 0xd88a3a, metalness: 1, roughness: .07, envMapIntensity: 1.25 })));
    this.lens.geometry.computeVertexNormals();
    body.castShadow = body.receiveShadow = true;
    // Startnummer auf dem Rücken entfällt bewusst: Anzugflächen sind im Netz eingefärbt
    const sg = skiGeo(), top = lit(new THREE.MeshPhysicalMaterial({ map: skiTex(), roughness: .34, clearcoat: .6, clearcoatRoughness: .12, side: THREE.DoubleSide }));
    const met = lit(new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: .9, roughness: .35 })), dark = lit(new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .5 }));
    this.skis = [0, 1].map(() => { const g = new THREE.Group(), m = new THREE.Mesh(sg, top); m.castShadow = m.receiveShadow = true; g.add(m);
      const a = new THREE.Mesh(new THREE.BoxGeometry(.11, .022, .072), met); a.position.set(.0, .022, 0); a.castShadow = true; g.add(a); const b = new THREE.Mesh(new THREE.BoxGeometry(.06, .016, .058), dark); b.position.set(-.215, .018, 0); g.add(b); const c = new THREE.Mesh(new THREE.BoxGeometry(.02, .035, .066), dark); c.position.set(.055, .03, 0); g.add(c); this.group.add(g); return g; });
    const cord = new THREE.CylinderGeometry(.004, .004, 1, 6); this.cords = [0, 1].map(() => { const m = new THREE.Mesh(cord, dark); this.group.add(m); return m; });
    this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.flex = 0;
  }
  // group: Ursprung = Bindungsmitte auf der Skiebene, Drehung = Ausrichtung der Skiebene
  apply(p, flutter = 0) {
    const B = this.B, q = this.q, set = (b, az, ax = 0, ay = 0) => { b.quaternion.setFromAxisAngle(Z, az * D); if (ax) b.quaternion.multiply(q.setFromAxisAngle(X, ax * D)); if (ay) b.quaternion.multiply(q.setFromAxisAngle(Y, ay * D)); }, g = k => p[I[k]];
    B.pelvis.quaternion.setFromAxisAngle(Z, g('p') * D); set(B.spine, g('w') - g('p')); set(B.chest, g('c') - g('w')); set(B.neck, g('n') - g('c')); set(B.head, g('k') - g('n'));
    set(B.uaL, g('ul') - g('c') + flutter, -40 + g('al')); set(B.uaR, g('ur') - g('c') - flutter, 40 - g('ar')); set(B.faL, g('vl') - g('ul')); set(B.faR, g('vr') - g('ur'));
    // Unterarm um die Körperquerachse beugen, obwohl der Oberarm abgespreizt ist
    for (const [n, s, a, d] of [['L', 1, g('al'), g('vl') - g('ul')], ['R', -1, g('ar'), g('vr') - g('ur')]]) { const ax = (-40 + a) * s * D; this.v.set(0, 0, 1).applyAxisAngle(X, -ax); B['fa' + n].quaternion.setFromAxisAngle(this.v, d * D); }
    set(B.thL, g('tl') - g('p'), g('bl')); set(B.thR, g('tr') - g('p'), -g('br')); set(B.shL, g('sl') - g('tl')); set(B.shR, g('sr') - g('tr')); set(B.ftL, g('fl') - g('sl'), -g('bl')); set(B.ftR, g('fr') - g('sr'), g('br'));
    // Bindungspunkte bestimmen und auf die Skiebene setzen
    this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(this.group.matrixWorld).invert(), pts = ['ftL', 'ftR'].map(n => this.v.clone().set(.135, -.125, 0).applyMatrix4(B[n].matrixWorld).applyMatrix4(inv));
    const lo = Math.min(pts[0].y, pts[1].y), mx = (pts[0].x + pts[1].x) / 2; this.root.position.set(-mx, -lo, 0); this.root.updateMatrixWorld(true);
    ['L', 'R'].forEach((n, i) => {
      const s = this.skis[i], k = i ? 1 : -1, f = p[I[i ? 'fr' : 'fl']], e = p[I[i ? 'er' : 'el']]; s.position.set(pts[i].x - mx, Math.max(0, (pts[i].y - lo) * (e > 5 ? 1 : 0)), pts[i].z + .0);
      s.quaternion.setFromAxisAngle(Y, -k * p[I[i ? 'yr' : 'yl']] * D); s.quaternion.multiply(q.setFromAxisAngle(Z, (f + e) * D)); s.quaternion.multiply(q.setFromAxisAngle(X, k * p[I[i ? 'or' : 'ol']] * D)); s.updateMatrixWorld(true);
      // Fersenband
      const a = this.v.clone().set(-.05, -.07, 0).applyMatrix4(B['ft' + n].matrixWorld).applyMatrix4(inv), b = this.v.clone().set(-.215, .025, 0).applyMatrix4(s.matrix), c = this.cords[i], d = a.distanceTo(b); c.visible = d > .06; c.position.copy(a).add(b).multiplyScalar(.5); c.scale.y = d; c.quaternion.setFromUnitVectors(Y, b.sub(a).normalize());
    });
  }
  lift(ground) { // Gestürzt: tiefsten Körperpunkt auf den Schnee heben
    let d = 0; for (const n of ['head', 'haL', 'haR', 'faL', 'faR', 'shL', 'shR', 'ftL', 'ftR', 'pelvis', 'chest']) { this.v.set(0, n === 'head' ? .1 : 0, 0).applyMatrix4(this.B[n].matrixWorld); d = Math.max(d, ground(this.v.x) + (n === 'pelvis' || n === 'chest' || n === 'head' ? .15 : .06) - this.v.y); }
    this.group.position.y += d; this.group.updateMatrixWorld(true);
  }
  headWorld(out) { return out.set(.09, .115, 0).applyMatrix4(this.B.head.matrixWorld); }
  chestWorld(out) { return out.set(0, 0, 0).applyMatrix4(this.B.chest.matrixWorld); }
}
export const lerpPose = (o, a, b, t) => { for (let i = 0; i < o.length; i++) o[i] = a[i] + (b[i] - a[i]) * t; return o; };
export const towardPose = (o, b, k) => { for (let i = 0; i < o.length; i++) o[i] += (b[i] - o[i]) * k; return o; };
