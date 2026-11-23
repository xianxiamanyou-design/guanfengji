// 明月楼（南岸）与扁舟（北岸青枫浦下）。全部程序生成：飞檐翘角、格窗透光、帘子在风里动。
import * as THREE from 'three';
import { mulberry } from './noise.js';
import { heightAt, LM } from './terrain.js';

export const structUniforms = {
  uTime: { value: 0 },
  uWindowGlow: { value: 1 },
  uLantern: { value: 1 },
};

// ---------- 小工具 ----------
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let glowTex;
export function glowTexture() {
  if (glowTex) return glowTex;
  glowTex = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.12, 'rgba(255,255,255,0.65)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.16)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, false);
  return glowTex;
}

export function glowSprite(color, size, intensity = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color).multiplyScalar(intensity), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  s.userData.base = m.color.clone();
  return s;
}

const tileTex = () => canvasTex(256, 64, (g, w, h) => {
  g.fillStyle = '#2c3135'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) {
    const x = (i / 16) * w;
    const gr = g.createLinearGradient(x, 0, x + w / 16, 0);
    gr.addColorStop(0, '#15191c'); gr.addColorStop(0.5, '#3d4448'); gr.addColorStop(1, '#15191c');
    g.fillStyle = gr; g.fillRect(x, 0, w / 16, h);
  }
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 1);
});

const latticeTex = (kind) => canvasTex(256, 256, (g, w, h) => {
  // 糊着窗纸的格窗：暖光从里面透出来，中间亮、四角暗
  const gr = g.createRadialGradient(w / 2, h * 0.55, 10, w / 2, h / 2, w * 0.75);
  gr.addColorStop(0, '#ffe2ac'); gr.addColorStop(0.6, '#f0a85a'); gr.addColorStop(1, '#7a3c18');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#1a0f0a'; g.lineCap = 'square';
  g.lineWidth = 7; g.strokeRect(4, 4, w - 8, h - 8);
  g.lineWidth = 3.5;
  if (kind === 'grid') {
    for (let i = 1; i < 8; i++) {
      g.beginPath(); g.moveTo((i / 8) * w, 0); g.lineTo((i / 8) * w, h); g.stroke();
      g.beginPath(); g.moveTo(0, (i / 8) * h); g.lineTo(w, (i / 8) * h); g.stroke();
    }
  } else {
    // 冰裂纹
    const r = mulberry(3);
    for (let i = 0; i < 26; i++) {
      g.beginPath();
      const x = r() * w, y = r() * h, a = r() * Math.PI;
      g.moveTo(x - Math.cos(a) * 60, y - Math.sin(a) * 60);
      g.lineTo(x + Math.cos(a) * 60, y + Math.sin(a) * 60);
      g.stroke();
    }
  }
});

// 一圈屋檐：从内矩形（上）到外矩形（下），凹曲面，四角起翘
function ringRoof({ iw, id, ow, od, yTop, yBot, lift = 1.2, flare = 0.07, perSide = 18, segS = 10, power = 1.8 }) {
  const pos = [], uv = [], idx = [];
  const sides = [
    [[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]],
  ];
  const ring = [];
  for (let s = 0; s < 4; s++) {
    for (let i = 0; i < perSide; i++) ring.push([s, i / perSide]);
  }
  ring.push([0, 0]); // 闭合
  const cols = ring.length;
  for (let c = 0; c < cols; c++) {
    const [s, f] = ring[c];
    const [a, b] = sides[s];
    const ux = a[0] + (b[0] - a[0]) * f, uz = a[1] + (b[1] - a[1]) * f;
    const corner = Math.pow(1 - Math.min(f, 1 - f) * 2, 5); // 角上 = 1
    for (let r = 0; r <= segS; r++) {
      const t = r / segS;
      const w = iw + (ow - iw) * t, d = id + (od - id) * t;
      const fl = 1 + flare * corner * t * t;
      const x = ux * w * 0.5 * fl, z = uz * d * 0.5 * fl;
      const y = yBot + (yTop - yBot) * Math.pow(1 - t, power) + lift * corner * t * t * t;
      pos.push(x, y, z);
      uv.push((c / perSide) * 6, t);
    }
  }
  for (let c = 0; c < cols - 1; c++) {
    for (let r = 0; r < segS; r++) {
      const a = c * (segS + 1) + r, b = (c + 1) * (segS + 1) + r;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // 四条戗脊
  const ridges = [];
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const pts = [];
    for (let r = 0; r <= segS; r++) {
      const t = r / segS;
      const w = iw + (ow - iw) * t, d = id + (od - id) * t;
      const fl = 1 + flare * t * t;
      pts.push(new THREE.Vector3(cx * w * 0.5 * fl, yBot + (yTop - yBot) * Math.pow(1 - t, power) + lift * t * t * t + 0.12, cz * d * 0.5 * fl));
    }
    ridges.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.16, 5));
  }
  return { roof: g, ridges };
}

function box(w, h, d, x, y, z, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

// ---------- 明月楼 ----------
export function makeTower() {
  const g = new THREE.Group();
  g.name = 'tower';
  const base = heightAt(LM.tower.x, LM.tower.z);
  g.position.set(LM.tower.x, base, LM.tower.z);
  g.rotation.y = Math.PI; // 正面朝北，对着江

  const stone = new THREE.MeshStandardMaterial({ color: '#555a5c', roughness: 0.95 });
  const wood = new THREE.MeshStandardMaterial({ color: '#4a221b', roughness: 0.8 });
  const darkWood = new THREE.MeshStandardMaterial({ color: '#241612', roughness: 0.85 });
  const wall = new THREE.MeshStandardMaterial({ color: '#8d8980', roughness: 0.95 });
  const tiles = new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide, color: '#c8cdd2' });
  const ridgeM = new THREE.MeshStandardMaterial({ color: '#15181a', roughness: 0.7 });
  const winGrid = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffffff', emissiveMap: latticeTex('grid'), emissiveIntensity: 2.2, roughness: 1 });
  const winIce = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffffff', emissiveMap: latticeTex('ice'), emissiveIntensity: 1.8, roughness: 1 });
  g.userData.windowMats = [winGrid, winIce];

  // 台基与台阶
  g.add(box(26, 2.2, 21, 0, 1.1, 0, stone));
  for (let i = 0; i < 4; i++) g.add(box(7, 0.55, 1.1, 0, 0.27 + i * 0.55, 11 + (3 - i) * 1.0, stone));

  // 一层
  const y1 = 2.2;
  const W1 = 15, D1 = 11, H1 = 5.6;
  for (const sx of [-1, -0.5, 0, 0.5, 1]) for (const sz of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, H1, 10), wood);
    c.position.set(sx * W1 / 2, y1 + H1 / 2, sz * D1 / 2);
    g.add(c);
  }
  for (const sx of [-1, 1]) for (const sz of [-0.33, 0.33]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, H1, 10), wood);
    c.position.set(sx * W1 / 2, y1 + H1 / 2, sz * D1 / 2);
    g.add(c);
  }
  // 墙与格窗
  g.add(box(W1 - 1.2, H1, D1 - 1.2, 0, y1 + H1 / 2, 0, wall));
  const win = (mat, w, h, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m;
  };
  for (const x of [-5.0, -1.8, 1.8, 5.0]) win(x === -1.8 || x === 1.8 ? winGrid : winIce, 2.6, 3.4, x, y1 + 2.9, D1 / 2 - 0.58);
  for (const x of [-3.6, 0, 3.6]) win(winIce, 2.4, 2.6, x, y1 + 3.0, -D1 / 2 + 0.58, Math.PI);
  for (const z of [-2.5, 2.5]) { win(winGrid, 2.2, 2.6, W1 / 2 - 0.58, y1 + 3.0, z, Math.PI / 2); win(winGrid, 2.2, 2.6, -W1 / 2 + 0.58, y1 + 3.0, z, -Math.PI / 2); }
  // 额枋
  g.add(box(W1 + 0.6, 0.7, 0.5, 0, y1 + H1 - 0.2, D1 / 2, darkWood));
  g.add(box(W1 + 0.6, 0.7, 0.5, 0, y1 + H1 - 0.2, -D1 / 2, darkWood));

  // 腰檐
  const yE1 = y1 + H1 + 0.2;
  {
    const { roof, ridges } = ringRoof({ iw: W1 - 0.6, id: D1 - 0.6, ow: W1 + 7.5, od: D1 + 7.5, yTop: yE1 + 1.9, yBot: yE1 - 0.2, lift: 1.5 });
    g.add(new THREE.Mesh(roof, tiles));
    ridges.forEach((r) => g.add(new THREE.Mesh(r, ridgeM)));
  }

  // 二层平座 + 栏杆
  const y2 = yE1 + 1.6;
  const W2 = 12, D2 = 9, H2 = 4.8;
  g.add(box(W2 + 2.4, 0.5, D2 + 2.4, 0, y2, 0, darkWood));
  const railH = 1.1;
  for (const [w, d, x, z] of [[W2 + 2.4, 0.12, 0, (D2 + 2.4) / 2], [W2 + 2.4, 0.12, 0, -(D2 + 2.4) / 2], [0.12, D2 + 2.4, (W2 + 2.4) / 2, 0], [0.12, D2 + 2.4, -(W2 + 2.4) / 2, 0]]) {
    g.add(box(w, 0.14, d, x, y2 + railH, z, darkWood));
    g.add(box(w, 0.1, d, x, y2 + 0.5, z, darkWood));
  }
  for (let i = 0; i <= 14; i++) {
    const x = -(W2 + 2.4) / 2 + (i / 14) * (W2 + 2.4);
    g.add(box(0.14, railH, 0.14, x, y2 + railH / 2 + 0.25, (D2 + 2.4) / 2, darkWood));
  }
  // 二层柱、墙、窗
  for (const sx of [-1, -0.33, 0.33, 1]) for (const sz of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, H2, 10), wood);
    c.position.set(sx * W2 / 2, y2 + H2 / 2 + 0.25, sz * D2 / 2);
    g.add(c);
  }
  g.add(box(W2 - 1.0, H2, D2 - 1.0, 0, y2 + H2 / 2 + 0.25, 0, wall));
  for (const x of [-4.0, 4.0]) win(winGrid, 2.6, 3.2, x, y2 + 2.7, D2 / 2 - 0.48);
  // 正中的门洞：最亮的一扇，挂着帘
  const door = win(new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffd59a', emissiveIntensity: 2.6 }), 3.4, 3.8, 0, y2 + 2.25, D2 / 2 - 0.47);
  g.userData.door = door;
  for (const x of [-3.2, 3.2]) win(winIce, 2.4, 2.6, x, y2 + 2.8, -D2 / 2 + 0.48, Math.PI);

  // 帘：一片半透明的纱，顶边固定，下边在风里摆
  {
    const cg = new THREE.PlaneGeometry(3.6, 3.9, 18, 18);
    const cm = new THREE.ShaderMaterial({
      uniforms: structUniforms,
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main(){
          vUv = uv;
          vec3 p = position;
          float hang = 1.0 - uv.y;
          p.z += hang*hang*(0.35*sin(uTime*1.3 + uv.x*5.0) + 0.15*sin(uTime*2.9 + uv.x*11.0));
          p.x += hang*hang*0.12*sin(uTime*0.9 + uv.y*3.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main(){
          float folds = 0.75 + 0.25*sin(vUv.x*48.0 + sin(uTime*1.3 + vUv.x*5.0)*2.0);
          float a = 0.55 * folds * smoothstep(0.0, 0.05, vUv.y);
          vec3 c = vec3(1.0, 0.88, 0.7) * 1.4 * folds;
          gl_FragColor = vec4(c, a);
        }`,
    });
    const curtain = new THREE.Mesh(cg, cm);
    curtain.position.set(0, y2 + 2.25, D2 / 2 + 0.25);
    g.add(curtain);
  }

  // 顶：歇山意味的四坡顶
  const yE2 = y2 + H2 + 0.3;
  {
    const { roof, ridges } = ringRoof({ iw: 5.5, id: 0.6, ow: W2 + 7.2, od: D2 + 7.2, yTop: yE2 + 5.4, yBot: yE2 - 0.3, lift: 1.8, power: 1.6, segS: 14 });
    g.add(new THREE.Mesh(roof, tiles));
    ridges.forEach((r) => g.add(new THREE.Mesh(r, ridgeM)));
    g.add(box(6.6, 0.55, 0.5, 0, yE2 + 5.55, 0, ridgeM));
    // 正脊两端的鸱吻
    for (const sx of [-1, 1]) {
      const k = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.4, 6), ridgeM);
      k.position.set(sx * 3.3, yE2 + 6.2, 0); k.rotation.z = -sx * 0.35;
      g.add(k);
    }
  }

  // 檐下两盏灯笼
  const lanterns = [];
  for (const sx of [-1, 1]) {
    const lg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff6a2a', emissiveIntensity: 3.0 }));
    body.scale.y = 1.25;
    lg.add(body);
    const sp = glowSprite('#ff8a40', 5, 0.9);
    lg.add(sp);
    lg.position.set(sx * 6.2, yE1 - 1.4, D1 / 2 + 2.2);
    g.add(lg);
    lanterns.push(lg);
  }
  g.userData.lanterns = lanterns;

  // 屋里的暖光
  const pl = new THREE.PointLight('#ffb15e', 220, 60, 2);
  pl.position.set(0, y2 + 2.5, D2 / 2 + 3);
  g.add(pl);
  const pl2 = new THREE.PointLight('#ff9a50', 120, 40, 2);
  pl2.position.set(0, y1 + 3, D1 / 2 + 3);
  g.add(pl2);
  g.userData.lights = [pl, pl2];

  // 世界坐标里，供水面倒影用的光点
  g.updateMatrixWorld(true);
  g.userData.reflectPoints = [
    door.getWorldPosition(new THREE.Vector3()),
    lanterns[0].getWorldPosition(new THREE.Vector3()),
    lanterns[1].getWorldPosition(new THREE.Vector3()),
  ];
  return g;
}

// ---------- 扁舟 ----------
function hullGeometry(L = 7.2, W = 1.7, D = 0.75) {
  const st = 22, rs = 9;
  const pos = [], idx = [];
  for (let i = 0; i <= st; i++) {
    const u = i / st;
    const x = (u - 0.5) * L;
    const s = Math.sin(Math.PI * u);
    const w = W * 0.5 * Math.pow(s, 0.55);
    const sheer = 0.55 + 0.9 * Math.pow(Math.abs(2 * u - 1), 3.2);
    const keel = -D * Math.pow(s, 0.4) + 0.35 * Math.pow(Math.abs(2 * u - 1), 4);
    for (let j = 0; j <= rs; j++) {
      const a = (j / rs) * Math.PI; // 从左舷经龙骨到右舷
      const y = sheer + (keel - sheer) * Math.sin(a);
      const z = -Math.cos(a) * w * (0.75 + 0.25 * Math.sin(a));
      pos.push(x, y, z);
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

export function makeBoat() {
  const g = new THREE.Group();
  g.name = 'boat';
  const hullM = new THREE.MeshStandardMaterial({ color: '#2d241d', roughness: 0.8, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(hullGeometry(), hullM));
  // 船板
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.08, 1.3), new THREE.MeshStandardMaterial({ color: '#3b3027', roughness: 0.9 }));
  deck.position.y = 0.42;
  g.add(deck);
  // 乌篷
  const matTex = canvasTex(256, 64, (c, w, h) => {
    c.fillStyle = '#2a261f'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) { c.fillStyle = x % 12 ? '#3a342a' : '#1d1a15'; c.fillRect(x, 0, 3, h); }
  });
  const peng = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.6, 18, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.95, side: THREE.DoubleSide }));
  peng.rotation.z = Math.PI / 2;
  peng.position.set(-0.3, 0.45, 0);
  g.add(peng);
  // 船尾坐着的人：蓑衣、斗笠
  const fig = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#1b1a18', roughness: 1 });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 10), dark);
  body.position.y = 0.95;
  fig.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), dark);
  head.position.y = 1.55;
  fig.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.28, 16), new THREE.MeshStandardMaterial({ color: '#4a3f2e', roughness: 1 }));
  hat.position.y = 1.72;
  fig.add(hat);
  fig.position.set(2.1, 0, 0);
  g.add(fig);
  // 竹竿 + 船头的灯
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 5), dark);
  pole.position.set(-2.9, 1.5, 0); pole.rotation.z = -0.25;
  g.add(pole);
  const lamp = new THREE.Group();
  lamp.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff8a3a', emissiveIntensity: 4 })));
  lamp.add(glowSprite('#ff9a4a', 3.2, 1.0));
  lamp.position.set(-3.25, 2.55, 0);
  g.add(lamp);
  const pl = new THREE.PointLight('#ff9a50', 40, 22, 2);
  pl.position.copy(lamp.position);
  g.add(pl);
  g.userData.lamp = lamp;
  g.position.copy(LM.boat);
  g.rotation.y = 0.5;
  return g;
}
