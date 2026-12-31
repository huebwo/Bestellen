// Schanze, Gelände, Wald, Stadion
import * as THREE from 'three';
import { mergeGeometries } from './geo.js';
import { shared, lit, maskGLSL, lightFrame, SUN } from './licht.js';
import { RAD } from './physik.js';

const W = 25;                       // halbe Breite des Aufsprunghangs
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const fbm = (x, y) => vn(x, y) * .55 + vn(x * 2.1, y * 2.1) * .28 + vn(x * 4.3, y * 4.3) * .17;

export class World {
  constructor(hill, tex, scene, quality) {
    this.hill = hill; this.tex = tex; this.g = new THREE.Group(); scene.add(this.g); this.q = quality; this.flags = []; this.lamps = [];
    this.X0 = hill.x0; this.Y0 = hill.y0;
    this.endX = this.X0 + hill.xmax; this.bottomY = this.Y0 + hill.Y.at(-1);
    this.runX = this.X0 + hill.slopes.find(s => s[1] <= 0)[0];      // Beginn des Auslaufs
    shared.uFlood.value.set(this.X0 - 95, this.runX + 95, W + 7, 34);
    this.mats(); this.snow(); this.ground(); this.trees(); this.inrun(); this.towers(); this.stadium(); this.signs();
  }
  half(x) { return W + 17 * smooth(this.runX - 34, this.runX + 26, x); }       // Auslauf wird breiter
  hillY(x) { return this.Y0 + this.hill.y(Math.max(0, x - this.X0)); }
  natY(x, z) {                                                                 // natürliches Gelände neben der Schanze
    const X0 = this.X0, a = Math.abs(z); let y;
    if (x >= X0) { const b = this.hillY(Math.min(x, this.endX)); y = b + 1.2 - 2.2 * smooth(X0 + 30, X0, x) + (x > this.endX ? -(x - this.endX) * .035 : 0); }
    else { const d = X0 - x; y = this.Y0 - this.hill.lip - 2 + d * .36 + Math.max(0, d - 60) * .06; }
    const side = Math.max(0, a - 30); y += Math.min(28, side * .11) * smooth(this.endX + 60, this.runX - 20, x) + (fbm(x * .03 + 9, z * .03) - .5) * 5 * smooth(0, 40, side) + (fbm(x * .2, z * .2) - .5) * 1.1 * smooth(0, 10, side);
    if (x > 470) y += (fbm(x * .02, z * .021) - .5) * 9 * smooth(470, 520, x) - (x - 470) * .05;
    return y;
  }
  groundY(x, z) { const h = this.half(x), a = Math.abs(z); if (x > this.X0 && x < this.endX && a < h) return this.hillY(x) + this.berm(x, a, h); return this.natY(x, z); }
  berm(x, a, h) { return .55 * smooth(h - 3.2, h - .6, a); }
  mats() {
    const M = o => lit(new THREE.MeshStandardMaterial(o));
    this.m = {
      beton: M({ color: 0x9a9b98, roughness: .85 }), stahl: M({ color: 0x5f666d, roughness: .5, metalness: .7 }), dunkel: M({ color: 0x1b1f24, roughness: .6 }), weiss: M({ color: 0xe9ebee, roughness: .5 }), holz: M({ color: 0x9a7048, roughness: .75 }),
      rot: M({ color: 0xb8170f, roughness: .5 }), blau: M({ color: 0x12306f, roughness: .5 }), glas: M({ color: 0x1b2a36, roughness: .08, metalness: .85 }), schnee: M({ color: 0xe6ecf4, roughness: .8 }),
      licht: new THREE.MeshBasicMaterial({ color: 0xffffff })
    };
    // leichte Unregelmäßigkeit auf Beton und Holz
    for (const k of ['beton', 'holz', 'weiss']) { const m = this.m[k], amp = k === 'weiss' ? .07 : .22; const f = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{ vec2 q=vec2(vWp.x+vWp.z*.7,vWp.y); float n=fract(sin(dot(floor(q*vec2(${k === 'holz' ? '7.,1.2' : '.55,.8'})),vec2(12.9,78.2)))*43758.5); float s=fract(sin(dot(floor(q*vec2(9.,2.)),vec2(39.3,11.1)))*24634.6); diffuseColor.rgb*=1.-${amp.toFixed(2)}*(n*.6+s*.4); }`); }; f.key = k; lit(m, f); }
  }
  snowMat(kind) {
    const h = this.hill, t = this.tex, lines = kind === 'hang';
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .72, metalness: 0, normalMap: t.schnee, envMapIntensity: 1 });
    const f = sh => {
      Object.assign(sh.uniforms, { uNoise: { value: t.rauschen }, uK: { value: h.K }, uHS: { value: h.HS }, uBest: this.uBest || (this.uBest = { value: 0 }), uRun: { value: this.runX } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aD; varying float vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=aD;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying float vD; uniform sampler2D uNoise; uniform float uK,uHS,uBest,uRun; float gSpark;
        float strich(float d,float w){ float f=fwidth(vD)*.75; return smoothstep(w+f,w-f*.2,abs(vD-d)); }
        float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }`)
        .replace('#include <normal_fragment_maps>', `
        vec2 wp=vWp.xz; float dist=length(vViewPosition);
        vec3 n1=texture2D(normalMap,wp*.62).xyz*2.-1., n2=texture2D(normalMap,wp*.105+.31).xyz*2.-1., n3=texture2D(normalMap,wp.yx*.019+.7).xyz*2.-1.;
        float gl=${lines ? '.8' : '1.3'}; vec2 nn=n1.xy*.42*gl+n2.xy*.55*gl+n3.xy*.75*gl;
        ${lines ? `float walz=fract(vWp.z/4.6)-.5; nn.y+=.10*sign(walz)*smoothstep(.5,.40,abs(walz)); nn.y+=sin(vWp.z*125.)*.13*(1.-smoothstep(3.,13.,dist));
        if(vWp.x>uRun-25.){ float sp=texture2D(uNoise,vec2(wp.x*.004,wp.y*.33)).r; nn.y+=(sp-.5)*1.1*smoothstep(uRun-25.,uRun+8.,vWp.x); }` : ''}
        vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz), ex=normalize((viewMatrix*vec4(1.,0.,0.,0.)).xyz), ez=normalize((viewMatrix*vec4(0.,0.,1.,0.)).xyz);
        normal=normalize(normal+ex*nn.x*.5+ez*nn.y*.5);
        { vec2 g=wp*46.; vec2 id=floor(g); float r=h21(id), r2=h21(id+7.7); vec3 sn=normalize(normal+(vec3(r,r2,h21(id+3.1))-.5)*1.5); vec3 V=normalize(vViewPosition);
          #if NUM_DIR_LIGHTS > 0
          vec3 H=normalize(V+directionalLights[0].direction); float s=pow(max(dot(sn,H),0.),260.); vec2 c=fract(g)-.5; gSpark=s*step(.72,r2)*smoothstep(.42,.1,length(c))*(1.-smoothstep(9.,30.,dist))*26.;
          #endif
        }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        { float a=texture2D(uNoise,vWp.xz*.013).r, b=texture2D(uNoise,vWp.xz*.17).r; vec3 sc=vec3(.90,.925,.955)*(1.+(a-.5)*.10+(b-.5)*.07);
          ${lines ? `float wz=step(0.,fract(vWp.z/9.2)-.5); sc*=1.-.022*wz;
          float az=abs(vWp.z);
          if(vD>0.){
            float grob=texture2D(uNoise,vWp.xz*.9).r, fein=h21(floor(vWp.xz*vec2(38.,16.))), fein2=h21(floor(vWp.xz*vec2(21.,47.))+9.);
            // Fichtenzweige als Weitenmarkierung
            float m10=abs(mod(vD+5.,10.)-5.), inn=step(vD,uHS+22.)*step(uK*.36,vD);
            float zw=smoothstep(.30+fwidth(vD),.08,m10)*inn*smoothstep(${(W - 2.5).toFixed(1)},${(W - 3).toFixed(1)},az)*step(3.4,az);
            zw=max(zw,smoothstep(.45,.1,abs(az-${(W - 3.4).toFixed(1)}))*inn*.9);
            float nad=step(.52,fein*.55+grob*.75)+step(.70,fein2*.5+grob*.6); nad=mix(min(nad,1.),.62,smoothstep(.015,.10,fwidth(vD))); vec3 grn=mix(vec3(.020,.048,.022),vec3(.05,.085,.04),fein2);
            sc=mix(sc,grn,clamp(zw*nad,0.,1.)*.92);
            float br=.92-.25*b; sc=mix(sc,vec3(.72,.035,.03),strich(uK,.17)*br*step(az,${(W - 2.6).toFixed(1)}));
            sc=mix(sc,vec3(.72,.035,.03),strich(uHS,.17)*br*step(az,${(W - 2.6).toFixed(1)}));
            sc=mix(sc,vec3(.03,.10,.50),(strich(uK-15.,.10)+strich(uK+(uHS-uK)*.5,.10))*br*step(az,${(W - 2.6).toFixed(1)}));
          }` : `float fl=texture2D(uNoise,vWp.xz*.05+.4).r; sc*=1.-.16*smoothstep(30.,46.,abs(vWp.z))*smoothstep(.35,.7,fl);`}
          diffuseColor.rgb=sc; }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          ${lines ? `if(uBest>1.){ float g=strich(uBest,.11)+strich(uBest,.5)*.18; totalEmissiveRadiance+=vec3(.02,1.5,.25)*g*step(abs(vWp.z),${(W - 1).toFixed(1)}); }` : ''}`)
        .replace('#include <opaque_fragment>', `outgoingLight+=vec3(1.,.95,.85)*gSpark*lichtMaske(vWp);\n#include <opaque_fragment>`);
    sh.fragmentShader = sh.fragmentShader.replace('float lm=lichtMaske(vWp);', 'float lm=lichtMaske(vWp)*bauten(vWp);'); }; f.key = kind + h.id; return lit(m, f);
  }
  snow() { // Aufsprunghang und Auslauf
    const h = this.hill, nx = Math.ceil(h.xmax / 1.5), nz = 44, pos = [], d = [], idx = [], uv = [];
    for (let i = 0; i <= nx; i++) { const x = i / nx * h.xmax, X = this.X0 + x, w = this.half(X) + .2, y = this.hillY(X), D = h.dist(x);
      for (let j = 0; j <= nz; j++) { let u = j / nz * 2 - 1; u = Math.sign(u) * Math.pow(Math.abs(u), .8); const z = u * w, a = Math.abs(z); pos.push(X, y + this.berm(X, a, w - .2) + (a > w - .5 ? -.0 : 0), z); d.push(D); uv.push(X, z); }
      if (i) for (let j = 0; j < nz; j++) { const a = (i - 1) * (nz + 1) + j, b = a + nz + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 1)); g.setIndex(idx); g.computeVertexNormals();
    const m = this.hang = new THREE.Mesh(g, this.snowMat('hang')); m.receiveShadow = true; this.add(m);
  }
  add(m) { m.updateMatrixWorld(true); this.g.add(m); return m; }
  ground() {
    const xs = [], zs = []; for (let x = -420; x < 660; x += (x > this.X0 - 100 && x < this.endX) ? 5 : 12) xs.push(x);
    for (let z = -430; z <= 430; z += Math.abs(z) < 70 ? 2.5 : 12) zs.push(z);
    const pos = [], uv = [], d = [], idx = [], n = zs.length;
    xs.forEach((x, i) => zs.forEach((z, j) => {
      const a = Math.abs(z), h = this.half(x), inX = x > this.X0 + 2 && x < this.endX - 2; let y = this.natY(x, z);
      if (inX) { const k = smooth(h - .5, h + 5, a), hy = this.hillY(x) + .5; y = a < h - 1.5 ? hy - 3.5 : hy * (1 - k) + y * k; }
      const r = Math.max(Math.abs(z) - 250, 0) / 180; y -= r * r * 10; 
      pos.push(x, y, z); uv.push(x, z); d.push(-1);
      if (i && j) { const q = i * n + j; idx.push(q - n - 1, q - n, q - 1, q - n, q, q - 1); }
    }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 1)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.snowMat('wald')); m.receiveShadow = false; this.add(m);
  }
  trees() {
    const R = rnd(7), T = [], X0 = this.X0, inrunW = 13, N = this.q > 1 ? 6800 : this.q ? 5000 : 3200; let tries = 0;
    const stand = (x, z) => x > this.runX - 6 && x < this.endX - 10 && Math.abs(z) < 88;
    while (T.length < N && tries++ < N * 14) {
      const x = R() < .12 ? 430 + R() * 215 : -330 + R() * 780, sgn = R() < .5 ? -1 : 1, near = Math.pow(R(), 1.9); const h = x < X0 - 4 ? inrunW : this.half(x) + 8, z = sgn * (h + near * 260);
      if (x > this.endX + 10 && Math.abs(z) < 26 + (x - this.endX) * .42 + 18 * Math.sin(x * .031)) continue; if (stand(x, z)) continue;
      if (Math.abs(z) < 47 && x > X0 - 4 && fbm(x * .06, z * .06 + 3) > .60) continue;
      if (z > 0 && Math.hypot(x - this.judge().x, z - this.judge().z) < 15) continue; if (z < 0 && Math.abs(x - X0 - 14) < 9 && z > -44) continue;
      if (fbm(x * .018 + 5, z * .018) > .66 && Math.abs(z) > 60) continue;
      const k = R(), ty = k < .34 ? 0 : k < .62 ? 1 : k < .86 ? 2 : 3, H = [23, 20, 25, 14][ty] * (.72 + .5 * R()) * (Math.abs(z) < h + 7 ? .82 : 1);
      T.push([x, this.groundY(x, z) - .35, z, H, ty, .80 + .38 * R(), near]);
    }
    for (let i = 0; i < 34; i++) for (const z of [-1.17, 1.17]) { const s = i < 14 ? i * .6 + .25 : 9 + (i - 14) * 5, p = this.hill.track(s); if (s < this.hill.inrun - 3) T.push([X0 + p.x, this.Y0 + p.y - .02, z + (R() - .5) * .06, .42 + R() * .2, 1 + 2 * Math.floor(R() * 2), .8 + R() * .3, 0]); }
    T.sort((a, b) => Math.abs(a[2]) - Math.abs(b[2]));
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = new Float32Array(T.length * 4), B = new Float32Array(T.length * 3); T.forEach((t, i) => { A.set(t.slice(0, 4), i * 4); B.set([t[4], t[5], t[6]], i * 3); });
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 3)); g.instanceCount = T.length;
    const U = { ...shared, tS: { value: this.tex.baumSonne }, tA: { value: this.tex.baumLicht }, uAmb: this.uAmb = { value: new THREE.Vector3(.3, .45, .8) }, uSunC: this.uSunC = { value: new THREE.Vector3(1, 1, 1) }, uFog: this.uFog = { value: new THREE.Vector4(.3, .45, .7, .00035) } };
    const m = new THREE.ShaderMaterial({
      uniforms: U, alphaToCoverage: true, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aA; attribute vec3 aB; varying vec2 vUv; varying vec3 vB; varying vec3 vW; varying float vH;
      void main(){ vec3 b=aA.xyz; vec3 c=cameraPosition-b; vec2 f=normalize(c.xz); vec3 r=vec3(f.y,0.,-f.x); float el=c.y/max(length(c.xz),1.); vec3 up=normalize(vec3(-f.x*clamp(el,-.2,1.)*.38,1.,-f.y*clamp(el,-.2,1.)*.38));
        vec3 p=b+r*position.x*aA.w*.515+up*position.y*aA.w*1.03; vUv=vec2((position.x+.5+aB.x)*.25,position.y); vB=aB; vW=p; vH=position.y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vB; varying vec3 vW; varying float vH; uniform sampler2D tS,tA; uniform vec3 uAmb,uSunC; uniform vec4 uFog; ${maskGLSL}
      void main(){ vec4 a=texture2D(tA,vUv,-.6); float al=a.a; al=clamp((al-.42)/max(fwidth(al),.0001)+.5,0.,1.); if(al<.04) discard;
        vec3 c; vec3 am=a.rgb/max(a.a,.2); if(uNight<.5){ vec4 s=texture2D(tS,vUv,-.6); vec3 su=s.rgb/max(s.a,.2)*2.2; float deep=clamp(vB.z*2.2,0.,1.); float sh=mix(1.,smoothstep(.1,.75,vH+.08),deep*.85); c=mix(am*uAmb*.6,su*uSunC,sh); }
        else { float f=flut(vW); c=am*(uAmb+uSunC*f*mix(1.,.55,vH)*(.75+.25*vB.y)); }
        c*=vB.y*mix(.50,.92,smoothstep(0.,.35,vH)); c=mix(c,c*c*1.6,.22); float d=length(vW-cameraPosition); c*=mix(1.,.60,smoothstep(35.,230.,d))*vec3(.96,.99,1.05); c=mix(uFog.rgb,c,exp(-d*uFog.w)); gl_FragColor=vec4(c,al); }`
    });
    const mesh = this.treeMesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; this.add(mesh); this.T = T;
  }
  sunMask(r) { // Baumschatten einmalig aus Sicht der Sonne aufnehmen
    const S = this.q > 1 ? 2048 : 1536, rt = this.maskRT = new THREE.WebGLRenderTarget(S, S, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    lightFrame.c.set(this.X0 + this.hill.xmax * .36, this.hillY(this.X0 + this.hill.xmax * .36), 0); const half = lightFrame.half = this.hill.xmax * .5 + 40; shared.uLH.value = half;
    const L = lightFrame, cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 1500); cam.position.copy(L.c).addScaledVector(SUN, 700); cam.up.copy(L.u); cam.lookAt(L.c); cam.updateMatrixWorld(true);
    const q = this.T.filter(t => Math.abs(t[2]) < 130 && t[3] > 2 && !(t[0] < this.X0 - 6 && Math.abs(t[2]) < 60 && hash(t[0], t[2]) > .2)), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', this.treeMesh.geometry.getAttribute('position')); g.setIndex(this.treeMesh.geometry.index);
    const A = new Float32Array(q.length * 4), B = new Float32Array(q.length); q.forEach((t, i) => { A.set(t.slice(0, 4), i * 4); B[i] = t[4]; }); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 1)); g.instanceCount = q.length;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true, uniforms: { tA: { value: this.tex.baumLicht }, r: { value: L.r } },
      vertexShader: `attribute vec4 aA; attribute float aB; varying vec2 v; uniform vec3 r; void main(){ vec3 p=aA.xyz+r*position.x*aA.w*.515+vec3(0.,1.,0.)*position.y*aA.w*1.03; v=vec2((position.x+.5+aB)*.25,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 v; uniform sampler2D tA; void main(){ float a=smoothstep(.25,.6,texture2D(tA,v).a)*.93; gl_FragColor=vec4(1.-a,1.,1.,1.); }` });
    const sc = new THREE.Scene(), me = new THREE.Mesh(g, m); me.frustumCulled = false; sc.add(me);
    // Bauwerke ebenfalls
    const black = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .05, 1), side: THREE.DoubleSide, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, toneMapped: false }); for (const o of this.solids || []) { const c = new THREE.Mesh(o.geometry, black); c.matrixAutoUpdate = false; c.matrixWorld.copy(o.matrixWorld); c.matrix.copy(o.matrixWorld); c.material.depthTest = false; sc.add(c); }
    const old = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(); r.setRenderTarget(rt); r.setClearColor(0xffffff, 1); r.clear(); r.render(sc, cam); r.setRenderTarget(null); r.setClearColor(old, oa); shared.uMask.value = rt.texture;
  }
  judge() { const h = this.hill, x = this.X0 + h.xAt(h.K * .78); return { x, z: 37 }; }
  solid(m) { (this.solids ||= []).push(m); m.castShadow = true; m.receiveShadow = true; return this.add(m); }
  beamAlong(sA, sB, step, w0, w1, y0, y1, mat, solid = true) { // Kasten entlang der Anlaufspur
    const h = this.hill, pos = [], idx = [], uv = []; let n = 0; const q = [[w0, y0], [w1, y0], [w1, y1], [w0, y1]];
    for (let s = sA; ; s = Math.min(sB, s + step)) { const p = h.track(s), nx = Math.sin(p.a), ny = Math.cos(p.a); for (const [z, y] of q) { pos.push(this.X0 + p.x + nx * y, this.Y0 + p.y + ny * y, z); uv.push(s, z); }
      if (n) { const a = (n - 1) * 4, b = n * 4; for (let k = 0; k < 4; k++) { const i = a + k, j = a + (k + 1) % 4, l = b + (k + 1) % 4, m = b + k; idx.push(i, l, j, i, m, l); } } n++; if (s >= sB) break; }
    idx.push(0, 1, 2, 0, 2, 3); const e = (n - 1) * 4; idx.push(e, e + 2, e + 1, e, e + 3, e + 2);
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); return solid ? this.solid(m) : (m.receiveShadow = true, this.add(m));
  }
  inrun() {
    const h = this.hill, L = h.inrun, m = this.m, top = L + 9;
    // Spur mit zwei Eisrillen
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#e9eef5'; g.fillRect(0, 0, 512, 1024); const r = rnd(3);
    for (let i = 0; i < 9000; i++) { const v = 200 + r() * 55; g.fillStyle = `rgba(${v - 8},${v},${v + 8},.35)`; g.fillRect(r() * 512, r() * 1024, 1 + r() * 3, 2 + r() * 26); }
    for (const x of [512 * (.5 - .172 / 2.0), 512 * (.5 + .172 / 2.0)]) { const w = 34; let l = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); l.addColorStop(0, '#6f8299'); l.addColorStop(.18, '#8fa5bb'); l.addColorStop(.5, '#c3d3e2'); l.addColorStop(.86, '#eef4fa'); l.addColorStop(1, '#9fb2c6'); g.fillStyle = l; g.fillRect(x - w / 2, 0, w, 1024); g.fillStyle = 'rgba(40,60,85,.35)'; for (let i = 0; i < 64; i++) g.fillRect(x - w / 2, i * 16, w, 1.6); g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 40; i++) g.fillRect(x - w / 2 + r() * w, 0, 1, 1024); }
    const tx = new THREE.CanvasTexture(c); tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 16; const pos = [], uv = [], idx = []; let n = 0;
    for (let s = 0; ; s = Math.min(L + 4, s + 1.2)) { const p = h.track(s); for (const z of [-1, 1]) { pos.push(this.X0 + p.x, this.Y0 + p.y, z); uv.push(z * .5 + .5, s / 2); } if (n) { const a = n * 2; idx.push(a - 2, a, a - 1, a - 1, a, a + 1); } n++; if (s >= L + 4) break; }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx.map((v, i) => idx[i - i % 3 + [0, 2, 1][i % 3]])); G.computeVertexNormals();
    const spur = new THREE.Mesh(G, lit(new THREE.MeshPhysicalMaterial({ map: tx, roughness: .34, clearcoat: .35, clearcoatRoughness: .25, side: THREE.DoubleSide }))); spur.receiveShadow = true; this.add(spur);
    // Schneebett, Seitenwände, Träger, Gehweg
    for (const k of [-1, 1]) { const a = z => k > 0 ? z : [-z[1], -z[0]]; let b;
      b = a([1, 1.32]); this.beamAlong(0, top, 2, b[0], b[1], -.05, .03, m.schnee, false); b = a([1.32, 1.42]); this.beamAlong(1.5, top, 2, b[0], b[1], -.35, .62, k > 0 ? m.weiss : m.weiss);
      b = a([1.30, 1.44]); this.beamAlong(1.5, top, 2, b[0], b[1], .62, .67, m.blau, false);
      b = a([1.42, 2.5]); this.beamAlong(9, top, 2, b[0], b[1], -.45, -.33, m.stahl);
      b = a([2.46, 2.5]); this.beamAlong(9, top, 2, b[0], b[1], .62, .66, m.stahl, false); this.beamAlong(9, top, 2, b[0], b[1], .15, .18, m.stahl, false); }
    this.beamAlong(.02, top, 2, -1.45, 1.45, -1.5, -.06, m.beton);
    // Geländerpfosten, Stufen, Markierungszweige
    const post = new THREE.BoxGeometry(.05, 1.05, .05), nP = Math.floor((top - 9) / 1.6), I = new THREE.InstancedMesh(post, m.stahl, nP * 2), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(); let k = 0;
    for (let i = 0; i < nP; i++) for (const z of [-2.48, 2.48]) { const p = h.track(9 + i * 1.6); I.setMatrixAt(k++, M4.compose(V.set(this.X0 + p.x, this.Y0 + p.y + .15, z), Q.identity(), S1)); } I.frustumCulled = false; this.add(I);
    const st = new THREE.InstancedMesh(new THREE.BoxGeometry(.3, .04, 1), m.beton, 2 * Math.floor((top - 9) / .42)); k = 0; for (let i = 0; i < st.count / 2; i++) for (const z of [-1.95, 1.95]) { const p = h.track(9 + i * .42), y = -.3; st.setMatrixAt(k++, M4.compose(V.set(this.X0 + p.x + Math.sin(p.a) * y, this.Y0 + p.y + Math.cos(p.a) * y, z), Q.identity(), S1)); } st.frustumCulled = false; st.receiveShadow = true; this.add(st);
    // Schanzentisch vorn
    const f = new THREE.Mesh(new THREE.BoxGeometry(1.2, h.lip + 3, 7), m.beton); f.position.set(this.X0 - 1.0, this.Y0 - (h.lip + 3) / 2 - .75, 0); this.solid(f);
    const sn = new THREE.Mesh(new THREE.BoxGeometry(9, 1.2, 9), m.schnee); sn.position.set(this.X0 - 6.5, this.Y0 - 2.4, 0); this.solid(sn);
    const kante = new THREE.Mesh(new THREE.BoxGeometry(.07, .05, 2.9), m.rot); kante.position.set(this.X0 + .02, this.Y0 - .035, 0); this.add(kante);
    // Stützen bis zum Hang
    for (let s = 16; s < top; s += 13.5) { const p = h.track(s), x = this.X0 + p.x, y1 = this.Y0 + p.y - 1.3, y0 = this.natY(x, 0) - 2, H = y1 - y0; if (H < 1.5) continue; for (const z of [-1.05, 1.05]) { const c = new THREE.Mesh(new THREE.BoxGeometry(.8, H, .55), m.beton); c.position.set(x, y0 + H / 2, z); this.solid(c); } const q = new THREE.Mesh(new THREE.BoxGeometry(.6, .5, 2.4), m.beton); q.position.set(x, y0 + H * .6, 0); this.solid(q); }
    // Startbalken und Turm
    const p = h.track(L), T = new THREE.Group(); T.position.set(this.X0 + p.x, this.Y0 + p.y, 0); const bx = (w, H, d, x, y, z, mm) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), mm); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; T.add(o); return o; };
    this.bar = bx(.16, .09, 2.5, -.36, .47, 0, m.holz); for (const z of [-1.1, 1.1]) bx(.07, .5, .07, -.36, .22, z, m.stahl);
    const t2 = h.track(top), bxT = t2.x - p.x, byT = t2.y - p.y; bx(9, .5, 9, bxT - 4.4, byT - .3, 0, m.beton); bx(6.2, 4.6, 8.4, bxT - 5.6, byT + 2.2, 0, m.holz); bx(.1, 2.2, 6.6, bxT - 2.46, byT + 2.4, 0, m.glas); bx(7.8, .4, 10, bxT - 5.4, byT + 4.7, 0, m.dunkel); bx(7.6, .35, 9.8, bxT - 5.4, byT + 5.05, 0, m.schnee);
    const gY = this.natY(this.X0 + t2.x - 5, 0); const hT = this.Y0 + t2.y - gY; for (const [dx, z] of [[-1.5, -3.4], [-1.5, 3.4], [-8, -3.4], [-8, 3.4]]) bx(1, hT + 3, 1, bxT + dx, byT - (hT + 3) / 2, z, m.beton); this.add(T); T.updateMatrixWorld(true);
    // Ampel
    const am = new THREE.Group(), a2 = h.track(L - 7); am.position.set(this.X0 + a2.x, this.Y0 + a2.y, 1.9); const k1 = new THREE.Mesh(new THREE.BoxGeometry(.12, .8, .3), m.dunkel); k1.position.y = 1.7; am.add(k1); const k2 = new THREE.Mesh(new THREE.BoxGeometry(.06, 1.6, .06), m.stahl); k2.position.y = .7; am.add(k2);
    this.ampel = [0xff2010, 0xffb000, 0x20ff50].map((col, i) => { const b = new THREE.Mesh(new THREE.CircleGeometry(.095, 20), new THREE.MeshBasicMaterial({ color: col })); b.position.set(-.066, 1.95 - i * .24, 0); b.rotation.y = -Math.PI / 2; b.userData.c = new THREE.Color(col); am.add(b); return b; }); this.setAmpel(0); this.add(am);
  }
  setAmpel(k) { this.ampel.forEach((b, i) => b.material.color.copy(b.userData.c).multiplyScalar(i === k ? 5 : .05)); }
  towers() {
    const m = this.m, j = this.judge(), y = this.groundY(j.x, j.z), G = new THREE.Group(); G.position.set(j.x, y, j.z); const bx = (w, H, d, x, yy, z, mm) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), mm); o.position.set(x, yy, z); G.add(o); o.castShadow = o.receiveShadow = true; o.userData.s = 1; return o; };
    bx(7, 11, 6, 0, 3.5, 1, m.beton); for (let i = 0; i < 5; i++) { bx(3.1, 3.0, 5.2, -6 + i * 3.1, 13.2 - i * .9, -.6, m.holz); bx(2.7, 1.5, .1, -6 + i * 3.1, 13.6 - i * .9, -3.24, m.glas); bx(3.5, .3, 6.4, -6 + i * 3.1, 14.85 - i * .9, -.7, m.dunkel); bx(3.4, .22, 6.2, -6 + i * 3.1, 15.1 - i * .9, -.7, m.schnee); } this.add(G);
    // Trainerpodest links am Schanzentisch
    const P = new THREE.Group(), px = this.X0 + 14, pz = -34; P.position.set(px, this.natY(px, pz), pz); const b2 = (w, H, d, x, yy, z, mm) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), mm); o.position.set(x, yy, z); o.userData.s = 1; P.add(o); }; for (const [x, z] of [[-4, -2], [4, -2], [-4, 2], [4, 2]]) b2(.3, 8, .3, x, 3, z, m.stahl); b2(9.4, .25, 5, 0, 7, 0, m.holz); b2(9.4, .08, .08, 0, 8.1, 2.4, m.stahl); b2(9.4, .5, .05, 0, 7.4, 2.45, m.blau); this.add(P); this.coach = new THREE.Vector3(px, P.position.y + 8.7, pz + 1);
    for (const g of [G, P]) { g.updateMatrixWorld(true); g.traverse(o => o.userData.s && (this.solids ||= []).push(o)); }
    // Flutlichtmasten
    const h = this.hill, pole = new THREE.CylinderGeometry(.16, .34, 1, 10), xs = [.06, .36, .66, .93].map(k => this.X0 + (this.runX + 30 - this.X0) * k); this.poles = [];
    for (const x of [this.X0 - 60, ...xs]) for (const s of [-1, 1]) { const inr = x < this.X0, z = s * (inr ? 9 : this.half(x) + 5), gy = this.groundY(x, z) - 1, H = inr ? 38 : 31, p = new THREE.Mesh(pole, m.stahl); p.scale.set(1, H, 1); p.position.set(x, gy + H / 2, z); this.solid(p); const a = new THREE.Group(); a.position.set(x, gy + H, z); a.lookAt(x + (inr ? 12 : x > this.X0 + 30 ? -26 : 18), gy, 0);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.6, .25), m.dunkel); a.add(fr); const la = new THREE.InstancedMesh(new THREE.CircleGeometry(.30, 14), this.m.licht, 15), M = new THREE.Matrix4(); for (let i = 0; i < 15; i++) la.setMatrixAt(i, M.makeTranslation((i % 5 - 2) * .82, (Math.floor(i / 5) - 1) * .8, .14)); a.add(la); this.add(a); a.updateMatrixWorld(true); this.poles.push(a); }
  }
  stadium() {
    const m = this.m, R = rnd(12), P = [], h = this.hill, cx = this.runX + 6, y0 = this.hillY(this.runX + 30), rx = this.endX - cx - 34, rz = this.half(this.runX + 60) + 4;
    // Tribünen: gestufte Bögen
    const step = [], N = this.q > 1 ? 2600 : this.q ? 1900 : 1200;
    const arc = (a, o) => [cx + 8 + Math.cos(a) * (rx + o * .9), Math.sin(a) * (rz + o)];
    const rows = 9; for (let r = 0; r < rows; r++) { const pos = [], idx = []; const n = 70; const o0 = 4 + r * 1.35, yb = .5 + r * .72; for (let i = 0; i <= n; i++) { const a = (-1.62 + 3.24 * i / n); const [x1, z1] = arc(a, o0), [x2, z2] = arc(a, o0 + 1.35); const y = this.hillY(Math.min(x1, this.endX)); const yy = y0 + yb; pos.push(x1, y0 - 3, z1, x1, yy, z1, x2, yy, z2, x2, y0 - 3, z2); if (i) { const b = i * 4, c = b - 4; for (let k = 0; k < 3; k++) idx.push(c + k, c + k + 1, b + k, c + k + 1, b + k + 1, b + k); } }
      let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2)); step.push(g); }
    const st = new THREE.Mesh(mergeGeometries(step), lit(new THREE.MeshStandardMaterial({ color: 0x9da3aa, roughness: .85, side: THREE.DoubleSide }))); st.receiveShadow = true; this.add(st);
    for (let i = 0; i < N; i++) { const r = Math.floor(Math.pow(R(), .85) * rows), a = -1.6 + 3.2 * R(), [x, z] = arc(a, 4.65 + r * 1.35); P.push([x, y0 + .5 + r * .72, z, 1.68 + R() * .24, Math.floor(R() * 16), R()]); }
    // Zuschauer am Hangrand
    for (let i = 0; i < N * .3; i++) { const x = this.X0 + (this.runX - this.X0) * (.52 + .46 * R()), s = R() < .5 ? -1 : 1, z = s * (this.half(x) + 2.6 + R() * 4); if (s > 0 && Math.abs(x - this.judge().x) < 11) continue; P.push([x, this.hillY(x) + .75, z, 1.66 + R() * .24, Math.floor(R() * 16), R()]); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = new Float32Array(P.length * 4), B = new Float32Array(P.length * 2); P.forEach((p, i) => { A.set(p.slice(0, 4), i * 4); B.set(p.slice(4), i * 2); }); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 2)); g.instanceCount = P.length;
    this.uJubel = { value: 0 };
    const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, t: { value: this.tex.publikum }, uAmb: this.uAmb, uSunC: this.uSunC, uFog: this.uFog, uJ: this.uJubel }, alphaToCoverage: true, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aA; attribute vec2 aB; varying vec2 vUv; varying vec3 vW; varying float vR; uniform float uTime,uJ;
      void main(){ vec3 b=aA.xyz; vec2 f=normalize(cameraPosition.xz-b.xz); vec3 r=vec3(f.y,0.,-f.x); float w=uTime*(5.+aB.y*4.)+aB.y*40.; b.y+=max(0.,sin(w))*.22*uJ*step(.25,aB.y); float ty=aB.x; if(uJ>.3&&aB.y>.35&&ty<8.) ty+=8.; float c=mod(ty,8.), l=floor(ty/8.);
        vec3 p=b+r*(position.x+sin(w*.5)*.03*(uJ+.2)*position.y)*aA.w*.62+vec3(0.,1.,0.)*position.y*aA.w*1.24; vUv=vec2((position.x+.5+c)/8.,(position.y+1.-l)*.5); vW=p; vR=aB.y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vW; varying float vR; uniform sampler2D t; uniform vec3 uAmb,uSunC; uniform vec4 uFog; ${maskGLSL}
      void main(){ vec4 a=texture2D(t,vUv,-.5); float al=clamp((a.a-.45)/max(fwidth(a.a),.0001)+.5,0.,1.); if(al<.05) discard; vec3 c=a.rgb/max(a.a,.3); float k=fract(vR*13.7);
        float s=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); float gr=dot(c,vec3(.33)); if(k<.45) c=mix(c,vec3(gr)*vec3(.8,.9,1.1),.8); c*=.45+.75*fract(vR*7.3);
        c*=uNight>.5 ? uAmb+uSunC*flut(vW)*.75 : uAmb*.9+uSunC*vec3(1.35,1.2,1.)*sonne(vW)*.9; float d=length(vW-cameraPosition); c=mix(uFog.rgb,c,exp(-d*uFog.w)); gl_FragColor=vec4(c,al); }` });
    const me = this.crowd = new THREE.Mesh(g, mat); me.frustumCulled = false; me.renderOrder = 1; this.add(me);
    // Banden um den Auslauf
    const bc = document.createElement('canvas'); bc.width = 2048; bc.height = 96; const c = bc.getContext('2d'); const pan = [['#0d2a6b', 'SKISPRINGEN'], ['#c3170f', 'FINALE'], ['#f2f3f5', 'WINTER', '#0d2a6b'], ['#0b6a55', 'FLUGSHOW']]; pan.forEach((p, i) => { c.fillStyle = p[0]; c.fillRect(i * 512, 0, 512, 96); c.fillStyle = p[2] || '#fff'; c.font = '800 66px "Barlow Condensed",Arial Narrow,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p[1], i * 512 + 256, 51); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(i * 512 - 2, 0, 4, 96); });
    const bt = new THREE.CanvasTexture(bc); bt.wrapS = THREE.RepeatWrapping; bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8; const bm = lit(new THREE.MeshStandardMaterial({ map: bt, roughness: .55, side: THREE.DoubleSide }));
    { const pos = [], uv = [], idx = [], n = 90; let u = 0, px, pz; for (let i = 0; i <= n; i++) { const [x, z] = arc(-1.75 + 3.5 * i / n, 0); if (i) u += Math.hypot(x - px, z - pz); px = x; pz = z; const y = this.hillY(Math.min(x, this.endX)); pos.push(x, y - .1, z, x, y + 1.05, z); uv.push(u / 24, 0, u / 24, 1); if (i) { const b = i * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); this.bande = this.solid(new THREE.Mesh(g, bm)); }
    // Seitenbanden am Hang
    for (const s of [-1, 1]) { const pos = [], uv = [], idx = []; let n = 0; for (let x = this.X0 + 12; x < this.runX - 4; x += 3) { const z = s * (this.half(x) + .35), y = this.hillY(x) + .5; pos.push(x, y - .4, z, x, y + .62, z); uv.push(-s * x / 20, 0, -s * x / 20, 1); if (n) { const b = n * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); } n++; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const me = new THREE.Mesh(g, lit(new THREE.MeshStandardMaterial({ color: s < 0 ? 0x0f2c66 : 0x0f2c66, roughness: .6, side: THREE.DoubleSide }))); me.receiveShadow = true; me.castShadow = true; this.add(me); }
    // Fahnen
    const F = [['#c8102e', '#fff', '#c8102e'], ['#000', '#c8102e', '#ffce00'], ['#fff', '#fff', '#dc143c'], ['#fff', '#0b4ea2', '#c8102e'], ['#c8102e', '#fff', '#c8102e'], ['#fff', '#d0002d', '#fff']]; const fg = new THREE.PlaneGeometry(2.6, 1.7, 14, 5); fg.translate(1.3, 0, 0);
    const fm = F.map((f, i) => { const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d'); if (i === 5) { g.fillStyle = '#fff'; g.fillRect(0, 0, 96, 64); g.fillStyle = f[1]; g.beginPath(); g.arc(48, 32, 18, 0, 7); g.fill(); } else if (i === 2) { g.fillStyle = f[0]; g.fillRect(0, 0, 96, 32); g.fillStyle = f[2]; g.fillRect(0, 32, 96, 32); } else f.forEach((q, k) => { g.fillStyle = q; g.fillRect(0, k * 64 / 3, 96, 22); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const e = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float a=position.x/2.6; float w=uTime*7.+modelMatrix[3].x; transformed.z+=sin(position.x*3.1-w)*.22*a; transformed.y+=sin(position.x*1.7-w*.7)*.09*a-a*a*.25; }`); }; e.key = 'fahne' + i; return lit(new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .8 }), e); });
    const fp = new THREE.CylinderGeometry(.05, .07, 11, 8); for (let i = 0; i < 18; i++) { const a = -1.5 + 3 * i / 17, [x, z] = arc(a, 18.5), y = y0 + 6.2, p = new THREE.Mesh(fp, m.weiss); p.position.set(x, y + 1, z); this.add(p); const f = new THREE.Mesh(fg, fm[i % 6]); f.position.set(x, y + 5.4, z); f.rotation.y = .5 + (i % 3) * .1; this.add(f); }
    // Anzeigetafel
    const vc = this.vc = document.createElement('canvas'); vc.width = 512; vc.height = 288; this.vt = new THREE.CanvasTexture(vc); this.vt.colorSpace = THREE.SRGBColorSpace; const [vx, vz] = arc(-.62, 22), V = new THREE.Group(); V.position.set(vx, y0 + 14, vz); V.lookAt(this.X0 + h.xAt(h.K), y0 + 22, 0); const fr = new THREE.Mesh(new THREE.BoxGeometry(16.6, 9.6, .8), m.dunkel); V.add(fr); this.vm = new THREE.MeshBasicMaterial({ map: this.vt }); const sc = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), this.vm); sc.position.z = .42; V.add(sc); for (const x of [-6, 6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.6, 14, .6), m.stahl); b.position.set(x, -10, -.4); V.add(b); } this.add(V); V.updateMatrixWorld(true); this.board(['SKISPRINGEN', this.hill.name, 'HS ' + this.hill.HS]);
    this.center = new THREE.Vector3(this.runX + 45, y0, 0);
  }
  board(l) { const c = this.vc.getContext('2d'); c.fillStyle = '#071a44'; c.fillRect(0, 0, 512, 288); c.fillStyle = '#c3170f'; c.fillRect(0, 0, 512, 58); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 40px "Barlow Condensed",Arial Narrow,sans-serif'; c.fillText(l[0], 256, 31); c.font = '800 118px "Barlow Condensed",Arial Narrow,sans-serif'; const w = c.measureText(l[1]).width; if (w > 480) c.font = `800 ${Math.floor(118 * 480 / w)}px "Barlow Condensed",Arial Narrow,sans-serif`; c.fillText(l[1], 256, 146); c.font = '600 44px "Barlow Condensed",Arial Narrow,sans-serif'; c.fillStyle = '#bcd0f4'; c.fillText(l[2] || '', 256, 245); this.vt.needsUpdate = true; }
  signs() { // Weitentafeln
    const h = this.hill, a = Math.ceil(h.K * .5 / 10) * 10, b = h.HS + 10, L = []; for (let d = a; d <= b; d += 10) L.push(d); const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach((d, i) => { const x = i % 8 * 128, y = Math.floor(i / 8) * 128; g.fillStyle = '#f4f5f7'; g.fillRect(x, y, 128, 128); g.fillStyle = '#0d2256'; g.font = '800 70px "Barlow Condensed",Arial Narrow,sans-serif'; g.fillText(d, x + 64, y + 68); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const rs = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif(!gl_FrontFacing) diffuseColor.rgb=vec3(.35);'); }; rs.key = 'tafel'; const m = lit(new THREE.MeshStandardMaterial({ map: t, roughness: .6, side: THREE.DoubleSide }), rs), gs = [];
    L.forEach((d, i) => { const x = this.X0 + h.xAt(d); for (const s of [-1, 1]) { const q = new THREE.PlaneGeometry(1.5, 1.15), uv = q.getAttribute('uv'); for (let k = 0; k < 4; k++) uv.setXY(k, (i % 8 + uv.getX(k)) / 8, 1 - (Math.floor(i / 8) + 1 - uv.getY(k)) / 4); q.rotateY(-Math.PI / 2 + s * .55); q.translate(x, this.hillY(x) + 1.55, s * (this.half(x) - .7)); gs.push(q); } }); const me = new THREE.Mesh(mergeGeometries(gs), m); me.castShadow = true; this.add(me);
  }
  dispose() { this.g.traverse(o => { o.geometry?.dispose(); }); this.g.removeFromParent(); this.maskRT?.dispose(); }
}
