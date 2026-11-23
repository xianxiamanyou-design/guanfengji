// 花林（月照花林皆似霰）、青枫、满江树、空里流霜、闲潭落花、芳甸野花。
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry, fbm2, smoothstep } from './noise.js';
import { heightAt, landDist, LM } from './terrain.js';

export const floraUniforms = {
  uTime: { value: 0 },
  uSway: { value: 1 },
  uProj: { value: 600 },        // 视口高度 / (2 tan(fov/2))，用于点精灵按距离缩放
  uFrost: { value: 0 },         // 空里流霜
  uSpark: { value: 0.4 },       // 花上的“霰”光
  uPetal: { value: 0 },         // 落花
  uMoonLight: { value: new THREE.Color(1, 1, 1) },
};

function paint(geo, colorFn) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    colorFn(c, pos.getX(i), pos.getY(i), pos.getZ(i));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

const ni = (g) => (g.index ? g.toNonIndexed() : g);

function blob(r, detail, rnd, squash = 1) {
  let g = new THREE.IcosahedronGeometry(r, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const o = rnd() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.34 * fbm2(x * 0.9 + o, z * 0.9 + y * 0.7, 2);
    p.setXYZ(i, x * n, y * n * squash, z * n);
  }
  g.computeVertexNormals();
  return g;
}

function limb(r0, r1, len, from, dir) {
  const g = new THREE.CylinderGeometry(r1, r0, len, 6, 1, true);
  g.deleteAttribute('uv');
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  g.applyQuaternion(q);
  g.translate(from.x, from.y, from.z);
  return g;
}

const BARK = new THREE.Color('#2a2420');

function makeTree(kind, seed) {
  const rnd = mulberry(seed);
  const parts = [];
  const crown = [];
  let H, CR, blobs, br, squash, tint;
  if (kind === 'blossom') { H = 3.0 + rnd(); CR = 3.8; blobs = 16; br = [1.0, 1.9]; squash = 0.72; }
  else if (kind === 'maple') { H = 4.2 + rnd() * 1.5; CR = 3.4; blobs = 10; br = [1.4, 2.4]; squash = 0.9; }
  else if (kind === 'tall') { H = 7 + rnd() * 3; CR = 2.0; blobs = 11; br = [1.0, 1.7]; squash = 1.35; }
  else { H = 3.6 + rnd() * 2; CR = 3.6; blobs = 14; br = [1.3, 2.4]; squash = 0.85; }

  // 树干微弯：三段
  const bend = new THREE.Vector3((rnd() - 0.5) * 0.6, 1, (rnd() - 0.5) * 0.6).normalize();
  const seg = 3;
  let p = new THREE.Vector3(0, -0.5, 0);
  let r = 0.28 + (kind === 'tall' ? 0.05 : 0.08) * rnd() + 0.1;
  for (let i = 0; i < seg; i++) {
    const d = new THREE.Vector3(bend.x * (i + 1) * 0.35, 1, bend.z * (i + 1) * 0.35).normalize();
    const len = (H + 0.5) / seg;
    parts.push(limb(r, r * 0.78, len, p, d));
    p = p.clone().add(d.multiplyScalar(len));
    r *= 0.78;
  }
  const top = p.clone();
  // 枝
  const nb = kind === 'tall' ? 2 : 4;
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + rnd();
    const d = new THREE.Vector3(Math.cos(a), 0.7 + rnd() * 0.5, Math.sin(a));
    const from = new THREE.Vector3().lerpVectors(new THREE.Vector3(0, H * 0.45, 0), top, rnd());
    parts.push(limb(0.14, 0.05, CR * 0.85, from, d));
  }
  parts.forEach((g) => paint(g, (c) => c.copy(BARK)));

  // 树冠（花树的树冠只做一个暗的内核，花用点云另画）
  const blobInfo = [];
  for (let i = 0; i < blobs; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * CR * 0.8;
    const y = top.y + (rnd() - 0.45) * CR * 1.1 * squash - rr * 0.25;
    const rad = br[0] + rnd() * (br[1] - br[0]);
    const core = kind === 'blossom' ? 0.5 : 1;
    const g = blob(rad * core, kind === 'maple' || kind === 'hero' ? 1 : 0, rnd, squash);
    g.translate(Math.cos(a) * rr, y, Math.sin(a) * rr);
    blobInfo.push([Math.cos(a) * rr, y, Math.sin(a) * rr, rad]);
    crown.push(g);
  }
  const cg = mergeGeometries(crown.map(ni));
  const c1 = new THREE.Color(), c2 = new THREE.Color();
  if (kind === 'blossom') { c1.set('#2b2729'); c2.set('#5a5355'); }
  else if (kind === 'maple') { c1.set('#16261f'); c2.set('#2f4634'); }
  else if (kind === 'tall') { c1.set('#121c19'); c2.set('#26352b'); }
  else { c1.set('#141f1b'); c2.set('#2a3a2e'); }
  const o = rnd() * 50;
  paint(cg, (c, x, y, z) => {
    const t = THREE.MathUtils.clamp((y - top.y + CR) / (CR * 2), 0, 1);
    const n = fbm2(x * 0.7 + o, z * 0.7 + y * 0.5, 2);
    c.copy(c1).lerp(c2, THREE.MathUtils.clamp(t * 0.8 + n * 0.6, 0, 1));
    if (kind === 'blossom' && n > 0.35) c.lerp(new THREE.Color('#d9b3bc'), 0.25); // 几处偏粉
  });
  const all = mergeGeometries([...parts.map(ni), cg]);
  all.userData = { H, CR, top, blobInfo, squash };
  return all;
}

function swayMaterial(extra = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, ...extra });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = floraUniforms.uTime;
    sh.uniforms.uSway = floraUniforms.uSway;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uSway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float hgt = max(position.y, 0.0);
          float ph = uTime*1.1 + ip.x*0.045 + ip.z*0.031;
          float s = uSway * hgt * hgt * 0.0045 * (sin(ph) + 0.45*sin(ph*2.3 + 1.7));
          transformed.x += s;
          transformed.z += s*0.55;
          transformed += normal * 0.06 * uSway * sin(uTime*3.1 + position.y*2.0 + ip.x) * step(1.5, hgt);
        }`);
  };
  return m;
}

// 采样一块区域里的落点
function scatter(rnd, n, accept, tries = 40) {
  const out = [];
  let guard = 0;
  while (out.length < n && guard < n * tries) {
    guard++;
    const p = accept();
    if (p) out.push(p);
  }
  return out;
}

export function makeFlora(quality) {
  const group = new THREE.Group();
  group.name = 'flora';
  const rnd = mulberry(77);
  const k = quality === 'low' ? 0.5 : quality === 'high' ? 1.15 : 0.85;
  const sparkPts = [];

  const placements = { blossom: [], maple: [], round: [], tall: [] };
  const nearTower = (x, z) => Math.hypot(x - LM.tower.x, z - LM.tower.z) < 48;
  const nearPool = (x, z) => Math.hypot(x - LM.pool.x, (z - LM.pool.z) * 1.25) < 58;

  // 花林：北岸一大片
  placements.blossom = scatter(rnd, Math.round(460 * k), () => {
    const x = -520 + rnd() * 680, z = -520 + rnd() * 320;
    const d = landDist(x, z), y = heightAt(x, z);
    if (d < 36 || d > 260 || y > 18 || y < 0.8) return null;
    const dens = smoothstep(260, 60, d) * (0.6 + 0.4 * fbm2(x * 0.01, z * 0.01, 2));
    if (rnd() > dens + 0.15) return null;
    return [x, y, z, 0.85 + rnd() * 0.5];
  });
  // 闲潭边的花树
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 62 + rnd() * 50;
    const x = LM.pool.x + Math.cos(a) * r, z = LM.pool.z + Math.sin(a) * r * 0.8;
    const y = heightAt(x, z);
    if (y > 0.6) placements.blossom.push([x, y, z, 0.9 + rnd() * 0.5]);
  }
  // 青枫浦
  placements.maple = scatter(rnd, Math.round(300 * k), () => {
    const x = -1420 + rnd() * 640, z = -560 + rnd() * 360;
    const d = landDist(x, z), y = heightAt(x, z);
    if (d < 30 || d > 280 || y < 0.8 || nearPool(x, z)) return null;
    if (rnd() > smoothstep(300, 60, d) + 0.1) return null;
    return [x, y, z, 0.9 + rnd() * 0.6];
  });
  // 满江树：两岸
  placements.round = scatter(rnd, Math.round(1300 * k), () => {
    const x = -2300 + rnd() * 2900;
    const north = rnd() < 0.55;
    const z = north ? -260 - rnd() * 700 : 260 + rnd() * 900;
    const d = landDist(x, z), y = heightAt(x, z);
    if (d < 34 || d > 600 || y < 0.8 || y > 90 || nearTower(x, z) || nearPool(x, z)) return null;
    const inForest = x > -520 && x < 160 && z < -200 && z > -520;
    if (inForest && rnd() < 0.85) return null;
    if (rnd() > smoothstep(600, 40, d) * (0.5 + 0.5 * fbm2(x * 0.006, z * 0.006, 2)) + 0.05) return null;
    return [x, y, z, 0.8 + rnd() * 0.9];
  });
  placements.tall = scatter(rnd, Math.round(380 * k), () => {
    const x = -2300 + rnd() * 2900;
    const z = rnd() < 0.5 ? -270 - rnd() * 500 : 270 + rnd() * 600;
    const d = landDist(x, z), y = heightAt(x, z);
    if (d < 40 || d > 500 || y < 0.8 || y > 80 || nearTower(x, z) || nearPool(x, z)) return null;
    return [x, y, z, 0.8 + rnd() * 0.6];
  });

  const variants = { blossom: 3, maple: 3, round: 3, tall: 2 };
  const perTree = quality === 'low' ? 140 : 320;
  const bloom = { pos: [], nrm: [], base: [] };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  const e = new THREE.Euler();
  for (const kind of Object.keys(placements)) {
    const list = placements[kind];
    const nv = variants[kind];
    for (let vi = 0; vi < nv; vi++) {
      const geo = makeTree(kind, 1000 + vi * 17 + kind.length * 101);
      const mat = swayMaterial(kind === 'blossom' ? { emissive: new THREE.Color('#2a2628'), emissiveIntensity: 0.12 } : {});
      // 按 x 分成几块，各自做视锥剔除
      const chunks = new Map();
      list.forEach((it, i) => {
        if (i % nv !== vi) return;
        const key = Math.floor((it[0] + 2600) / 520) * 10 + (it[2] > 0 ? 1 : 0);
        if (!chunks.has(key)) chunks.set(key, []);
        chunks.get(key).push(it);
      });
      for (const items of chunks.values()) {
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      items.forEach(([x, y, z, sc], i) => {
        e.set((rnd() - 0.5) * 0.08, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.08);
        q.setFromEuler(e);
        s.setScalar(sc);
        v.set(x, y - 0.2, z);
        m4.compose(v, q, s);
        im.setMatrixAt(i, m4);
        if (kind === 'blossom') addBlossomPoints(geo, m4, q, v, rnd, perTree, bloom, sparkPts);
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.boundingSphere.radius += 12; // 风吹树摇的余量
      im.frustumCulled = true;
      im.name = 'trees-' + kind;
      group.add(im);
      }
    }
  }

  // 闲潭的主角：一株斜伸向水面的大花树
  {
    const geo = makeTree('blossom', 4242);
    const im = new THREE.InstancedMesh(geo, swayMaterial({ emissive: new THREE.Color('#2a2628'), emissiveIntensity: 0.15 }), 2);
    const spots = [
      [LM.pool.x - 8, LM.pool.z - 40, 1.85, -0.3, 0.22],
      [LM.pool.x - 44, LM.pool.z + 30, 1.5, 0.22, -0.2],
    ];
    spots.forEach(([x, z, sc, rx, rz], i) => {
      const y = heightAt(x, z);
      e.set(rx, 1.3 + i, rz);
      q.setFromEuler(e);
      v.set(x, Math.max(y, 0.6) - 0.3, z);
      m4.compose(v, q, s.setScalar(sc));
      im.setMatrixAt(i, m4);
      addBlossomPoints(geo, m4, q, v, rnd, perTree * 10, bloom, sparkPts);
    });
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    group.add(im);
  }

  group.add(makeBlossomCloud(bloom));
  group.add(makeSparks(sparkPts));
  group.add(makeFrost(quality));
  group.add(makePetals(quality));
  group.add(makeMeadowFlowers(quality));
  return group;
}

// 花：沿着每团树冠的外壳撒点，点的“法线”朝外，用来算月光的明暗
const _lp = new THREE.Vector3(), _ln = new THREE.Vector3();
function addBlossomPoints(geo, m4, q, base, rnd, n, out, sparks) {
  const info = geo.userData.blobInfo, sq = geo.userData.squash;
  for (let j = 0; j < n; j++) {
    const b = info[Math.floor(rnd() * info.length)];
    // 球面均匀方向，半径偏向外壳
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, sr = Math.sqrt(1 - u * u);
    _ln.set(sr * Math.cos(th), u * sq, sr * Math.sin(th)).normalize();
    const rr = b[3] * (0.75 + 0.45 * Math.pow(rnd(), 0.5));
    _lp.set(b[0] + _ln.x * rr, b[1] + _ln.y * rr, b[2] + _ln.z * rr);
    if (_lp.y < b[1] - b[3] * 0.7 && rnd() < 0.6) continue; // 树冠底下稀一点
    _lp.applyMatrix4(m4);
    _ln.applyQuaternion(q);
    out.pos.push(_lp.x, _lp.y, _lp.z);
    out.nrm.push(_ln.x, _ln.y, _ln.z);
    out.base.push(base.x, base.y, base.z);
    if (rnd() < 0.05) sparks.push(_lp.x, _lp.y, _lp.z);
  }
}

function makeBlossomCloud(b) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('aN', new THREE.Float32BufferAttribute(b.nrm, 3));
  g.setAttribute('aBase', new THREE.Float32BufferAttribute(b.base, 3));
  const n = b.pos.length / 3;
  const r = new Float32Array(n * 4);
  const rr = mulberry(8);
  for (let i = 0; i < n * 4; i++) r[i] = rr();
  g.setAttribute('aRand', new THREE.BufferAttribute(r, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...floraUniforms, ...skyUniformsRef(), fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
    fog: true,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uSway; uniform float uProj; uniform vec3 uMoonDir;
      attribute vec4 aRand; attribute vec3 aN; attribute vec3 aBase;
      varying float vL; varying float vT; varying float vFogDepth;
      void main(){
        vec3 p = position;
        float hgt = max(p.y - aBase.y, 0.0);
        float ph = uTime*1.1 + aBase.x*0.045 + aBase.z*0.031;
        float s = uSway * hgt * hgt * 0.0045 * (sin(ph) + 0.45*sin(ph*2.3 + 1.7));
        p.x += s; p.z += s*0.55;
        p += aN * 0.05 * sin(uTime*2.0 + aRand.x*30.0) * uSway;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float lam = max(dot(aN, uMoonDir), 0.0);
        float wrap = (dot(aN, uMoonDir) + 0.35) / 1.35;
        vL = 0.30 + 0.70 * max(wrap, 0.0) * (0.85 + 0.15*aRand.y);
        vT = aRand.z;
        vFogDepth = -mv.z;
        gl_PointSize = clamp((0.34 + 0.22*aRand.w) * uProj / -mv.z, 1.7, 8.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoonLight; uniform vec3 fogColor; uniform float fogDensity;
      varying float vL; varying float vT; varying float vFogDepth;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        if (dot(c,c) > 0.25) discard;
        vec3 petal = mix(vec3(0.96, 0.93, 0.94), vec3(0.98, 0.84, 0.88), step(0.72, vT));
        float fade = smoothstep(700.0, 120.0, vFogDepth);
        vec3 col = petal * uMoonLight * vL * mix(0.38, 0.6, fade) + vec3(0.010, 0.012, 0.018);
        float f = 1.0 - exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
        gl_FragColor = vec4(mix(col, fogColor, f), 1.0);
      }`,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  p.name = 'blossom-cloud';
  return p;
}

let _skyRef = null;
export function setSkyRef(u) { _skyRef = u; }
function skyUniformsRef() { return _skyRef ? { uMoonDir: _skyRef.uMoonDir } : { uMoonDir: { value: new THREE.Vector3(0, 1, 0) } }; }

// ---------- 点精灵 ----------
const POINT_VS = /* glsl */ `
  uniform float uTime;
  uniform float uProj;
  attribute vec4 aRand;
  varying float vA;
  varying vec4 vR;
`;

function sparkMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: floraUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: POINT_VS + /* glsl */ `
      uniform float uSpark;
      void main(){
        vR = aRand;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float tw = pow(0.5 + 0.5*sin(uTime*(0.8 + aRand.x*2.5) + aRand.y*40.0), 6.0);
        vA = tw * uSpark;
        gl_PointSize = clamp(0.22 * uProj / -mv.z, 0.0, 6.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoonLight;
      varying float vA;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        float a = smoothstep(0.5, 0.0, d);
        a = a*a;
        gl_FragColor = vec4(uMoonLight * vec3(1.0, 0.97, 0.98) * a * vA * 2.2, 1.0);
      }`,
  });
}

function withRand(positions, rnd) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const n = positions.length / 3;
  const r = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) r[i] = rnd();
  g.setAttribute('aRand', new THREE.BufferAttribute(r, 4));
  return g;
}

function makeSparks(pts) {
  const pp = new THREE.Points(withRand(pts, mulberry(5)), sparkMaterial());
  pp.frustumCulled = false;
  pp.name = 'blossom-sparks';
  return pp;
}

// 空里流霜：一层几乎看不见、慢慢飘的光尘
function makeFrost(quality) {
  const rnd = mulberry(9);
  const n = quality === 'low' ? 1600 : 4200;
  const pts = [];
  for (let i = 0; i < n; i++) {
    pts.push(-520 + rnd() * 820, 1 + Math.pow(rnd(), 1.6) * 70, -420 + rnd() * 420);
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: floraUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: POINT_VS + /* glsl */ `
      uniform float uFrost;
      void main(){
        vR = aRand;
        vec3 p = position;
        float t = uTime*(0.25 + aRand.z*0.4);
        p.x += sin(t + aRand.x*30.0)*3.0 + uTime*0.6;
        p.y += sin(t*0.7 + aRand.y*20.0)*1.5 - mod(uTime*0.15*aRand.w, 6.0);
        p.z += cos(t*0.8 + aRand.w*25.0)*3.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float tw = 0.4 + 0.6*pow(0.5 + 0.5*sin(uTime*(1.0 + aRand.x*3.0) + aRand.w*60.0), 3.0);
        vA = tw * uFrost * smoothstep(380.0, 30.0, -mv.z);
        gl_PointSize = clamp(0.16 * uProj / -mv.z, 0.6, 4.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoonLight;
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(uMoonLight * vec3(0.85, 0.92, 1.0) * a * vA * 0.9, 1.0);
      }`,
  });
  const p = new THREE.Points(withRand(pts, rnd), mat);
  p.frustumCulled = false;
  p.name = 'frost';
  return p;
}

// 落花：从潭边那株花树上落下，落到水面就漂着
function makePetals(quality) {
  const rnd = mulberry(13);
  const n = quality === 'low' ? 700 : 1600;
  const pts = [];
  const cx = LM.pool.x + 10, cz = LM.pool.z - 10;
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 60;
    pts.push(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r * 0.8);
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: floraUniforms,
    transparent: true, depthWrite: false,
    vertexShader: POINT_VS + /* glsl */ `
      uniform float uPetal;
      varying float vRot;
      varying float vFloat;
      void main(){
        vR = aRand;
        vec3 p = position;
        float life = 14.0 + aRand.x*10.0;
        float ph = mod(uTime/life + aRand.y, 1.0);
        float top = 9.0 + aRand.z*7.0;
        float fallT = 0.55;                 // 前 55% 在空中，后面浮在水上
        float f = clamp(ph/fallT, 0.0, 1.0);
        p.y = mix(top, 0.06, f);
        p.x += sin(ph*12.0 + aRand.w*20.0)*1.6 + ph*7.0;
        p.z += cos(ph*9.0 + aRand.x*20.0)*1.2 + ph*2.0;
        vFloat = step(fallT, ph);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vRot = uTime*(1.0 + aRand.w*2.0)*(1.0 - vFloat) + aRand.z*6.28;
        vA = uPetal * smoothstep(0.0, 0.05, ph) * smoothstep(1.0, 0.85, ph);
        gl_PointSize = clamp(0.16 * uProj / -mv.z, 0.0, 12.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoonLight;
      varying float vA;
      varying float vRot;
      varying float vFloat;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        float cs = cos(vRot), sn = sin(vRot);
        c = mat2(cs, -sn, sn, cs) * c;
        c.y *= mix(1.9, 2.4, vFloat);
        float d = length(c);
        float a = smoothstep(0.42, 0.30, d);
        if (a < 0.01) discard;
        vec3 col = mix(vec3(0.95, 0.84, 0.87), vec3(1.0, 0.95, 0.96), 0.5 + c.x);
        gl_FragColor = vec4(col * uMoonLight * 0.55, a * vA);
      }`,
  });
  const p = new THREE.Points(withRand(pts, rnd), mat);
  p.frustumCulled = false;
  p.name = 'petals';
  return p;
}

// 芳甸：草甸上细碎的小白花
function makeMeadowFlowers(quality) {
  const rnd = mulberry(21);
  const n = quality === 'low' ? 2500 : 7000;
  const pts = [];
  let guard = 0;
  while (pts.length < n * 3 && guard++ < n * 20) {
    const x = -600 + rnd() * 900, z = -480 + rnd() * 320;
    const d = landDist(x, z);
    if (d < 40 || d > 220) continue;
    const y = heightAt(x, z);
    if (y < 1.2 || y > 16) continue;
    pts.push(x, y + 0.25, z);
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: floraUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: POINT_VS + /* glsl */ `
      void main(){
        vR = aRand;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vA = (0.35 + 0.65*aRand.x) * smoothstep(420.0, 40.0, -mv.z);
        gl_PointSize = clamp(0.28 * uProj / -mv.z, 0.0, 3.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoonLight;
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d);
        gl_FragColor = vec4(uMoonLight * vec3(0.9, 0.86, 0.9) * a * vA * 0.35, 1.0);
      }`,
  });
  const p = new THREE.Points(withRand(pts, rnd), mat);
  p.frustumCulled = false;
  p.name = 'meadow';
  return p;
}
