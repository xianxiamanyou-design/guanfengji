// 鸿雁长飞光不度：一行雁从月前飞过。鱼龙潜跃水成文：鱼跃出水，落下荡开圈纹。
import * as THREE from 'three';
import { mulberry } from './noise.js';
import { ripple } from './water.js';

export const creatureUniforms = { uTime: { value: 0 } };

function birdGeometry() {
  // 身体沿 +x，翅膀向 ±z；aWing = 翼展位置（0 身体 → 1 翼尖）
  const P = [], W = [];
  const tri = (a, b, c, wa, wb, wc) => { P.push(...a, ...b, ...c); W.push(wa, wb, wc); };
  const nose = [1.0, 0, 0], tail = [-0.9, 0, 0], top = [0, 0.12, 0], bot = [0, -0.1, 0];
  const l = [0, 0, 0.12], r = [0, 0, -0.12];
  tri(nose, top, l, 0, 0, 0); tri(nose, r, top, 0, 0, 0); tri(nose, l, bot, 0, 0, 0); tri(nose, bot, r, 0, 0, 0);
  tri(tail, l, top, 0, 0, 0); tri(tail, top, r, 0, 0, 0); tri(tail, bot, l, 0, 0, 0); tri(tail, r, bot, 0, 0, 0);
  // 尾羽
  tri([-0.8, 0, 0], [-1.25, 0, 0.22], [-1.25, 0, -0.22], 0, 0, 0);
  // 双翼：前缘略弯
  for (const s of [1, -1]) {
    tri([0.35, 0, 0.1 * s], [-0.25, 0, 0.1 * s], [0.05, 0, 1.0 * s], 0, 0, 0.55);
    tri([0.05, 0, 1.0 * s], [-0.25, 0, 0.1 * s], [-0.35, 0, 1.0 * s], 0.55, 0, 0.55);
    tri([0.05, 0, 1.0 * s], [-0.35, 0, 1.0 * s], [-0.45, 0, 2.0 * s], 0.55, 0.55, 1.0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(W, 1));
  return g;
}

export function makeGeese() {
  const n = 11;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...creatureUniforms, uMoonCol: { value: new THREE.Color(1, 1, 1) }, uFade: { value: 0 } },
    side: THREE.DoubleSide, transparent: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute float aWing;
      varying float vW;
      void main(){
        vec3 p = position;
        float ph = instanceMatrix[3][0]*0.37 + instanceMatrix[3][2]*0.21;
        float flap = sin(uTime*4.2 + ph);
        p.y += flap * aWing * 0.9 * sign(1.0);
        p.x -= abs(flap) * aWing * 0.12;
        vW = aWing;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoonCol;
      uniform float uFade;
      varying float vW;
      void main(){
        vec3 c = vec3(0.012, 0.014, 0.018) + uMoonCol*0.02*vW;
        gl_FragColor = vec4(c, uFade);
      }`,
  });
  const im = new THREE.InstancedMesh(birdGeometry(), mat, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const row = Math.ceil(i / 2);
    const side = i === 0 ? 0 : i % 2 ? 1 : -1;
    m.makeTranslation(-row * 3.2 + (i % 3) * 0.3, row * 0.25 * (i % 2 ? 1 : -0.4), side * row * 3.6);
    im.setMatrixAt(i, m);
  }
  im.frustumCulled = false;
  const g = new THREE.Group();
  g.add(im);
  g.name = 'geese';
  g.userData.mat = mat;
  g.visible = false;
  return g;
}

const _side = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Vector3();
// k ∈ [0,1] 是穿越进度；放在“镜头—月亮”连线上，让雁一定从月前经过
export function updateGeese(geese, camera, moonDir, k, opacity) {
  geese.visible = opacity > 0.01;
  if (!geese.visible) return;
  _side.crossVectors(moonDir, _up).normalize();
  const D = 420;
  _c.copy(camera.position).addScaledVector(moonDir, D).addScaledVector(_side, (k * 2 - 1) * 330).addScaledVector(_up, -18 + k * 10);
  geese.position.copy(_c);
  geese.lookAt(_c.clone().add(_side));
  geese.rotateY(-Math.PI / 2);
  geese.scale.setScalar(3.6);
  geese.userData.mat.uniforms.uFade.value = opacity;
}

// ---------- 鱼 ----------
export function makeFish() {
  const group = new THREE.Group();
  group.name = 'fish';
  const geo = new THREE.SphereGeometry(0.5, 10, 6);
  geo.scale(1.0, 0.28, 0.18);
  const mat = new THREE.MeshStandardMaterial({ color: '#9aa7ad', metalness: 0.6, roughness: 0.25, emissive: '#223038', emissiveIntensity: 0.4 });
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(geo, mat);
    f.visible = false;
    f.userData = { t0: -9, from: new THREE.Vector3(), dir: new THREE.Vector3(), dur: 1, h: 1 };
    group.add(f);
  }
  group.userData.rnd = mulberry(31);
  group.userData.next = 0;
  return group;
}

const _f = new THREE.Vector3(), _fw = new THREE.Vector3();
export function updateFish(group, camera, time, rate, onSplash) {
  const rnd = group.userData.rnd;
  if (rate > 0.01 && time > group.userData.next) {
    group.userData.next = time + (2.2 + rnd() * 3.5) / rate;
    const f = group.children.find((c) => !c.visible);
    if (f) {
      camera.getWorldDirection(_fw);
      _fw.y = 0; _fw.normalize();
      const side = new THREE.Vector3(-_fw.z, 0, _fw.x);
      const dist = 25 + rnd() * 70;
      f.userData.from.copy(camera.position).addScaledVector(_fw, dist).addScaledVector(side, (rnd() - 0.5) * dist * 0.9);
      f.userData.from.y = 0;
      const a = rnd() * Math.PI * 2;
      f.userData.dir.set(Math.cos(a), 0, Math.sin(a));
      f.userData.t0 = time;
      f.userData.dur = 0.8 + rnd() * 0.5;
      f.userData.h = 0.7 + rnd() * 0.9;
      f.visible = true;
      ripple(f.userData.from.x, f.userData.from.z, 0.6, time);
      onSplash && onSplash(f.userData.from, 0.5);
    }
  }
  for (const f of group.children) {
    if (!f.visible) continue;
    const u = (time - f.userData.t0) / f.userData.dur;
    if (u >= 1) {
      f.visible = false;
      _f.copy(f.userData.from).addScaledVector(f.userData.dir, 2.4);
      ripple(_f.x, _f.z, 1.0, time);
      onSplash && onSplash(_f, 1);
      continue;
    }
    f.position.copy(f.userData.from).addScaledVector(f.userData.dir, u * 2.4);
    f.position.y = Math.sin(u * Math.PI) * f.userData.h - 0.1;
    const look = _f.copy(f.position).addScaledVector(f.userData.dir, 0.3);
    look.y += Math.cos(u * Math.PI) * 0.4;
    f.lookAt(look);
    f.rotateY(-Math.PI / 2);
  }
}
