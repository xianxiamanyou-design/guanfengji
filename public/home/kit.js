// 观风集首页 · 共用工具：噪声、通用天空、通用水面、地形、树、屋檐、船、点精灵。
// 四个诗境各自持有一份 uniforms，互不干扰；同一份天空 GLSL 也给水面用。
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- JS 侧随机与噪声 ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const perm = new Uint8Array(512);
{
  const r = rng(1123);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const G2 = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
export function simplex2(x, y) {
  const F = 0.3660254, Gk = 0.2113249;
  const s = (x + y) * F, i = Math.floor(x + s), j = Math.floor(y + s);
  const t = (i + j) * Gk, x0 = x - (i - t), y0 = y - (j - t);
  const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
  const x1 = x0 - i1 + Gk, y1 = y0 - j1 + Gk, x2 = x0 - 1 + 2 * Gk, y2 = y0 - 1 + 2 * Gk;
  const ii = i & 255, jj = j & 255;
  let n = 0;
  const c = (tx, ty, g) => { let q = 0.5 - tx * tx - ty * ty; if (q <= 0) return 0; q *= q; return q * q * (g[0] * tx + g[1] * ty); };
  n += c(x0, y0, G2[perm[ii + perm[jj]] & 7]);
  n += c(x1, y1, G2[perm[ii + i1 + perm[jj + j1]] & 7]);
  n += c(x2, y2, G2[perm[ii + 1 + perm[jj + 1]] & 7]);
  return 70 * n;
}
export function fbm(x, y, oct = 4) {
  let a = 1, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * simplex2(x * f, y * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
export function ridge(x, y, oct = 5) {
  let a = 0.5, f = 1, s = 0, prev = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(simplex2(x * f, y * f));
    n *= n; s += n * a * prev; prev = n; a *= 0.5; f *= 2.07;
  }
  return s;
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- GLSL ----------
export const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a*vnoise(p); p = p*2.03 + vec2(1.7,9.2); a *= 0.5; } return s; }
`;

// 通用天空：三段渐变 + 日/月轮（可做弦月）+ 光晕 + 星 + 云 + 地平线霭
export function skyUniforms(o = {}) {
  const v3 = (a) => new THREE.Vector3(...a).normalize();
  const c = (a) => new THREE.Color(...a);
  return {
    uDiskDir: { value: v3(o.diskDir || [0, 0.1, -1]) },
    uDiskCol: { value: c(o.diskCol || [1, 1, 1]) },
    uDiskBright: { value: o.diskBright ?? 1 },
    uDiskSize: { value: o.diskSize ?? 0.04 },
    uPhase: { value: o.phase ?? 0 },
    uMaria: { value: o.maria ?? 0 },
    uDiskShow: { value: o.diskShow ?? 1 },
    uGlowCol: { value: c(o.glowCol || o.diskCol || [1, 1, 1]) },
    uGlow: { value: o.glow ?? 1 },
    uGlowWide: { value: o.glowWide ?? 0.03 },
    uGlowHor: { value: o.glowHor ?? 0.04 },
    uZen: { value: c(o.zen || [0.01, 0.02, 0.05]) },
    uMid: { value: c(o.mid || [0.03, 0.05, 0.08]) },
    uHor: { value: c(o.hor || [0.05, 0.08, 0.11]) },
    uHazeCol: { value: c(o.hazeCol || o.hor || [0.05, 0.08, 0.11]) },
    uHaze: { value: o.haze ?? 0.06 },
    uStars: { value: o.stars ?? 0 },
    uCloud: { value: o.cloud ?? 0.2 },
    uCloudStretch: { value: o.cloudStretch ?? 1 },
    uCloudScale: { value: o.cloudScale ?? 0.55 },
    uCloudCol: { value: c(o.cloudCol || [0.06, 0.07, 0.09]) },
    uCloudLit: { value: c(o.cloudLit || [0.5, 0.5, 0.5]) },
    uCloudAlpha: { value: o.cloudAlpha ?? 0.9 },
    uTime: { value: 0 },
    uFogDensity: { value: o.fogDensity ?? 0.0004 },
  };
}

export const SKY = /* glsl */ `
uniform vec3 uDiskDir; uniform vec3 uDiskCol; uniform float uDiskBright; uniform float uDiskSize;
uniform float uPhase; uniform float uMaria; uniform float uDiskShow;
uniform vec3 uGlowCol; uniform float uGlow; uniform float uGlowWide; uniform float uGlowHor;
uniform vec3 uZen; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uHazeCol; uniform float uHaze;
uniform float uStars; uniform float uCloud; uniform float uCloudStretch; uniform float uCloudScale;
uniform vec3 uCloudCol; uniform vec3 uCloudLit; uniform float uCloudAlpha;
uniform float uTime; uniform float uFogDensity;
${NOISE}

vec4 disk(vec3 d){
  float R = uDiskSize;
  vec3 T = normalize(cross(uDiskDir, vec3(0.0,1.0,0.0)));
  vec3 B = cross(T, uDiskDir);
  vec2 uv = vec2(dot(d,T), dot(d,B)) / R;
  if (dot(d, uDiskDir) < 0.0) return vec4(0.0);
  float r = length(uv);
  if (r > 1.1) return vec4(0.0);
  float edge = smoothstep(1.0, 0.955, r);
  float limb = sqrt(max(0.0, 1.0 - r*r));
  float alb = 1.0;
  if (uMaria > 0.0){
    float maria = smoothstep(0.50, 0.70, fbm(uv*1.85 + vec2(2.4, 1.7)));
    alb = 1.0 - uMaria*(0.34*maria + 0.10*(fbm(uv*7.0 + 11.0) - 0.5));
  }
  float lit = 1.0;
  if (uPhase > 0.0){
    // 弦月：用一个错开的圆把月轮吃掉一块，边缘柔一点
    vec2 o = uv - vec2(uPhase*2.0, 0.25*uPhase);
    lit = smoothstep(0.96, 1.06, length(o));
  }
  vec3 c = uDiskCol * mix(1.0, 0.62 + 0.38*limb, uMaria) * alb;
  return vec4(c, edge * lit);
}

vec3 skyColor(vec3 d, float withDisk){
  float e = d.y;
  vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.16, e));
  col = mix(col, uZen, smoothstep(0.10, 0.80, e));
  float c = dot(d, uDiskDir);
  float cp = max(c, 0.0);
  col += uGlowCol * uGlow * (0.55*exp((c-1.0)*2600.0) + 0.12*exp((c-1.0)*240.0) + uGlowWide*exp((c-1.0)*14.0) + uGlowWide*0.3*cp*cp);
  vec3 hd = normalize(vec3(d.x, 0.0, d.z) + 1e-5);
  float az = max(dot(hd, normalize(vec3(uDiskDir.x, 0.0, uDiskDir.z) + 1e-5)), 0.0);
  col += uGlowCol * uGlow * uGlowHor * pow(az, 5.0) * exp(-max(e, 0.0)*9.0);

  if (uStars > 0.0 && e > 0.0){
    vec3 p = d*360.0; vec3 cell = floor(p); float h = h31(cell);
    if (h > 0.9935){
      vec3 sp = cell + vec3(h31(cell+7.1), h31(cell+3.3), h31(cell+5.9));
      float s = smoothstep(0.42, 0.0, length(p - sp)) * (h - 0.9935)/0.0065;
      float tw = 0.65 + 0.35*sin(uTime*(1.5 + h*9.0) + h*90.0);
      col += vec3(0.75,0.82,1.0) * s*s * tw * uStars * smoothstep(0.02, 0.22, e) * (1.0 - smoothstep(0.85, 0.99, cp)) * 1.6;
    }
  }

  float dA = 0.0; vec3 dC = vec3(0.0);
  if (withDisk > 0.5 && uDiskShow > 0.5){ vec4 k = disk(d); dC = k.rgb * uDiskBright; dA = k.a; }

  if (e > -0.01 && uCloud > 0.0){
    vec2 cp2 = d.xz / (max(e, 0.0) + 0.09);
    cp2.x /= uCloudStretch;
    float n = fbm(cp2*uCloudScale + vec2(uTime*0.006, uTime*0.002));
    float a = smoothstep(0.62 - uCloud*0.32, 0.95, n) * smoothstep(-0.01, 0.07, e) * uCloudAlpha;
    float fwd = 0.30*exp((c-1.0)*40.0) + 0.10*exp((c-1.0)*4.0);
    vec3 cc = mix(uCloudCol, uCloudLit, clamp(fwd*2.5 + 0.25*n, 0.0, 1.0));
    col = mix(col, cc, a);
    dA *= 1.0 - a*0.9;
  }
  col = mix(col, dC, dA);
  float haze = smoothstep(uHaze, -0.02, e);
  vec3 hz = uHazeCol + uGlowCol*uGlow*uGlowHor*0.6*pow(az, 4.0);
  col = mix(col, hz, haze);
  return col;
}
`;

export function makeSky(u) {
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying vec3 vW; ${SKY} void main(){ gl_FragColor = vec4(skyColor(normalize(vW - cameraPosition), 1.0), 1.0); }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(16000, 48, 24), mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  m.onBeforeRender = (r, s, cam) => { m.position.copy(cam.position); m.updateMatrixWorld(); };
  return m;
}

// ---------- 水 ----------
export function waterUniforms(o = {}) {
  return {
    uWave: { value: o.wave ?? 1 },
    uWaveLen: { value: o.waveLen ?? 26 },
    uChop: { value: o.chop ?? 0.1 },
    uBody: { value: new THREE.Color(...(o.body || [0.003, 0.009, 0.012])) },
    uShin: { value: o.shin ?? 4000 },
    uGlitter: { value: o.glitter ?? 1 },
    uSpecCol: { value: new THREE.Color(1, 1, 1) },
    uDistort: { value: o.distort ?? 0.045 },
    uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) },
    uLights: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -999, 0, 0)) },
    uLightCol: { value: Array.from({ length: 6 }, () => new THREE.Color(1, 0.6, 0.3)) },
  };
}

const WATER_VS = `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
void main(){ vUv = textureMatrix*vec4(position,1.0); vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`;

const WATER_FS = (mirror) => /* glsl */ `
${mirror ? '#define MIRROR' : ''}
uniform sampler2D tDiffuse; uniform vec3 color;
uniform float uWave; uniform float uWaveLen; uniform float uChop; uniform vec3 uBody; uniform float uShin;
uniform float uGlitter; uniform vec3 uSpecCol; uniform float uDistort;
uniform vec4 uRip[8]; uniform vec4 uLights[6]; uniform vec3 uLightCol[6];
varying vec4 vUv; varying vec3 vW;
${SKY}
vec2 waveGrad(vec2 p, float t, float foot){
  vec2 g = vec2(0.0); float amp = 0.30, lam = uWaveLen, ang = 0.35;
  for (int i = 0; i < 10; i++){
    ang += 2.39996;
    vec2 dir = normalize(mix(vec2(cos(ang), sin(ang)), vec2(-0.85, 0.52), 0.35));
    float k = 6.2831853/lam; float w = sqrt(9.8*k);
    float keep = smoothstep(foot*1.2, foot*3.5, lam);
    g += dir * (amp*k*cos(dot(dir,p)*k + t*w + float(i)*1.7)) * keep;
    amp *= 0.72; lam *= 0.70;
  }
  float n0 = vnoise(p*0.9 + vec2(t*0.35, t*0.21));
  float nx = vnoise(p*0.9 + vec2(0.07,0.0) + vec2(t*0.35, t*0.21));
  float nz = vnoise(p*0.9 + vec2(0.0,0.07) + vec2(t*0.35, t*0.21));
  g += vec2(nx-n0, nz-n0)/0.07 * uChop * smoothstep(foot, foot*4.0, 1.2);
  return g * uWave;
}
void main(){
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
  vec2 p = vW.xz; float t = uTime; float foot = dist*0.0016 + 0.02;
  vec2 g = waveGrad(p, t, foot);
  float splash = 0.0;
  for (int i = 0; i < 8; i++){
    vec4 R = uRip[i]; float age = t - R.z;
    if (age > 0.0 && age < 8.0){
      vec2 dv = p - R.xy; float r = length(dv) + 1e-4; float x = r - age*1.35;
      float env = exp(-x*x*1.1) * exp(-age*0.5) * smoothstep(0.0, 0.25, age) * R.w;
      g += (dv/r) * cos(x*7.5) * env * 1.1;
      splash += exp(-r*r*3.0) * exp(-age*6.0) * R.w;
    }
  }
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  float NdV = max(dot(N,V), 0.0);
  float F = 0.02 + 0.98*pow(1.0 - NdV, 5.0);
  vec3 Rv = reflect(-V, N); if (Rv.y < 0.0) Rv.y = -Rv.y*0.3;
  vec3 refl;
  #ifdef MIRROR
    vec4 uv = vUv; uv.xy += N.xz * uDistort * uv.w; refl = texture2DProj(tDiffuse, uv).rgb;
  #else
    refl = skyColor(normalize(Rv), 1.0);
  #endif
  vec3 col = mix(uBody, refl, F);
  float rm = max(dot(Rv, uDiskDir), 0.0);
  float shin = mix(uShin, uShin*0.18, clamp(dist/2600.0, 0.0, 1.0));
  vec2 cell = floor(p*1.6);
  float hs = h21(cell + floor(t*3.0 + h21(cell)*7.0));
  float spec = pow(rm, shin)*30.0 + pow(rm, shin*0.08)*0.25 + step(0.82, hs)*pow(rm, shin*0.22)*14.0*smoothstep(1400.0, 40.0, dist);
  col += uSpecCol * spec * uGlitter * (0.35 + 0.65*F*8.0) * uDiskShow;
  for (int i = 0; i < 6; i++){
    vec4 L = uLights[i];
    if (L.w > 0.0){
      vec3 Ld = L.xyz - vW; float ld = length(Ld);
      float s = max(dot(Rv, Ld/ld), 0.0);
      float reach = smoothstep(1100.0, 300.0, length(L.xz - cameraPosition.xz));
      col += uLightCol[i] * L.w * (pow(s, 1400.0)*5.0/(1.0+ld*ld/22000.0) + pow(s, 240.0)*0.2/(1.0+ld*ld/4000.0)) * (0.4 + F*5.0) * reach;
      col += uLightCol[i] * L.w * 0.08 * exp(-ld*0.08);
    }
  }
  col += uSpecCol * splash * 0.5;
  float fogF = 1.0 - exp(-uFogDensity*uFogDensity*dist*dist);
  col = mix(col, uHazeCol, fogF);
  gl_FragColor = vec4(col, 1.0);
}`;

export function makeWater(sky, wu, { mirror = true, width = 1024, height = 576, size = 40000 } = {}) {
  const geo = new THREE.PlaneGeometry(size, size);
  let mesh;
  if (mirror) {
    mesh = new Reflector(geo, {
      textureWidth: Math.round(width), textureHeight: Math.round(height), clipBias: 0.002, multisample: 0,
      shader: { name: 'Water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }, vertexShader: WATER_VS, fragmentShader: WATER_FS(true) },
    });
    Object.assign(mesh.material.uniforms, wu, sky);
  } else {
    mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color() }, tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() }, ...wu, ...sky },
      vertexShader: WATER_VS, fragmentShader: WATER_FS(false),
    }));
  }
  mesh.rotation.x = -Math.PI / 2;
  mesh.name = 'water';
  let k = 0;
  mesh.userData.ripple = (x, z, s, t) => { wu.uRip.value[k].set(x, z, t, s); k = (k + 1) % 8; };
  return mesh;
}

// ---------- 地形 ----------
export function makeHeightfield({ W, D, cx = 0, cz = 0, nx = 300, nz, h, color, rough = 0.95 }) {
  nz = nz || Math.round(nx * D / W);
  const g = new THREE.PlaneGeometry(W, D, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate(cx, 0, cz);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, h(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    color(c, pos.getX(i), pos.getY(i), pos.getZ(i), nrm.getY(i));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 }));
  m.name = 'terrain';
  return m;
}

// ---------- 树 ----------
const ni = (g) => (g.index ? g.toNonIndexed() : g);
function paint(g, fn) {
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(c, p.getX(i), p.getY(i), p.getZ(i)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function blob(r, detail, rnd, squash) {
  let g = new THREE.IcosahedronGeometry(r, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position, o = rnd() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.34 * fbm(x * 0.9 + o, z * 0.9 + y * 0.7, 2);
    p.setXYZ(i, x * n, y * n * squash, z * n);
  }
  g.computeVertexNormals();
  return g;
}
function limb(r0, r1, len, from, dir) {
  const g = new THREE.CylinderGeometry(r1, r0, len, 6, 1, true);
  g.deleteAttribute('uv');
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
  g.translate(from.x, from.y, from.z);
  return g;
}

/** 一棵树：trunk 树干、crown 树冠颜色（两色）、topTint 树冠顶上的颜色（雪） */
export function treeGeometry({ seed = 1, H = 4, CR = 3.4, blobs = 12, br = [1.2, 2.2], squash = 0.85, c1 = '#141f1b', c2 = '#2a3a2e', top = null, topAmt = 0, bark = '#2a2420', detail = 0, branches = 4, crownScale = 1 }) {
  const rnd = rng(seed);
  const parts = [];
  const bend = new THREE.Vector3((rnd() - 0.5) * 0.6, 1, (rnd() - 0.5) * 0.6).normalize();
  let p = new THREE.Vector3(0, -0.5, 0), r = 0.3 + 0.1 * rnd();
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Vector3(bend.x * (i + 1) * 0.35, 1, bend.z * (i + 1) * 0.35).normalize();
    const len = (H + 0.5) / 3;
    parts.push(limb(r, r * 0.78, len, p, d));
    p = p.clone().add(d.multiplyScalar(len));
    r *= 0.78;
  }
  const tip = p.clone();
  for (let i = 0; i < branches; i++) {
    const a = (i / branches) * Math.PI * 2 + rnd();
    const d = new THREE.Vector3(Math.cos(a), 0.55 + rnd() * 0.6, Math.sin(a));
    parts.push(limb(0.14, 0.04, CR * (0.7 + rnd() * 0.4), new THREE.Vector3().lerpVectors(new THREE.Vector3(0, H * 0.45, 0), tip, rnd()), d));
  }
  const barkC = new THREE.Color(bark);
  parts.forEach((g) => paint(g, (c) => c.copy(barkC)));
  const info = [];
  const crown = [];
  for (let i = 0; i < blobs; i++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * CR * 0.8;
    const y = tip.y + (rnd() - 0.45) * CR * 1.1 * squash - rr * 0.25;
    const rad = br[0] + rnd() * (br[1] - br[0]);
    const g = blob(rad * crownScale, detail, rnd, squash);
    g.translate(Math.cos(a) * rr, y, Math.sin(a) * rr);
    info.push([Math.cos(a) * rr, y, Math.sin(a) * rr, rad]);
    crown.push(g);
  }
  let geo;
  if (crown.length) {
    const cg = mergeGeometries(crown.map(ni));
    const A = new THREE.Color(c1), B = new THREE.Color(c2), T = top ? new THREE.Color(top) : null;
    const o = rnd() * 50;
    const yMin = tip.y - CR, yMax = tip.y + CR * squash;
    paint(cg, (c, x, y, z) => {
      const t = clamp((y - yMin) / (yMax - yMin), 0, 1);
      const n = fbm(x * 0.7 + o, z * 0.7 + y * 0.5, 2);
      c.copy(A).lerp(B, clamp(t * 0.8 + n * 0.6, 0, 1));
      if (T) c.lerp(T, clamp((t - 0.45) * 2.2 + n * 0.8, 0, 1) * topAmt);
    });
    geo = mergeGeometries([...parts.map(ni), cg]);
  } else geo = mergeGeometries(parts.map(ni));
  geo.userData = { info, tip, CR, squash, H };
  return geo;
}

// 树会被风吹：给标准材质加一点顶点摆动
export function swayMaterial(timeU, swayU, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, ...extra });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeU; sh.uniforms.uSway = swayU;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float hgt = max(position.y, 0.0); float ph = uTime*1.1 + ip.x*0.045 + ip.z*0.031;
          float s = uSway * hgt*hgt*0.0045 * (sin(ph) + 0.45*sin(ph*2.3 + 1.7));
          transformed.x += s; transformed.z += s*0.55; }`);
  };
  return m;
}

export function instanceTrees(geo, mat, items) {
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  items.forEach(([x, y, z, sc, ry = 0, tilt = 0], i) => {
    e.set(tilt, ry, tilt * 0.5); q.setFromEuler(e);
    m4.compose(v.set(x, y, z), q, s.setScalar(sc));
    im.setMatrixAt(i, m4);
  });
  im.instanceMatrix.needsUpdate = true;
  im.computeBoundingSphere();
  if (im.boundingSphere) im.boundingSphere.radius += 10;
  return im;
}

// ---------- 光晕精灵 ----------
let _glow;
export function glowTexture() {
  if (_glow) return _glow;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,255,255,0.65)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  _glow = new THREE.CanvasTexture(c);
  return _glow;
}
export function glowSprite(color, size, k = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  s.userData.base = m.color.clone();
  return s;
}

// ---------- 屋檐（攒尖、腰檐通用） ----------
export function ringRoof({ iw, id, ow, od, yTop, yBot, lift = 1.2, flare = 0.07, perSide = 16, segS = 10, power = 1.8 }) {
  const pos = [], uv = [], idx = [];
  const sides = [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]];
  const ring = [];
  for (let s = 0; s < 4; s++) for (let i = 0; i < perSide; i++) ring.push([s, i / perSide]);
  ring.push([0, 0]);
  for (let c = 0; c < ring.length; c++) {
    const [s, f] = ring[c], [a, b] = sides[s];
    const ux = a[0] + (b[0] - a[0]) * f, uz = a[1] + (b[1] - a[1]) * f;
    const corner = Math.pow(1 - Math.min(f, 1 - f) * 2, 5);
    for (let r = 0; r <= segS; r++) {
      const t = r / segS, w = iw + (ow - iw) * t, d = id + (od - id) * t, fl = 1 + flare * corner * t * t;
      pos.push(ux * w * 0.5 * fl, yBot + (yTop - yBot) * Math.pow(1 - t, power) + lift * corner * t * t * t, uz * d * 0.5 * fl);
      uv.push((c / perSide) * 6, t);
    }
  }
  for (let c = 0; c < ring.length - 1; c++) for (let r = 0; r < segS; r++) {
    const a = c * (segS + 1) + r, b = (c + 1) * (segS + 1) + r;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- 小船 ----------
export function hullGeometry(L = 6.5, W = 1.5, D = 0.7) {
  const st = 22, rs = 9, pos = [], idx = [];
  for (let i = 0; i <= st; i++) {
    const u = i / st, x = (u - 0.5) * L, s = Math.sin(Math.PI * u);
    const w = W * 0.5 * Math.pow(s, 0.55);
    const sheer = 0.5 + 0.85 * Math.pow(Math.abs(2 * u - 1), 3.2);
    const keel = -D * Math.pow(s, 0.4) + 0.35 * Math.pow(Math.abs(2 * u - 1), 4);
    for (let j = 0; j <= rs; j++) {
      const a = (j / rs) * Math.PI;
      pos.push(x, sheer + (keel - sheer) * Math.sin(a), -Math.cos(a) * w * (0.75 + 0.25 * Math.sin(a)));
    }
  }
  for (let i = 0; i < st; i++) for (let j = 0; j < rs; j++) {
    const a = i * (rs + 1) + j, b = (i + 1) * (rs + 1) + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- 点精灵的通用属性 ----------
export function pointsGeometry(positions, seed = 1) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const n = positions.length / 3, r = rng(seed), a = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) a[i] = r();
  g.setAttribute('aRand', new THREE.BufferAttribute(a, 4));
  return g;
}

// 雪、霜、沙之类绕着镜头循环的粒子：box 为循环体积
export function makeWeather({ count, box = [160, 90, 160], size = 0.12, color = [1, 1, 1], fall = 1.2, drift = 0.6, uniforms, additive = false, twinkle = 0, opacity = 1 }) {
  const r = rng(count + 7);
  const pos = [];
  for (let i = 0; i < count; i++) pos.push((r() - 0.5) * box[0], r() * box[1], (r() - 0.5) * box[2]);
  const u = {
    uTime: uniforms.uTime, uAmt: { value: opacity }, uProj: { value: 600 },
    uBox: { value: new THREE.Vector3(...box) }, uCol: { value: new THREE.Color(...color) },
    uSize: { value: size }, uFall: { value: fall }, uDrift: { value: drift }, uTw: { value: twinkle },
    uWind: { value: new THREE.Vector2(0.6, 0.2) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uProj; uniform vec3 uBox; uniform float uSize; uniform float uFall; uniform float uDrift; uniform vec2 uWind; uniform float uTw;
      attribute vec4 aRand; varying float vA;
      void main(){
        vec3 p = position;
        float sp = uFall*(0.6 + 0.8*aRand.x);
        p.y -= uTime*sp;
        p.x += uTime*uWind.x*(0.5+aRand.y) + sin(uTime*(0.4+aRand.z) + aRand.w*30.0)*uDrift;
        p.z += uTime*uWind.y*(0.5+aRand.w) + cos(uTime*(0.3+aRand.y) + aRand.x*20.0)*uDrift;
        // 绕镜头循环
        vec3 c = cameraPosition - vec3(uBox.x*0.5, 0.0, uBox.z*0.5);
        p.x = c.x + mod(p.x - c.x, uBox.x);
        p.z = c.z + mod(p.z - c.z, uBox.z);
        p.y = max(cameraPosition.y - uBox.y*0.35, 0.0) + mod(p.y, uBox.y);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vA = smoothstep(0.5, 4.0, d) * smoothstep(uBox.x*0.55, uBox.x*0.25, d);
        vA *= mix(1.0, 0.4 + 0.6*pow(0.5+0.5*sin(uTime*(1.0+aRand.x*3.0) + aRand.w*60.0), 3.0), uTw);
        gl_PointSize = clamp(uSize*(0.6 + 0.8*aRand.z) * uProj / d, 0.0, 26.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol; uniform float uAmt; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.15, d); if (a*vA*uAmt < 0.003) discard; gl_FragColor = vec4(uCol, a*vA*uAmt); }`,
  });
  const p = new THREE.Points(pointsGeometry(pos, count), mat);
  p.frustumCulled = false;
  p.userData.u = u;
  return p;
}

// 贴着地面/水面的雾带（始终转向镜头）
export function makeMistBand(sky, { x, y, z, w, h, seed = 1, color = null, amt = 0.6 }) {
  const u = { ...sky, uSeed: { value: seed }, uAmt: { value: amt }, uTint: { value: new THREE.Color(...(color || [1, 1, 1])) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHazeCol; uniform vec3 uGlowCol; uniform float uGlow; uniform vec3 uDiskDir; uniform float uTime; uniform float uSeed; uniform float uAmt; uniform vec3 uTint;
      varying vec2 vUv; varying vec3 vW;
      ${NOISE}
      void main(){
        vec2 p = vUv*vec2(5.0, 1.2) + vec2(uTime*0.012 + uSeed, uSeed*0.3);
        float n = fbm(p + vec2(fbm(p*1.7 + uTime*0.01), 0.0)*0.6);
        float a = smoothstep(0.30, 0.78, n) * smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.0, 0.18, vUv.y) * pow(smoothstep(1.0, 0.25, vUv.y), 1.4);
        vec3 V = normalize(vW - cameraPosition);
        a *= uAmt * smoothstep(15.0, 120.0, length(vW - cameraPosition));
        float fwd = pow(max(dot(V, uDiskDir), 0.0), 6.0);
        vec3 c = uHazeCol*uTint + uGlowCol*uGlow*(0.04 + 0.4*fwd);
        gl_FragColor = vec4(c, a*0.85);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y + h * 0.42, z);
  m.renderOrder = 2;
  m.userData.u = u;
  m.onBeforeRender = (r, s, cam) => { m.lookAt(cam.position.x, m.position.y, cam.position.z); m.updateMatrixWorld(); };
  return m;
}

// 天色 + 方向光同步：给场景加月光/日光与天光
export function addLights(scene, { color = 0xffffff, intensity = 1.5, hemiSky = 0x2a3a5a, hemiGround = 0x05080a, hemi = 0.6 }) {
  const dl = new THREE.DirectionalLight(color, intensity);
  scene.add(dl, dl.target);
  const hl = new THREE.HemisphereLight(hemiSky, hemiGround, hemi);
  scene.add(hl);
  return { dl, hl };
}

export function dirFrom(elDeg, azDeg) {
  const el = THREE.MathUtils.degToRad(elDeg), az = THREE.MathUtils.degToRad(azDeg);
  return new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
}
