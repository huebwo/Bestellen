// Gemeinsame Lichtlogik: Sonnenmaske der Bäume, Flutlichtkegel, Dunst, Himmel, Nachbearbeitung
import * as THREE from 'three';

export const SUN = new THREE.Vector3(Math.cos(21 * Math.PI / 180) * Math.cos(62 * Math.PI / 180), Math.sin(21 * Math.PI / 180), -Math.cos(21 * Math.PI / 180) * Math.sin(62 * Math.PI / 180));
const R = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize(), U = new THREE.Vector3().crossVectors(SUN, R).normalize();
export const lightFrame = { r: R, u: U, c: new THREE.Vector3(135, -50, 0), half: 230 };

export const shared = {
  uMask: { value: null }, uMaskOn: { value: 0 }, uNight: { value: 0 }, uTime: { value: 0 },
  uLR: { value: R }, uLU: { value: U }, uLC: { value: lightFrame.c }, uLH: { value: lightFrame.half },
  uFlood: { value: new THREE.Vector4(-140, 330, 34, 40) }
};

const MASK = `
uniform sampler2D uMask; uniform float uMaskOn, uNight; uniform vec3 uLR, uLU, uLC; uniform float uLH; uniform vec4 uFlood;
float sonne(vec3 p){ vec3 d=p-uLC; vec2 q=vec2(dot(d,uLR),dot(d,uLU))/uLH; if(max(abs(q.x),abs(q.y))>.995) return 1.; return mix(1., texture2D(uMask,q*.5+.5).r, uMaskOn); }
float bauten(vec3 p){ if(uNight>.5) return 1.; vec3 d=p-uLC; vec2 q=vec2(dot(d,uLR),dot(d,uLU))/uLH; if(max(abs(q.x),abs(q.y))>.995) return 1.; return texture2D(uMask,q*.5+.5).g; }
float flut(vec3 p){ float a=max(0.,abs(p.z)-uFlood.z)/uFlood.w; float b=max(0.,max(uFlood.x-p.x,p.x-uFlood.y))/45.; float x=(p.x-uFlood.x)/(uFlood.y-uFlood.x); float pool=.80+.24*cos(x*22.)*smoothstep(4.,uFlood.z,abs(p.z))+.10*cos(x*22.+.6); return exp(-a*a*1.1-a*.5-b*b)*pool; }
float lichtMaske(vec3 p){ return uNight>.5 ? flut(p) : sonne(p); }
`;
export const maskGLSL = MASK;

// Baut Sonnen-/Flutlichtmaske in ein Standardmaterial ein
export function lit(mat, extra) {
  const prev = extra;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w4=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      w4=instanceMatrix*w4;
      #endif
      vWp=(modelMatrix*w4).xyz; }`);
    let lb = THREE.ShaderChunk.lights_fragment_begin.replaceAll('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= lm;').replace('getAmbientLightIrradiance( ambientLightColor )', 'getAmbientLightIrradiance( ambientLightColor ) + vec3(.62,.65,.70)*uNight*lm');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + MASK)
      .replace('#include <lights_fragment_begin>', 'float lm=lichtMaske(vWp);\n' + lb);
    if (prev) prev(sh);
  };
  mat.customProgramCacheKey = () => 'lit' + (extra ? extra.toString().length + (extra.key || '') : '');
  return mat;
}

export function makeDome(tex) {
  const u = { tF: { value: tex.f }, tR: { value: tex.r }, tL: { value: tex.l }, tS: { value: tex.s }, uG: { value: 1 }, uNight: shared.uNight, uSun: { value: SUN } };
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }`,
    fragmentShader: `varying vec3 vP; uniform sampler2D tF,tR,tL,tS; uniform float uG,uNight; uniform vec3 uSun;
    void main(){ vec3 d=normalize(vP); float lon=degrees(atan(d.z,d.x)), lat=degrees(asin(clamp(d.y,-1.,1.)));
      float v=(clamp(lat,-19.9,21.8)+20.)/42.; vec3 c;
      vec2 gx=dFdx(vec2(d.x,d.z)), gy=dFdy(vec2(d.x,d.z));
      if(abs(lon)<=60.) c=texture2D(tF,vec2((lon+60.)/120.,v)).rgb;
      else if(lon>0.) c=textureLod(tR,vec2((lon-60.)/120.,v),0.).rgb;
      else c=textureLod(tL,vec2((lon+180.)/120.,v),0.).rgb;
      vec3 s=textureLod(tS,vec2(lon/360.+.5,lat/180.+.5),0.).rgb;
      c=mix(c,s,smoothstep(16.,21.5,lat));
      c*=uG;
      if(uNight<.5){ float a=dot(d,uSun); c+=vec3(1.,.86,.62)*(pow(max(a,0.),900.)*3.+pow(max(a,0.),60.)*.55+pow(max(a,0.),9.)*.16); c+=vec3(1.,.93,.8)*smoothstep(.99992,.99997,a)*60.; }
      gl_FragColor=vec4(c,1.); }`
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(3000, 64, 48), m); s.position.set(60, -8, 0); s.frustumCulled = false; s.renderOrder = 5; s.matrixAutoUpdate = false; s.updateMatrix(); s.updateMatrixWorld(true);
  s.userData.u = u; return s;
}

// Endbild: Filmkurve, Überstrahlung, Vignette, Korn, leichte Bewegungsunschärfe am Rand
export class Post {
  constructor(r) {
    this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.samples = 4;
    this.u = { t: { value: null }, b: { value: null }, uE: { value: .95 }, uT: { value: 0 }, uV: { value: 0 }, uC: { value: new THREE.Vector2(.5, .5) }, uB: { value: .1 }, uA: { value: 1 }, uFlash: { value: 0 }, uBar: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 v; uniform sampler2D t,b; uniform float uE,uT,uV,uB,uA,uFlash; uniform vec2 uC;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uT*7.13)*43758.5453); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 d=v-uC; float r=length(d*vec2(uA,1.)); vec3 c;
        float s=uV*smoothstep(.22,.95,r)*.05;
        if(s>.0006){ c=vec3(0.); float j=h(gl_FragCoord.xy); for(int i=0;i<7;i++){ c+=min(texture2D(t,uC+d*(1.-s*(float(i)+j)/7.)).rgb,vec3(3.)); } c/=7.; } else c=texture2D(t,v).rgb;
        vec3 bl=texture2D(b,v).rgb; c=mix(c,bl,uB);
        c*=uE*(1.-.34*pow(r*1.12,2.6)); c=aces(c);
        c=mix(c,c*c*(3.-2.*c),.16); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.06);
        c=pow(c,vec3(1./2.2)); c+=(h(gl_FragCoord.xy+3.)-.5)*.022; c=mix(c,vec3(1.),uFlash);
        gl_FragColor=vec4(c,1.); }`
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.bm = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, d: { value: new THREE.Vector2() }, k: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 d; uniform float k;
      void main(){ vec3 c=vec3(0.); float w=0.; for(int i=-4;i<=4;i++){ float g=exp(-float(i*i)/7.); vec3 q=texture2D(t,v+d*float(i)*1.4).rgb; q=min(q,vec3(14.)); if(k>.5) q*=smoothstep(.2,1.6,max(q.r,max(q.g,q.b))); c+=q*g; w+=g; } gl_FragColor=vec4(c/w,1.); }`
    });
    this.bq = new THREE.Mesh(this.quad.geometry, this.bm); this.bs = new THREE.Scene(); this.bs.add(this.bq); this.bq.frustumCulled = false;
  }
  size(w, h, samples) {
    this.dispose(); const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples }); const bw = Math.max(64, w >> 2), bh = Math.max(64, h >> 2);
    this.b1 = new THREE.WebGLRenderTarget(bw >> 1, bh >> 1, { ...o, depthBuffer: false }); this.b2 = this.b1.clone(); this.u.uA.value = w / h;
  }
  dispose() { for (const k of ['rt', 'b1', 'b2']) this[k]?.dispose(); }
  render(scene, cam) {
    const r = this.r; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    const b = this.bm.uniforms, W = this.b1.width, H = this.b1.height;
    b.t.value = this.rt.texture; b.k.value = 1; b.d.value.set(1 / W, 0); r.setRenderTarget(this.b1); r.render(this.bs, this.cam);
    b.t.value = this.b1.texture; b.k.value = 0; b.d.value.set(0, 1 / H); r.setRenderTarget(this.b2); r.render(this.bs, this.cam);
    b.t.value = this.b2.texture; b.d.value.set(3 / W, 0); r.setRenderTarget(this.b1); r.render(this.bs, this.cam);
    b.t.value = this.b1.texture; b.d.value.set(0, 3 / H); r.setRenderTarget(this.b2); r.render(this.bs, this.cam);
    this.u.t.value = this.rt.texture; this.u.b.value = this.b2.texture; r.setRenderTarget(null); r.render(this.scene, this.cam);
  }
}
