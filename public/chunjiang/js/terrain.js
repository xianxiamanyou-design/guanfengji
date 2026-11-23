// 地理：一条宛转的江，东面入海（月从这里升），西面没入海雾（月在那里落）。
// x 向东，z 向南，y 向上；水面 y = 0。所有摆放都从这里取高度，保证树、楼、舟都落在地上。
import * as THREE from 'three';
import { fbm2, ridge2, smoothstep, lerp, clamp } from './noise.js';

// 地标：各章的主角放在哪里
export const LM = {
  forest: new THREE.Vector3(-170, 0, -300),   // 贰 花林（北岸）
  maple: new THREE.Vector3(-1080, 0, -250),   // 伍 青枫浦（北岸）
  boat: new THREE.Vector3(-1060, 0, -175),    // 伍 扁舟
  tower: new THREE.Vector3(-1560, 0, 300),    // 陆 明月楼（南岸，月在它背后）
  pool: new THREE.Vector3(-1785, 0, -335),    // 捌 闲潭
};

const SEA_E0 = 330, SEA_E1 = 1350;   // 东面江岸退开，成海
const SEA_W0 = -1980, SEA_W1 = -2650; // 西面江岸退开，没入海雾

export function bankN(x) {
  let z = -255 + 52 * Math.sin(x * 0.0042 + 0.6) + 24 * Math.sin(x * 0.011 + 2.1) + 14 * fbm2(x * 0.004, 3.7, 2);
  z -= smoothstep(SEA_E0, SEA_E1, x) * 1500;
  z -= smoothstep(SEA_W0, SEA_W1, x) * 1500;
  return z;
}

export function bankS(x) {
  let z = lerp(720, 268, smoothstep(-250, -1100, x)) + 38 * Math.sin(x * 0.005 + 1.3) + 16 * fbm2(x * 0.005, 8.1, 2);
  z += smoothstep(SEA_E0, SEA_E1, x) * 1500;
  z += smoothstep(SEA_W0, SEA_W1, x) * 1500;
  return z;
}

const ISLANDS = [
  // 汀：江心的几块白沙洲
  [-40, -178, 58], [120, -212, 34], [-330, -170, 64], [-520, 130, 46], [-260, 40, 24], [-1210, 40, 38], [-1400, -90, 26],
];

// 进入陆地的距离（>0 是陆地，<0 是江里）
export function landDist(x, z) {
  return Math.max(bankN(x) - z, z - bankS(x));
}

export function heightAt(x, z) {
  const d = landDist(x, z);
  let y;
  if (d < 0) {
    y = Math.max(-14, -1.1 + d * 0.05);
  } else {
    const beach = smoothstep(0, 42, d) * 1.5;
    const bank = smoothstep(26, 170, d) * 7.5;
    const hills = smoothstep(90, 520, d) * (16 + 30 * fbm2(x * 0.0031, z * 0.0031, 3));
    const mtn = smoothstep(430, 1350, d) * 300 * ridge2(x * 0.0011 + 4.0, z * 0.0011 - 2.0, 5);
    const bumps = 0.8 * fbm2(x * 0.021, z * 0.021, 3) * smoothstep(12, 70, d);
    y = -0.9 + beach + bank + hills + mtn + bumps;
  }
  for (const [ix, iz, r] of ISLANDS) {
    const dx = x - ix, dz = z - iz;
    const g = Math.exp(-(dx * dx + dz * dz) / (r * r));
    if (g > 0.02) y = Math.max(y, -1.6 + 2.1 * g + 0.45 * fbm2(x * 0.04, z * 0.04, 3));
  }
  // 闲潭：北岸一汪小潭
  {
    const dx = x - LM.pool.x, dz = (z - LM.pool.z) * 1.25;
    const r = Math.sqrt(dx * dx + dz * dz);
    const bowl = smoothstep(70, 30, r);
    y = lerp(y, Math.min(y, -2.0), bowl);
  }
  // 楼前平台
  {
    const dx = x - LM.tower.x, dz = z - LM.tower.z;
    const m = smoothstep(46, 24, Math.sqrt(dx * dx + dz * dz));
    y = lerp(y, 5.5, m);
  }
  return y;
}

// 土地的颜色（sRGB）：沙、草甸、林地、山石
const C = (h) => new THREE.Color(h);
const SAND = C('#a9a69c'), SAND_WET = C('#4a4b47'), MEADOW = C('#232b25'), MEADOW2 = C('#2f3729');
const WOOD = C('#161d1a'), ROCK = C('#2a3036'), ROCK2 = C('#454b52');

export function makeTerrain(quality) {
  const W = 4600, D = 3600, cx = -650, cz = 0;
  const nx = quality === 'low' ? 260 : 420;
  const nz = Math.round(nx * D / W);
  const geo = new THREE.PlaneGeometry(W, D, nx, nz);
  geo.rotateX(-Math.PI / 2);
  geo.translate(cx, 0, cz);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = heightAt(x, z);
    pos.setY(i, y);
    const d = landDist(x, z);
    const n = fbm2(x * 0.013, z * 0.013, 3);
    if (y < 0.15) tmp.copy(SAND_WET).lerp(SAND, 0.75 * smoothstep(-0.6, 0.6, y + 0.35 * n));
    else if (y < 1.7 && d < 60) tmp.copy(SAND).lerp(MEADOW, smoothstep(0.7, 1.7, y + 0.5 * n));
    else if (d < 0) tmp.copy(SAND_WET).lerp(SAND, 0.45 + 0.2 * n);
    else {
      tmp.copy(MEADOW).lerp(MEADOW2, clamp(n * 0.8 + 0.4, 0, 1));
      tmp.lerp(WOOD, smoothstep(9, 30, y));
      tmp.lerp(ROCK, smoothstep(60, 140, y));
      tmp.lerp(ROCK2, smoothstep(160, 260, y) * clamp(0.5 + n, 0, 1));
    }
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrain';
  return mesh;
}

// 远山：一层层剪影，越远越淡，给“碣石潇湘无限路”一个纵深
export function makeFarRidges() {
  const group = new THREE.Group();
  const layers = [
    { r: 3300, h: 260, c: '#1b252c', seed: 1 },
    { r: 4300, h: 420, c: '#26323b', seed: 2 },
    { r: 5600, h: 640, c: '#33404a', seed: 3 },
  ];
  for (const L of layers) {
    const seg = 360;
    const pos = [];
    const idx = [];
    // 东面（海）留空：只在 az 70° → 330°（从南经西到北）有山
    const a0 = THREE.MathUtils.degToRad(70), a1 = THREE.MathUtils.degToRad(318);
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (a1 - a0) * (i / seg);
      const x = -650 + Math.cos(a) * L.r;
      const z = Math.sin(a) * L.r;
      const edge = smoothstep(0, 0.12, i / seg) * smoothstep(1, 0.88, i / seg);
      const westGap = 1 - 0.75 * Math.exp(-Math.pow((a - Math.PI) / 0.32, 2)); // 正西留出海雾口
      const h = L.h * edge * westGap * (0.25 + ridge2(a * 3.1 + L.seed * 7, L.seed * 3.3, 5));
      pos.push(x, -40, z, x, h, z);
    }
    for (let i = 0; i < seg; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.MeshBasicMaterial({ color: L.c, side: THREE.DoubleSide, fog: true });
    const mesh = new THREE.Mesh(g, m);
    mesh.userData.baseColor = new THREE.Color(L.c);
    group.add(mesh);
  }
  group.name = 'farRidges';
  return group;
}
