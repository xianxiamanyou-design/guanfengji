// 一夜的剧本：u ∈ [0, 9]，每一章占 1。镜头、月亮、雾、浪、花……都在这里按章编排。
import * as THREE from 'three';
import { LM } from './terrain.js';

export const N_CH = 9;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// 镜头关键帧：[u, 机位, 看向]
const CAM = [
  [0.0, V(250, 4.2, -62), V(2000, 205, 190)],
  // 壹 潮生：贴着水面，月亮从海里出来
  [0.15, V(250, 4.2, -62), V(2000, 205, 190)],
  [0.85, V(430, 5.5, -34), V(2200, 230, 210)],
  // 贰 花林：转向北岸，花林与白沙洲
  [1.15, V(40, 12, -150), V(-200, 6, -320)],
  [1.85, V(-90, 7, -186), V(-250, 9, -330)],
  // 叁 孤月：升空，江天一色
  [2.15, V(-60, 55, 10), V(560, 300, 900)],
  [2.85, V(-160, 150, 70), V(400, 470, 900)],
  // 肆 流水：高空俯瞰，长江一路流去海上
  [3.15, V(-640, 230, 330), V(500, -60, -150)],
  [3.85, V(-760, 260, 380), V(500, -40, -120)],
  // 伍 扁舟：仰看白云过月，再俯到青枫浦下的小船
  [4.12, V(-960, 9, -70), V(-1150, 260, 260)],
  [4.5, V(-985, 8, -82), V(-1090, 90, 40)],
  [4.88, V(-1030, 4.5, -140), V(-1066, 1.5, -180)],
  // 陆 楼台：从江上靠近南岸那座亮着灯的楼
  [5.15, V(-1430, 14, 150), V(-1560, 52, 300)],
  [5.85, V(-1497, 9, 222), V(-1560, 44, 300)],
  // 柒 鸿雁：退到船后，隔江望楼，雁从月前过
  [6.15, V(-1034, 4.2, -202), V(-1560, 175, 300)],
  [6.85, V(-1046, 5.0, -192), V(-1560, 200, 300)],
  // 捌 落花：闲潭边，低低地看落月
  [7.15, V(LM.pool.x + 62, 3.6, LM.pool.z + 8), V(LM.pool.x - 160, 30, LM.pool.z + 40)],
  [7.85, V(LM.pool.x + 44, 2.6, LM.pool.z + 4), V(LM.pool.x - 160, 18, LM.pool.z + 46)],
  // 玖 海雾：江口向西，月沉入雾；最后回望满江的树
  [8.12, V(-1940, 6, -10), V(-3500, 60, 60)],
  [8.5, V(-1985, 10, -24), V(-3300, 40, -420)],
  [8.88, V(-2010, 26, -40), V(-1650, 4, -330)],
  [9.0, V(-2016, 28, -42), V(-1650, 4, -330)],
];

// 标量关键帧：在每章中点（i + 0.5）取值，两端各加一个
// [u0, 壹..玖, u9]
const S = {
  moonEl:   [0.6, 4, 17, 36, 50, 47, 37, 26, 13, 2.5, -1.5],
  moonAz:   [6, 8, 20, 55, 90, 120, 135, 146, 164, 178, 181],
  fov:      [40, 40, 46, 62, 55, 52, 46, 44, 50, 46, 46],
  wave:     [1.1, 1.1, 0.8, 0.9, 1.0, 0.7, 0.6, 0.8, 0.22, 0.6, 0.6],
  mist:     [0.3, 0.3, 0.55, 0.2, 0.25, 0.45, 0.35, 0.3, 0.25, 0.7, 0.7],
  seaFog:   [0, 0, 0, 0, 0, 0, 0, 0, 0.25, 1, 1],
  frost:    [0, 0.15, 1, 0.25, 0, 0, 0, 0, 0, 0, 0],
  spark:    [0.3, 0.3, 1, 0.4, 0.3, 0.2, 0.2, 0.2, 0.7, 0.4, 0.4],
  petal:    [0, 0, 0, 0, 0, 0, 0, 0, 1, 0.4, 0.2],
  cloud:    [0.1, 0.1, 0.1, 0.06, 0.12, 0.28, 0.14, 0.12, 0.12, 0.3, 0.3],
  stars:    [1, 1, 0.8, 0.7, 0.55, 0.6, 0.65, 0.7, 0.85, 1, 1],
  fish:     [0, 0.1, 0.1, 0, 0, 0.15, 0.2, 1, 0.35, 0.1, 0],
  sway:     [0.8, 0.8, 1, 1, 1, 1.2, 1.1, 1, 0.9, 2.2, 2.4],
  fogDen:   [0.42, 0.42, 0.5, 0.3, 0.26, 0.48, 0.5, 0.46, 0.55, 1.15, 1.25],
  exposure: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
};

const KNOTS = [0, 0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9];

function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function sample1(arr, u) {
  u = THREE.MathUtils.clamp(u, 0, 9);
  let k = 0;
  while (k < KNOTS.length - 2 && u > KNOTS[k + 1]) k++;
  const t = (u - KNOTS[k]) / (KNOTS[k + 1] - KNOTS[k]);
  const a = arr[Math.max(0, k - 1)], b = arr[k], c = arr[k + 1], d = arr[Math.min(arr.length - 1, k + 2)];
  // 用平滑的 t，避免节点处的突变
  const v = cr(a, b, c, d, t);
  const lo = Math.min(b, c), hi = Math.max(b, c);
  const pad = (hi - lo) * 0.25;
  return THREE.MathUtils.clamp(v, lo - pad, hi + pad);
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function sampleCam(u, idx, out) {
  u = THREE.MathUtils.clamp(u, 0, 9);
  let k = 0;
  while (k < CAM.length - 2 && u > CAM[k + 1][0]) k++;
  const t = THREE.MathUtils.clamp((u - CAM[k][0]) / (CAM[k + 1][0] - CAM[k][0]), 0, 1);
  const P = (i) => CAM[THREE.MathUtils.clamp(i, 0, CAM.length - 1)][idx];
  const p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2);
  out.set(cr(p0.x, p1.x, p2.x, p3.x, t), cr(p0.y, p1.y, p2.y, p3.y, t), cr(p0.z, p1.z, p2.z, p3.z, t));
  return out;
}

export function moonDirection(elDeg, azDeg, out = new THREE.Vector3()) {
  const el = THREE.MathUtils.degToRad(elDeg), az = THREE.MathUtils.degToRad(azDeg);
  return out.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
}

export function sampleTimeline(u, out = {}) {
  out.u = u;
  out.ch = Math.min(N_CH - 1, Math.floor(u));
  out.local = u - out.ch;
  out.camPos = sampleCam(u, 1, out.camPos || new THREE.Vector3());
  out.camTarget = sampleCam(u, 2, out.camTarget || new THREE.Vector3());
  for (const k of Object.keys(S)) out[k] = sample1(S[k], u);
  // 伍章的那片白云：从月的一侧飘到另一侧
  const c5 = THREE.MathUtils.clamp(u - 4, -0.4, 1.4);
  out.cloudPass = c5; // -0.4 … 1.4
  // 柒章的雁：穿越进度与可见度
  out.geeseK = THREE.MathUtils.clamp((u - 6.08) / 0.84, 0, 1);
  out.geese = THREE.MathUtils.smoothstep(u, 6.02, 6.12) * (1 - THREE.MathUtils.smoothstep(u, 6.9, 6.98));
  return out;
}
