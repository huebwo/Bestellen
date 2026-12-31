// Skispringen: Ablauf, Steuerung, Kamera, Wertung, Zeitlupe
import * as THREE from 'three';
import { HILLS, Hill, flightStep, inrunStep, RAD } from './physik.js';
import { shared, SUN, makeDome, Post } from './licht.js';
import { World } from './welt.js';
import { Jumper, POSES, lerpPose, towardPose } from './springer.js';
import { Sound } from './ton.js';
import { DATEIEN, LICHT } from './daten/liste.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const de = (v, n = 1) => v.toFixed(n).replace('.', ','), V3 = THREE.Vector3;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ski_' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ski_' + k, JSON.stringify(v)); } catch { } } };
const mobil = matchMedia('(pointer:coarse)').matches, Q = new URLSearchParams(location.search);
const opt = { hill: store.get('schanze', 'gross'), mood: store.get('zeit', 'day'), cam: store.get('kamera', 0), mute: store.get('stumm', false) };
if (!HILLS[opt.hill]) opt.hill = 'gross'; if (!LICHT[opt.mood]) opt.mood = 'day';

// ---------- Laden
const total = DATEIEN.reduce((a, d) => a + d[1], 0); let got = 0; const raw = {};
async function get(name) { const r = await fetch('daten/' + name); if (!r.ok) throw new Error(name); const rd = r.body?.getReader(); if (!rd) { const b = await r.blob(); got += b.size; return b; } const parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; $('balken').style.width = Math.min(100, got / total * 100) + '%'; } return new Blob(parts, { type: name.endsWith('.webp') ? 'image/webp' : 'application/json' }); }
async function image(blob) { const i = new Image(), u = URL.createObjectURL(blob); i.src = u; await i.decode(); URL.revokeObjectURL(u); return i; }

// ---------- Renderer
const canvas = $('bild'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = true;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, .15, 4000), post = new Post(renderer);
let quality = Q.has('q') ? +Q.get('q') : mobil ? 1 : 2, scale = 1, W = 0, H = 0;
function resize() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, quality > 1 ? 2 : 1.75) * scale; W = w; H = h; renderer.setPixelRatio(1); renderer.setSize(Math.round(w * d), Math.round(h * d), false); post.size(Math.round(w * d), Math.round(h * d), quality ? 4 : 2); cam.aspect = w / h; cam.updateProjectionMatrix(); }
const maxT = renderer.capabilities.maxTextureSize;
function tex(img, o = {}) { let src = img; if (img.width > maxT) { const c = document.createElement('canvas'); c.width = maxT; c.height = Math.round(img.height * maxT / img.width); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); src = c; } const t = new THREE.Texture(src); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; if (o.wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = o.an || 1; if (o.nomip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; return t; }

const sun = new THREE.DirectionalLight(0xffffff, 1), sun2 = new THREE.DirectionalLight(0xffffff, 0);
for (const l of [sun, sun2]) { l.castShadow = true; l.shadow.camera.near = 1; l.shadow.camera.far = 160; l.shadow.bias = -.0004; l.shadow.normalBias = .02; scene.add(l, l.target); }
const T = {}, snd = new Sound(); snd.on = !opt.mute; let world, dome, jumper, hill, envs = {}, pmrem, ready = false;

function shadowSize() { const s = quality > 1 ? 2048 : quality ? 1536 : 1024; for (const l of [sun, sun2]) { l.shadow.mapSize.set(s, s); l.shadow.map?.dispose(); l.shadow.map = null; } }
function setMood(m) {
  opt.mood = m; const L = LICHT[m], n = m !== 'day'; shared.uNight.value = n ? 1 : 0; shared.uMaskOn.value = n ? 0 : 1;
  const u = dome.userData.u; for (const k of ['f', 'r', 'l', 's']) u['t' + k.toUpperCase()].value = T[m][k]; u.uG.value = L.skala;
  if (!envs[m]) { const t = T[m].env; t.mapping = THREE.EquirectangularReflectionMapping; envs[m] = pmrem.fromEquirectangular(t).texture; } scene.environment = envs[m]; scene.environmentIntensity = L.umgebung;
  sun.intensity = L.sonne; sun.color.setRGB(...L.sonneFarbe); sun2.intensity = L.sonne2; sun2.color.setRGB(...L.sonneFarbe); sun2.castShadow = n; sun2.visible = n;
  scene.fog = new THREE.FogExp2(new THREE.Color().setRGB(...L.dunst), L.dichte);
  world.uAmb.value.set(...L.amb); world.uSunC.value.set(...L.baum); world.uFog.value.set(...L.dunst, L.dichte); world.m.licht.color.setScalar(n ? 9 : .55); world.vm.color.setScalar(n ? 1.5 : .85); post.u.uB.value = n ? .13 : .055; post.u.uE.value = L.belichtung; snow.material.uniforms.uC.value.set(...(n ? [1.5, 1.6, 1.8, .85] : [1.2, 1.15, 1.05, .16])); spray.material.uniforms.uC.value.set(...(n ? [1.05, 1.1, 1.2] : [1.15, 1.12, 1.1]));
  dir1.copy(n ? new V3(-.30, .80, -.62).normalize() : SUN); dir2.set(.34, .78, .60).normalize();
}
const dir1 = new V3(), dir2 = new V3();
function buildHill(id) { opt.hill = id; world?.dispose(); hill = new Hill(HILLS[id]); world = new World(hill, T.gem, scene, quality); world.uBest ||= { value: 0 }; world.uBest.value = store.get('best_' + id, 0); world.sunMask(renderer); dome && setMood(opt.mood); }

// ---------- Schneepartikel
const spray = (() => { const n = 700, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), a = new Float32Array(n * 2); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 2)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uC: { value: new V3(1, 1, 1) }, uH: { value: 800 } }, vertexShader: `attribute vec2 a; varying float v; uniform float uH; void main(){ v=a.x; vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=a.y*uH/max(-q.z,.3); }`, fragmentShader: `varying float v; uniform vec3 uC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=exp(-r*r*3.)*v; if(a<.01) discard; gl_FragColor=vec4(uC,a); }` }); const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 8; const s = Array.from({ length: n }, () => ({ l: 0, v: new V3() })); let k = 0; scene.add(o);
  return Object.assign(o, { emit(pos, vel, sp, c, size = .3, life = 1) { for (let i = 0; i < c; i++) { const q = s[k]; q.i = k; q.l = q.L = life * (.5 + Math.random() * .8); q.s = size * (.4 + Math.random()); q.v.copy(vel).add(new V3((Math.random() - .5) * sp, Math.random() * sp * .8, (Math.random() - .5) * sp)); p.set([pos.x + (Math.random() - .5) * .4, pos.y, pos.z + (Math.random() - .5) * .4], k * 3); k = (k + 1) % n; } }, step(dt) { for (let i = 0; i < n; i++) { const q = s[i]; if (q.l <= 0) { a[i * 2] = 0; continue; } q.l -= dt; q.v.y -= 6.5 * dt; q.v.multiplyScalar(1 - 1.6 * dt); p[i * 3] += q.v.x * dt; p[i * 3 + 1] += q.v.y * dt; p[i * 3 + 2] += q.v.z * dt; const f = Math.max(0, q.l / q.L); a[i * 2] = f * .42; a[i * 2 + 1] = q.s * (1.7 - f); } g.attributes.position.needsUpdate = g.attributes.a.needsUpdate = true; } }); })();
const snow = (() => { const n = mobil ? 900 : 1500, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uC: { value: new THREE.Vector4(1, 1, 1, .5) }, uP: { value: new V3() }, uT: { value: 0 }, uH: { value: 800 } }, vertexShader: `uniform vec3 uP; uniform float uT,uH; varying float v; void main(){ vec3 b=vec3(26.,18.,26.); vec3 q=position*b+vec3(sin(uT*.7+position.y*40.)*.5-uT*1.1,-uT*(.7+position.x*.6),cos(uT*.5+position.x*40.)*.5); q=mod(q-uP,b)-b*.5+uP; vec4 w=viewMatrix*vec4(q,1.); gl_Position=projectionMatrix*w; float d=-w.z; v=smoothstep(.4,2.,d)*smoothstep(13.,8.,d); gl_PointSize=max(1.2,.021*uH/max(d,.3)); }`, fragmentShader: `varying float v; uniform vec4 uC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.2,r)*v*uC.w; if(a<.01) discard; gl_FragColor=vec4(uC.rgb,a); }` }); const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 9; scene.add(o); return o; })();

// ---------- Spielzustand
const S = { mode: 'lade', t: 0, T: 0 }, ctrl = { x: 0, y: 0, id: null, ax: 0, ay: 0, kx: 0, ky: 0 }; let rec = [], shake = 0;
const pos = new V3(), quat = new THREE.Quaternion(), Zax = new V3(0, 0, 1), Yax = new V3(0, 1, 0), Xax = new V3(1, 0, 0), tq = new THREE.Quaternion();
let ruT = 0; const ruf = (a, b = '', d = 1.2) => { $('ruf').innerHTML = ''; $('ruf').append(a); if (b) { const s = document.createElement('small'); s.textContent = b; $('ruf').append(s); } $('ruf').style.opacity = 1; ruT = d; };
const show = (id, v) => { $(id).hidden = !v; };
function gust(t, k) { return Math.sin(t * 1.9 + k * 3.1) * .5 + Math.sin(t * 3.7 + k * 5.3) * .32 + Math.sin(t * 6.3 + k) * .18; }

function toMenu() { S.mode = 'menu'; S.t = 0; show('menu', 1); show('hud', 0); show('erg', 0); show('rep', 0); show('bland', 0); world.setAmpel(0); snd.cheer(.02); refreshMenu(); setupBar(); snapCam = true; }
function refreshMenu() { for (const [w, k] of [['wschanze', 'hill'], ['wzeit', 'mood']]) for (const b of $(w).children) b.setAttribute('aria-pressed', b.dataset.v === opt[k]); const b = store.get('best_' + opt.hill, 0); $('best').textContent = b ? de(b) + ' m' : 'noch kein Sprung'; }
function setupBar() { S.s = hill.inrun; S.v = 0; S.x = 0; S.y = 0; S.z = 0; S.vz = 0; S.lean = 0; S.roll = 0; S.lv = 0; S.rv = 0; S.build = 0; S.brake = 0; S.wind0 = (Math.random() * 2 - .75) * 1.1; S.seed = Math.random() * 90; S.pitch = 0; S.yaw = 0; S.jump = null; S.land = null; S.dist = 0; S.unrest = 0; S.crash = false; S.done = false; S.windSum = 0; S.windAvg = 0; S.spin = 0; S.tilt = 0; S.halt = 0; S.h1 = S.h2 = false; jumper.pose = POSES.sitz.slice(); world.uJubel.value = 0; rec = []; ctrl.x = ctrl.y = 0; }
function toBar() { setupBar(); S.seit = performance.now(); S.mode = 'balken'; S.t = 0; show('menu', 0); show('erg', 0); show('rep', 0); show('hud', 1); show('weite', 0); show('ring', 0); show('bland', 0); $('tipp').textContent = 'Tippen zum Losfahren'; world.setAmpel(2); snd.beep(true); world.board([hill.name.toUpperCase(), 'START', 'HS ' + hill.HS]); post.u.uFlash.value = 0; snd.cheer(.05); snapCam = true; }
function go() { S.mode = 'anlauf'; S.t = 0; S.v = .6; $('tipp').textContent = ''; snd.burst(1400, 500, .5, .25, 'bandpass'); hint(); }
function hint() { if (store.get('zahl', 0) < 4) ruf('Tippe an der Kante', 'So spät wie möglich, aber noch davor', 3.2); }
function jump() { // Absprung
  const e = S.mode === 'anlauf' ? S.s : -S.x, off = Math.max(0, Math.abs(e - 1.7) - .95), q = e < 0 ? .3 : clamp(1 - off / 7.5, 0, 1); S.jump = { q, e, t: S.T }; if (navigator.vibrate) navigator.vibrate(12); if (S.mode === 'flug') impulse(); }
function impulse() { const a = hill.alpha * RAD, p = hill.jump * S.jump.q; S.vx += p * Math.sin(a); S.vy += p * Math.cos(a); S.jump.done = true; snd.jump(S.jump.q); const e = S.jump.e, d = Math.round(Math.abs(e - 1.7) / Math.max(S.v, 10) * 1000); if (S.jump.q > .97) ruf('Perfekter Absprung', '', 1); else ruf(e > 1.7 ? 'Zu früh' : 'Zu spät', d + ' Tausendstel daneben', 1.1); }
function takeoff() { const a = hill.alpha * RAD; S.mode = 'flug'; S.t = 0; S.x = 0; S.y = 0; S.vx = S.v * Math.cos(a); S.vy = -S.v * Math.sin(a); S.pitch = -a; if (S.jump) impulse(); const q = S.jump ? S.jump.q : 0; S.lean = -.62 - (1 - q) * .35; S.roll = (Math.random() - .5) * (.35 + (1 - q) * .7); S.lv = .5; S.rv = 0; show('weite', 1); show('ring', 1); show('bland', 1); $('bland').className = ''; snd.cheer(.22); }
function pressLand() { if (S.mode !== 'flug' || S.land || S.t < .5) return; S.land = { t: S.t, h: S.y - hill.y(S.x) }; $('bland').className = 'an'; if (navigator.vibrate) navigator.vibrate(8); }
function touchdown() {
  const sl = hill.slope(S.x), vn = -(S.vy * Math.cos(sl) + S.vx * Math.sin(sl)), vt = S.vx * Math.cos(sl) - S.vy * Math.sin(sl), dt = S.land ? S.t - S.land.t : -1; S.dist = Math.round(hill.dist(S.x) * 2) / 2; S.vn = vn;
  const tele = dt >= .24, wild = Math.abs(S.roll) > .85 || S.lean > 1.05; let fall = false, abz = 0, art;
  if (wild || (dt < 0 && vn > 3.4) || (dt >= 0 && dt < .12 && vn > 5) || vn > 8.6 && Math.random() < (vn - 8) * .4) fall = true;
  if (fall) { art = 'Sturz'; abz = 7; } else if (tele) { art = 'Telemark'; abz = .2 + Math.max(0, dt - .75) * 1.2 + Math.max(0, vn - 5.5) * .45 + Math.abs(S.roll) * 1.1; } else { art = 'Beidbeinige Landung'; abz = 2.4 + Math.max(0, vn - 4) * .4; }
  S.art = art; S.abz = Math.min(7, abz); S.v = vt * (fall ? .8 : .97); S.mode = fall ? 'sturz' : 'auslauf'; S.t = 0; S.sx = S.x; S.crash = fall; S.tele = tele; shake = Math.min(1, .25 + vn * .08); snd.land(vn); show('ring', 0); show('bland', 0); $('wz').textContent = de(S.dist);
  world.board(['WEITE', de(S.dist) + ' m', S.art]); const good = S.dist >= hill.K; if (!fall) ruf(art === 'Telemark' ? (S.dist >= hill.HS ? 'Traumweite!' : good ? 'Starker Sprung!' : 'Sicher gelandet') : art, '', 1.6); else ruf('Gestürzt', '', 1.6);
  snd.cheer(fall ? .12 : good ? .75 : .4); world.uJubel.value = fall ? 0 : good ? 1 : .5; if (good && !fall) snd.bells(); if (navigator.vibrate) navigator.vibrate(fall ? [40, 40, 90] : 30);
  const P = worldPos(); spray.emit(P, new V3(vt * .5, 1.2, 0), 3.4, fall ? 160 : 90, .34, 1.1);
}
function finish() {
  S.done = true; const u = S.unrest / Math.max(1, S.airT), base = clamp(19.6 - u * 5.5 - S.abz, 5, 20), n = [0, 1, 2, 3, 4].map(() => clamp(Math.round((base + (Math.random() - .5) * 1.1) * 2) / 2, 0, 20)), so = n.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), weg = [so[0][1], so[4][1]], st = n.reduce((a, v, i) => a + (weg.includes(i) ? 0 : v), 0), pts = Math.max(0, hill.base + (S.dist - hill.K) * hill.meter + st);
  const old = store.get('best_' + opt.hill, 0), neu = !S.crash && S.dist > old; if (neu) { store.set('best_' + opt.hill, S.dist); world.uBest.value = S.dist; } store.set('zahl', S.zahl = store.get('zahl', 0) + 1);
  $('eweite').innerHTML = `${de(S.dist)}<small> m</small>`; $('etitel').textContent = S.crash ? 'Sturz' : neu ? (old ? 'Neue Bestweite!' : 'Erste Bestweite') : S.dist >= hill.HS ? 'Über Hillsize!' : S.art; const sm_ = document.createElement('small'); sm_.textContent = neu ? (old ? '+' + de(S.dist - old) + ' m' : '') : 'Bestweite ' + (Math.max(old, neu ? S.dist : 0) ? de(Math.max(old, neu ? S.dist : 0)) + ' m' : '–'); $('etitel').append(sm_);
  $('noten').innerHTML = n.map((v, i) => `<div class="${weg.includes(i) ? 'weg' : ''}">${de(v)}</div>`).join('') + `<div class="sum">${de(pts)} P</div>`;
  const j = S.jump; $('edetail').textContent = `Absprung: ${!j ? 'verpasst' : j.q > .97 ? 'perfekt' : (j.e > 1.7 ? 'zu früh' : 'zu spät') + ', ' + Math.round(j.q * 100) + ' % Kraft'}. Haltung im Flug: ${u < .12 ? 'sehr ruhig' : u < .3 ? 'solide' : 'unruhig'}. Wind ${de(Math.abs(S.windAvg))} m/s ${S.windAvg >= 0 ? 'Aufwind' : 'Rückenwind'}.`;
  show('hud', 0); show('erg', 1); show('rep', 1); S.mode = 'ergebnis'; S.t = 0; R.start(); snd.cheer(.12);
}
function worldPos(o = pos) { if (S.mode === 'balken' || S.mode === 'menu' || S.mode === 'anlauf') { const p = hill.track(S.s); return o.set(hill.x0 + p.x, hill.y0 + p.y, 0); } return o.set(hill.x0 + S.x, hill.y0 + S.y, S.z); }

// ---------- Physik je Schritt
const FL = POSES.flug.slice(), tmpP = POSES.sitz.slice();
function step(dt) {
  S.t += dt; S.T += dt; const J = jumper.pose;
  if (S.mode === 'menu' || S.mode === 'balken') { const p = hill.track(S.s); S.pitch = -p.a; lerpPose(tmpP, POSES.sitz, POSES.sitz, 0); tmpP[4] += Math.sin(S.T * .6) * 5; towardPose(J, tmpP, .1); }
  else if (S.mode === 'anlauf') {
    inrunStep(S, dt, hill); const p = hill.track(Math.max(0, S.s)); S.pitch = -p.a; if (S.jump) towardPose(J, POSES.streck, 1 - Math.exp(-dt * 13)); else towardPose(J, POSES.hocke, 1 - Math.exp(-dt * 3.4)); if (S.s <= 0) takeoff();
  } else if (S.mode === 'flug') {
    if (!S.jump && S.x > 3.2) S.jump = { q: 0, e: -9, done: true }, ruf('Absprung verpasst', '', 1.1);
    S.airT = S.t; const w = S.wind = S.wind0 + gust(S.T, S.seed) * .55; S.windSum = (S.windSum || 0) + w * dt; S.build = Math.min(1, S.t / .7); if (S.land) S.brake = Math.min(1, (S.t - S.land.t) / .4);
    const cx = clamp(ctrl.x + ctrl.kx, -1, 1), cy = clamp(ctrl.y + ctrl.ky, -1, 1), g = sm(.3, 1.6, S.t) * (opt.hill === 'flug' ? 1.1 : 1.0);
    S.lv += (cy * 6.4 + S.lean * 1.5 + gust(S.T * 1.05, S.seed + 11) * 1.95 * g - S.lv * 3.1) * dt; S.rv += (cx * 6.0 + S.roll * 1.35 + gust(S.T * .9, S.seed + 47) * 1.75 * g - S.rv * 3.1) * dt; if (S.land) { S.lv *= 1 - 2 * dt; S.rv *= 1 - 2 * dt; } S.lean = clamp(S.lean + S.lv * dt, -1.6, 1.6); S.roll = clamp(S.roll + S.rv * dt, -1.6, 1.6);
    S.unrest += (Math.max(0, Math.hypot(S.lean, S.roll) - .22)) * dt; S.vz += (S.roll * 1.5 - S.vz * .5) * dt; S.z += S.vz * dt; flightStep(S, dt, hill, w);
    const path = Math.atan2(S.vy, S.vx), aoa = lerp(.12, 34 * RAD, S.build), ski = clamp(path + aoa, -.62, .30) - S.lean * .10, slp = -hill.slope(S.x); S.pitch += (lerp(ski, slp + .06, S.brake) - S.pitch) * (1 - Math.exp(-dt * 7)); S.yaw = -S.vz / 26;
    // Haltung: Streckung -> Flug, Korrekturen sichtbar machen
    const l = S.lean; for (let i = 0; i < FL.length; i++) FL[i] = POSES.flug[i]; const k = l * 15; for (const i of [0, 1, 2]) FL[i] -= k * .8; for (const i of [5, 6, 7, 8]) FL[i] -= k * .7; for (const i of [11, 12, 13, 14]) FL[i] -= k * .7; FL[15] += Math.max(0, -l) * 16 + S.roll * 16 + gust(S.T * 2.2, 3) * 2; FL[16] += Math.max(0, -l) * 16 - S.roll * 16 + gust(S.T * 2.4, 8) * 2; FL[19] += S.roll * 4; FL[20] -= S.roll * 4;
    if (S.land) towardPose(J, POSES.tele, 1 - Math.exp(-dt * (S.t - S.land.t < .14 ? 5 : 11))); else towardPose(J, FL, 1 - Math.exp(-dt * (S.t < .16 ? 3 : 6.5)));
    S.windAvg = S.windSum / S.t;
    if (S.y <= hill.y(S.x)) { S.y = hill.y(S.x); touchdown(); }
  } else if (S.mode === 'auslauf' || S.mode === 'sturz') {
    const sl = hill.slope(S.x), fl = S.x - hill.slopes.find(q => q[1] <= 0)[0], bremse = S.mode === 'sturz' ? 5.5 + (sl < .2 ? 4 : 0) : fl > -4 ? 3.2 + Math.max(0, fl) * .16 : 0;
    S.v += (9.81 * Math.sin(sl) - .05 * 9.81 - .0016 * S.v * S.v - bremse) * dt; if (S.v < 0) S.v = 0; S.x += S.v * Math.cos(sl) * dt; S.y = hill.y(S.x); S.z += (S.vz *= 1 - 1.2 * dt) * dt; S.z = clamp(S.z, -20, 20); S.pitch += (-sl - S.pitch) * (1 - Math.exp(-dt * 14));
    if (S.mode === 'sturz') { S.spin = (S.spin || 0) + S.v * dt * .55; towardPose(J, POSES.sturz, 1 - Math.exp(-dt * 8)); S.yaw = Math.sin(S.spin * .5) * 2.4 * Math.min(1, S.t); S.tilt = Math.sin(S.spin * .8) * 1.4 * clamp(S.v / 14, 0, 1); }
    else { S.yaw *= 1 - 2 * dt; const good = S.dist >= hill.K; const tgt = S.t < 1.5 ? (S.tele ? POSES.tele : POSES.zwei) : bremse > 4 && S.v > 2.5 ? POSES.brems : S.v > 2.5 ? POSES.aus : good ? POSES.jubel : POSES.steh; towardPose(J, tgt, 1 - Math.exp(-dt * (S.t < 1.5 ? 13 : 4.2))); }
    const P = worldPos(); if (S.v > 3 && Math.random() < dt * (S.mode === 'sturz' ? 90 : bremse > 4 ? 110 : 40)) spray.emit(P, new V3(S.v * .35, .8, 0), 1.6 + S.v * .05, S.mode === 'sturz' ? 5 : 2, .30, .8);
    if (!S.done && (S.v < .4 || S.t > 11)) { S.halt = (S.halt || 0) + dt; if (S.halt > 1.5) { S.halt = 0; finish(); } }
  }
  if (['anlauf', 'flug', 'auslauf', 'sturz'].includes(S.mode)) { recT += dt; if (recT >= 1 / 60) { recT = 0; if (rec.length < 1800) { const P = worldPos(); rec.push({ m: S.mode, p: P.clone(), a: S.pitch, y: S.yaw, z: S.tilt || 0, r: S.roll, q: J.slice(), v: S.v, s: S.mode === 'anlauf' ? S.s : -1 }); } } }
}
let recT = 0;
function place(p, pitch, yaw, roll, tilt, pose, fl, liegt) { const g = jumper.group; g.position.copy(p); g.quaternion.setFromAxisAngle(Yax, yaw).multiply(tq.setFromAxisAngle(Zax, pitch)); if (roll || tilt) g.quaternion.multiply(tq.setFromAxisAngle(Xax, roll * .30 + (tilt || 0))); g.updateMatrixWorld(true); jumper.apply(pose, fl); if (liegt) jumper.lift(x => hill.y0 + hill.y(Math.max(0, x - hill.x0))); }

// ---------- Kamera
const cP = new V3(), cL = new V3(), dP = new V3(), dL = new V3(), a1 = new V3(), a2 = new V3(); let snapCam = true, fov = 60, dF = 60, orbit = 0;
const port = () => cam.aspect < 1;
function camera(dt) {
  const P = worldPos(a1).clone(), pt = port(), c = opt.cam; let k = 9, kl = 12; dF = pt ? 66 : 52;
  if (S.mode === 'menu') { const t = S.T * .11, w = Math.sin(t) * .5; dP.set(P.x - 2.6 * Math.cos(w), P.y + 3.35 + Math.sin(t * 1.7) * .12, P.z + .55 + 1.7 * w); dL.set(P.x + 9, P.y - (pt ? 5.0 : 2.6), P.z - .4 + (pt ? 0 : -2.8)); dF = pt ? 78 : 54; k = 3; }
  else if (S.mode === 'balken') { dP.set(P.x - 2.1, P.y + 2.75, P.z + .7); dL.set(P.x + 9, P.y - 5.2, P.z); k = 3.5; }
  else if (S.mode === 'anlauf') { const p = hill.track(Math.max(0, S.s)), q = sm(8, 27, S.v), b = lerp(2.5, 3.6, q); dP.set(P.x - Math.cos(p.a) * b + Math.sin(p.a) * 1.62, P.y + Math.sin(p.a) * b + Math.cos(p.a) * lerp(1.62, 1.28, q), P.z + lerp(.85, .5, q)); dL.set(P.x + Math.cos(p.a) * 9, P.y - Math.sin(p.a) * 9 + .9, 0); dF = lerp(pt ? 66 : 54, pt ? 77 : 66, q); k = 16; kl = 16; }
  else if (S.mode === 'flug') { const q = sm(0, 1.3, S.t), h = S.y - hill.y(S.x); dP.set(P.x - lerp(3.7, 5.6, q), P.y + lerp(1.5, 2.3, q), P.z + lerp(.5, .8, q)); dL.set(P.x + 7, P.y - lerp(.9, 2.6, q), P.z * .9); const gy = hill.y0 + hill.y(dP.x - hill.x0) + 1.1; if (dP.x > hill.x0 && dP.y < gy) dP.y = gy; dF = pt ? 72 : 60; k = 13; }
  else if (S.mode === 'auslauf' || S.mode === 'sturz') { const q = sm(.6, 4.2, S.t), an = Math.PI * (1 - q * .80), r = lerp(6.4, pt ? 5.4 : 5.0, q); dP.set(P.x + Math.cos(an) * r, P.y + lerp(2.6, 1.25, q), P.z + lerp(.8, Math.sin(an) * r, sm(0, .5, q))); const gy = hill.y0 + hill.y(dP.x - hill.x0) + .75; if (dP.y < gy) dP.y = gy; dL.set(P.x + (1 - q) * 3, P.y + lerp(.2, pt ? .75 : .95, q), P.z); dF = lerp(pt ? 72 : 60, pt ? 50 : 40, q); k = 7; }
  if (c === 1 && (S.mode === 'anlauf' || S.mode === 'flug' || S.mode === 'auslauf')) { jumper.headWorld(a2); dP.copy(a2).add(a1.set(.16, .05, 0)); dL.set(dP.x + 10, dP.y - 10 * Math.tan(S.mode === 'flug' ? .42 : -S.pitch + (S.mode === 'anlauf' ? .02 : .1)), dP.z); dF = pt ? 84 : 76; k = kl = 60; jumper.headG.visible = false; } else jumper.headG.visible = true;
  if (c === 2 && S.mode === 'flug') { const q = sm(0, .5, S.t); dP.set(P.x + 1.8, P.y + .5, P.z + lerp(4, pt ? 7.4 : 6, q)); const gy = hill.y0 + hill.y(dP.x - hill.x0) + 1; if (dP.y < gy) dP.y = gy; dL.set(P.x + .7, P.y + .25, P.z); dF = pt ? 58 : 44; k = 18; kl = 26; }
  if (snapCam) { cP.copy(dP); cL.copy(dL); fov = dF; snapCam = false; } else { const e = 1 - Math.exp(-dt * k); // Geschwindigkeit mitnehmen, damit die Kamera nicht zurückfällt
    if (lastP) { a2.copy(P).sub(lastP); if (a2.length() < 3) { cP.add(a2); cL.add(a2); } } cP.lerp(dP, e); cL.lerp(dL, 1 - Math.exp(-dt * kl)); fov += (dF - fov) * (1 - Math.exp(-dt * 4)); }
  (lastP ||= new V3()).copy(P); cam.position.copy(cP); const sh = (S.mode === 'anlauf' ? sm(12, 28, S.v) * .013 : 0) + shake * .10; shake *= Math.exp(-dt * 5); if (sh > .001) { cam.position.y += (Math.random() - .5) * sh; cam.position.z += (Math.random() - .5) * sh; }
  cam.up.set(0, 1, S.mode === 'flug' ? S.roll * -.05 : 0); cam.lookAt(cL); if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); }
}
let lastP = null;

// ---------- Zeitlupe mit Fernsehkameras
const R = {
  start() { const i0 = rec.findIndex(f => f.m === 'flug'), i1 = rec.findIndex(f => f.m === 'auslauf' || f.m === 'sturz'); this.i0 = i0; this.i1 = i1; const L = rec[Math.max(0, i1)].p; this.shots = [{ a: Math.max(0, i0 - 46), b: i0 + 40, v: .38, n: 0 }, { a: i0 + 40, b: Math.max(i0 + 60, i1 - 30), v: Math.max(.45, (i1 - i0) / 60 / 7), n: 1 }, { a: Math.max(i0, i1 - 55), b: Math.min(rec.length - 1, i1 + 100), v: .42, n: 2 }]; this.k = 0; this.f = this.shots[0].a; this.L = L; this.new = true; },
  step(dt) {
    if (!rec.length || this.i0 < 0) return; let s = this.shots[this.k]; this.f += dt * 60 * s.v; if (this.f >= s.b) { this.k = (this.k + 1) % 3; s = this.shots[this.k]; this.f = s.a; this.new = true; }
    const i = Math.min(rec.length - 2, Math.floor(this.f)), t = this.f - i, A = rec[i], B = rec[i + 1]; pos.copy(A.p).lerp(B.p, t); lerpPose(tmpP, A.q, B.q, t); place(pos, lerp(A.a, B.a, t), lerp(A.y, B.y, t), lerp(A.r, B.r, t), lerp(A.z, B.z, t), tmpP, 0, A.m === 'sturz');
    if (s.n === 2 && A.m !== 'flug' && Math.random() < .5) spray.emit(pos, new V3(A.v * .3, .8, 0), 2, i < this.i1 + 6 ? 8 : 2, .26, .7);
    const pt = port(), g = (x, h) => hill.y0 + hill.y(Math.max(0, x - hill.x0)) + h; let F;
    if (s.n === 0) { cP.set(hill.x0 + 13, hill.y0 + .6, 12.5); F = 2 * Math.atan((pt ? 3.6 : 2.3) / cP.distanceTo(pos)) / RAD; } else if (s.n === 1) { const q = (this.f - s.a) / (s.b - s.a); cP.set(pos.x + lerp(4.2, 1.2, q), pos.y + lerp(.6, 1.1, q), pos.z - lerp(4.4, 6, q)); cP.y = Math.max(cP.y, g(cP.x, 1)); F = pt ? 58 : 42; } else { cP.set(this.L.x + 13, g(this.L.x + 13, 1.5), 8.5); F = clamp(2 * Math.atan((pt ? 3.9 : 2.5) / cP.distanceTo(pos)) / RAD, 8, 60); }
    cL.copy(pos); cL.y += pt ? .75 : .45; const d = cP.distanceTo(pos); if (pt) cL.y -= d * Math.tan(F * RAD / 2) * .32; else if (innerHeight < 560) cL.addScaledVector(a2.crossVectors(a1.copy(pos).sub(cP).normalize(), Yax), d * Math.tan(F * RAD / 2) * .7);
    jumper.headG.visible = true; cam.position.copy(cP); cam.up.set(0, 1, 0); cam.lookAt(cL); cam.fov = F; cam.updateProjectionMatrix(); this.new = false; this.v = A.v;
  }
};

// ---------- Anzeige
const store_zahl = () => S.zahl ??= store.get('zahl', 0);
const rg = $('ring').getContext('2d');
function ring() { const c = rg, s = 296, m = s / 2, r = 128; c.clearRect(0, 0, s, s); c.lineWidth = 5; c.fillStyle = 'rgba(7,26,68,.42)'; c.beginPath(); c.arc(m, m, r, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,255,.75)'; c.stroke(); const e = Math.hypot(S.lean, S.roll), ok = e < .3; c.beginPath(); c.arc(m, m, 38, 0, 7); c.fillStyle = ok ? 'rgba(60,220,120,.38)' : 'rgba(255,255,255,.14)'; c.fill(); c.strokeStyle = ok ? '#46e08a' : '#fff'; c.lineWidth = 4; c.stroke(); const x = m + S.roll / 1.45 * r * .92, y = m - S.lean / 1.45 * r * .92; c.beginPath(); c.arc(x, y, 19, 0, 7); c.fillStyle = ok ? '#fff' : e < .75 ? '#ffd23c' : '#ff4a36'; c.fill(); c.strokeStyle = 'rgba(7,26,68,.8)'; c.stroke(); c.fillStyle = 'rgba(255,255,255,.9)'; c.font = '600 27px "Barlow Condensed",Arial,sans-serif'; c.textAlign = 'center'; c.fillText('Vorlage', m, 58); c.fillText('Rücklage', m, s - 42); }
let hudT = 0; function hud(dt) { if (ruT > 0 && (ruT -= dt) <= 0) $('ruf').style.opacity = 0; if (S.mode === 'flug') { ring(); const d = hill.dist(S.x); $('wz').textContent = de(Math.floor(d * 2) / 2); const h = S.y - hill.y(S.x); const nah = h < 3.1 && S.vy < 0 && S.t > 1.2 && S.x > 35; if (!S.land) $('bland').className = nah ? 'an jetzt' : ''; if (store_zahl() < 4) { if (!S.h1 && S.t > .95) { S.h1 = true; ruf('Punkt in den Ring ziehen', 'Finger irgendwo auflegen und ziehen', 2); } if (!S.h2 && nah && !S.land) { S.h2 = true; ruf('Jetzt Telemark!', '', .9); } } } if ((hudT += dt) > .08) { hudT = 0; $('htempo').textContent = Math.round(S.v * 3.6) + ' km/h'; const w = S.mode === 'flug' ? S.wind : S.wind0 + gust(S.T * .4, S.seed) * .3; $('hwind').textContent = (w >= 0 ? '↑ ' : '↓ ') + de(Math.abs(w)) + ' m/s'; } }

// ---------- Eingabe
canvas.addEventListener('pointerdown', e => { snd.start(); if (S.mode === 'balken') { if (performance.now() - S.seit > 250) go(); } else if (S.mode === 'anlauf') { if (S.s < 13 && !S.jump) jump(); else if (!S.jump && S.s < 34) ruf('Noch nicht', '', .5); } else if (S.mode === 'flug' && !S.jump) jump(); if (S.mode === 'anlauf' || S.mode === 'flug') { ctrl.id = e.pointerId; ctrl.ax = e.clientX; ctrl.ay = e.clientY; ctrl.x = ctrl.y = 0; try { canvas.setPointerCapture(e.pointerId); } catch { } } });
canvas.addEventListener('pointermove', e => { if (e.pointerId !== ctrl.id) return; const r = 62; let x = (e.clientX - ctrl.ax) / r, y = -(e.clientY - ctrl.ay) / r; const l = Math.hypot(x, y); if (l > 1.25) { ctrl.ax += (e.clientX - ctrl.ax) * (1 - 1.25 / l); ctrl.ay += (e.clientY - ctrl.ay) * (1 - 1.25 / l); } ctrl.x = clamp(x, -1, 1); ctrl.y = clamp(y, -1, 1); });
const up = e => { if (e.pointerId === ctrl.id) { ctrl.id = null; ctrl.x = ctrl.y = 0; } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', e => e.preventDefault());
$('bland').addEventListener('pointerdown', e => { e.preventDefault(); pressLand(); });
const keys = {}; function kk() { ctrl.kx = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); ctrl.ky = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0); }
addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) { keys[e.key] = 1; kk(); e.preventDefault(); } if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { if (document.activeElement?.tagName === 'BUTTON' && (S.mode === 'menu' || S.mode === 'ergebnis')) return; e.preventDefault(); snd.start(); if (S.mode === 'menu' || S.mode === 'ergebnis') toBar(); else if (S.mode === 'balken') go(); else if (S.mode === 'anlauf' && S.s < 13 && !S.jump) jump(); else if (S.mode === 'flug') S.jump ? pressLand() : jump(); } });
addEventListener('keyup', e => { delete keys[e.key]; kk(); });
$('los').onclick = $('noch').onclick = () => { snd.start(); toBar(); document.activeElement?.blur(); }; $('zum').onclick = () => toMenu();
const wait = f => { $('lade').style.opacity = 1; show('lade', 1); $('ladetext').textContent = 'Schanze wird aufgebaut'; setTimeout(() => { f(); setTimeout(hideLoad, 120); }, 40); }; const hideLoad = () => { $('lade').style.opacity = 0; setTimeout(() => show('lade', 0), 700); };
$('wschanze').onclick = e => { const v = e.target.dataset.v; if (v && v !== opt.hill) { store.set('schanze', v); wait(() => { buildHill(v); toMenu(); }); } }; $('wzeit').onclick = e => { const v = e.target.dataset.v; if (v && v !== opt.mood) { store.set('zeit', v); setMood(v); refreshMenu(); } };
const KN = ['Verfolgerkamera', 'Helmkamera', 'Fernsehkamera']; $('bkam').onclick = () => { opt.cam = (opt.cam + 1) % 3; store.set('kamera', opt.cam); if (!$('hud').hidden) ruf(KN[opt.cam], '', .9); else { $('bkam').title = KN[opt.cam]; toast(KN[opt.cam]); } };
function toast(t) { let d = $('toast'); if (!d) { d = document.createElement('div'); d.id = 'toast'; d.style.cssText = 'position:fixed;right:12px;top:66px;background:rgba(7,26,68,.85);padding:6px 12px;font-weight:600;z-index:6'; document.body.append(d); } d.textContent = t; d.hidden = false; clearTimeout(d.t); d.t = setTimeout(() => d.hidden = true, 1300); }
const tonUI = () => $('tonw').setAttribute('d', opt.mute ? 'M16 9l6 6M22 9l-6 6' : 'M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12'); $('bton').onclick = () => { opt.mute = !opt.mute; store.set('stumm', opt.mute); snd.start(); snd.mute(opt.mute); tonUI(); }; tonUI();
document.addEventListener('visibilitychange', () => { if (document.hidden) snd.c?.suspend(); else { snd.c?.resume(); last = performance.now(); } });
addEventListener('resize', resize);

// ---------- Hauptschleife
let last = performance.now(), acc = 0, fT = 0, fN = 0, slow = 0;
function frame(now) {
  requestAnimationFrame(frame); if (!ready) return; const real = (now - last) / 1000; last = now; tick(Math.min(.05, real)); draw();
  if (!Q.has('q') && real < .3) { fT += real; if (++fN >= 50) { const a = fT / fN; fT = fN = 0; if (a > 1 / 42) { if (++slow > 1 && scale > .5) { slow = 0; scale = Math.max(.5, scale * .84); resize(); } } else slow = 0; } }
}
export function tick(dt) {
  if (S.mode === 'ergebnis') { S.t += dt; S.T += dt; R.step(dt); } else { acc += dt; let n = 0; while (acc >= 1 / 180 && n++ < 12) { step(1 / 180); acc -= 1 / 180; if (S.mode === 'ergebnis') break; } if (n > 11) acc = 0; if (S.mode !== 'ergebnis') { const P = worldPos(); place(P, S.pitch, S.yaw, S.mode === 'flug' ? S.roll : 0, S.tilt || 0, jumper.pose, S.mode === 'flug' ? gust(S.T * 5, 2) * 1.4 : S.mode === 'anlauf' ? gust(S.T * 9, 4) * .5 : 0, S.mode === 'sturz'); camera(dt); } if (S.mode !== 'menu') hud(dt); }
  if (S.mode !== 'sturz' && S.mode !== 'ergebnis') S.tilt = 0;
  shared.uTime.value += dt; spray.step(dt); const near = clamp(1 - Math.abs(cam.position.x - world.center.x) / 260, 0, 1); snd.frame(S.mode === 'flug' ? 'air' : S.mode === 'anlauf' ? 'inrun' : S.mode === 'auslauf' || S.mode === 'sturz' ? 'ground' : 'idle', S.mode === 'ergebnis' ? 0 : S.v, near); if (S.mode === 'ergebnis' || S.mode === 'auslauf') world.uJubel.value *= 1 - dt * .10;
  const g = jumper.group.position, hs = 3.1 + 0, tgt = a1.copy(g); for (const [l, d] of [[sun, dir1], [sun2, dir2]]) { l.target.position.copy(tgt); l.position.copy(tgt).addScaledVector(d, 70); l.target.updateMatrixWorld(); const c = l.shadow.camera, e = S.mode === 'menu' || S.mode === 'balken' ? 5 : S.mode === 'flug' ? 9 : 4.5; const E = S.mode === 'flug' || S.mode === 'ergebnis' ? 11 : 5.5; if (c.right !== E) { c.left = c.bottom = -E; c.right = c.top = E; c.updateProjectionMatrix(); } }
  post.u.uV.value = S.mode === 'anlauf' ? sm(10, 27, S.v) * .9 : S.mode === 'flug' ? .55 : 0; post.u.uC.value.set(.5, port() ? .5 : .52); post.u.uT.value = (post.u.uT.value + .37) % 10;
}
export function draw() { snow.material.uniforms.uP.value.copy(cam.position); snow.material.uniforms.uT.value = shared.uTime.value; const h = post.rt.height / (2 * Math.tan(cam.fov * RAD / 2)); snow.material.uniforms.uH.value = h; spray.material.uniforms.uH.value = h; post.render(scene, cam); }

(async () => {
  try {
    await Promise.all(DATEIEN.map(async ([n]) => { const b = await get(n); raw[n] = n.endsWith('.json') ? JSON.parse(await b.text()) : await image(b); })); try { await Promise.race([document.fonts.load('800 60px "Barlow Condensed"'), new Promise(r => setTimeout(r, 1500))]); } catch { }
    $('ladetext').textContent = 'Schanze wird aufgebaut'; await new Promise(r => setTimeout(r, 30)); const an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    T.gem = { schnee: tex(raw['schnee_n.webp'], { linear: 1, wrap: 1, an }), rauschen: tex(raw['rauschen.webp'], { linear: 1, wrap: 1, an }), baumSonne: tex(raw['baum_sonne.webp']), baumLicht: tex(raw['baum_licht.webp']), publikum: tex(raw['publikum.webp']) };
    for (const m of ['day', 'dusk']) { T[m] = { f: tex(raw[`${m}_f.webp`], { an: 2 }), r: tex(raw[`${m}_r.webp`], { nomip: 1 }), l: tex(raw[`${m}_l.webp`], { nomip: 1 }), s: tex(raw[`${m}_s.webp`], { nomip: 1 }), env: tex(raw[`${m}_e.webp`], { nomip: 1 }) }; T[m].s.wrapS = THREE.RepeatWrapping; }
    pmrem = new THREE.PMREMGenerator(renderer); resize(); shadowSize(); jumper = new Jumper(raw['springer.json']); scene.add(jumper.group); buildHill(Q.get('h') || opt.hill); dome = makeDome(T.day); scene.add(dome); setMood(Q.get('m') || opt.mood); setupBar(); toMenu(); ready = true; tick(.016); draw(); last = performance.now(); hideLoad(); if (!Q.has('halt')) requestAnimationFrame(frame);
    if (Q.has('test')) window.SPIEL = { S, ctrl, tick, draw, toBar, go, jump, pressLand, cam, opt, setMood, buildHill, toMenu, R, renderer, hill: () => hill, world: () => world, scene, jumper, post, place, camera };
  } catch (e) { console.error(e); $('ladetext').textContent = 'Das Spiel konnte nicht geladen werden. Bitte die Seite neu öffnen.'; }
})();
