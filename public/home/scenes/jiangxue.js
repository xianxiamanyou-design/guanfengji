// 江雪 · 柳宗元 —— 白昼的雪，千山无鸟，一只小船停在空空的江心。
// 构图取南宋马远《寒江独钓图》的留白：画面大半是水与雾，人只占很小一点。
import * as THREE from 'three';
import * as K from '../kit.js';

export function build({ quality, width, height }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.3, 30000);
  const low = quality === 'low';

  const HAZE = [0.74, 0.76, 0.785];
  const sky = K.skyUniforms({
    diskShow: 0, glow: 0, zen: [0.50, 0.535, 0.58], mid: [0.64, 0.665, 0.70], hor: [0.75, 0.765, 0.785], hazeCol: HAZE, haze: 0.13,
    cloud: 0.55, cloudCol: [0.50, 0.53, 0.57], cloudLit: [0.70, 0.72, 0.75], cloudAlpha: 0.45, cloudScale: 0.4, diskDir: [0.3, 0.8, -0.5],
    fogDensity: 0.0011,
  });
  scene.add(K.makeSky(sky));
  scene.fog = new THREE.FogExp2(new THREE.Color(...HAZE), 0.0011);

  // 江：沿 z 向远处去，两岸雪山
  const cxz = (z) => 30 * Math.sin(z * 0.0021 + 0.6) - 20 * Math.sin(z * 0.006);
  const half = (z) => K.lerp(190, 110, K.sstep(0, -1400, z));
  const h = (x, z) => {
    const d = Math.abs(x - cxz(z)) - half(z);
    let y;
    if (d < 0) y = Math.max(-10, -1.2 + d * 0.05);
    else {
      y = -1.0 + K.sstep(0, 30, d) * 2.2 + K.sstep(20, 420, d) * (90 + 260 * K.ridge(x * 0.0018 + 3, z * 0.0018, 5)) + 0.8 * K.fbm(x * 0.03, z * 0.03, 2);
      y += K.sstep(140, 900, d) * 320 * K.ridge(x * 0.0009, z * 0.0009 + 5, 4);
    }
    // 远处群山合围
    y = Math.max(y, -2 + K.sstep(-1100, -2200, z) * (260 + 520 * K.ridge(x * 0.0011 + 7, z * 0.0011, 5)));
    return y;
  };
  const SNOW = new THREE.Color(0.86, 0.875, 0.9), ROCK = new THREE.Color(0.075, 0.08, 0.088), SHORE = new THREE.Color(0.62, 0.64, 0.66);
  const terrain = K.makeHeightfield({
    W: 5200, D: 4200, cx: 0, cz: -1300, nx: low ? 240 : 380, h,
    color: (c, x, y, z, ny) => {
      const n = K.fbm(x * 0.02, z * 0.02, 3);
      const steep = K.sstep(0.80 + 0.06 * n, 0.58 + 0.06 * n, ny); // 陡处露出黑石，像皴笔
      c.copy(SNOW).lerp(ROCK, steep * (0.75 + 0.25 * n));
      if (y < 0.4) c.copy(SHORE).lerp(ROCK, 0.6);
    },
  });
  terrain.material.roughness = 1;
  scene.add(terrain);

  // 雪地上稀疏的寒树
  const timeU = sky.uTime, swayU = { value: 0.35 };
  const r = K.rng(31);
  const treeGeo = K.treeGeometry({ seed: 4, H: 5, CR: 2.4, blobs: 7, br: [0.9, 1.5], squash: 1.2, c1: '#151817', c2: '#2a2e2c', top: '#e3e6ea', topAmt: 0.9, detail: 0 });
  const items = [];
  for (let i = 0; i < (low ? 70 : 130); i++) {
    const z = 60 - r() * 1300, side = r() < 0.5 ? -1 : 1;
    const x = cxz(z) + side * (half(z) + 8 + r() * 90);
    const y = h(x, z);
    if (y < 0.5 || y > 90) continue;
    items.push([x, y - 0.3, z, 0.55 + r() * 0.6, r() * 6]);
  }
  // 千山鸟飞绝，万径人踪灭：岸上不放树，留白

  // 水：沉沉的铁青，几乎不起波
  const wu = K.waterUniforms({ wave: 0.03, waveLen: 7, chop: 0.05, body: [0.03, 0.036, 0.042], glitter: 0, distort: 0.02 });
  const water = K.makeWater(sky, wu, { mirror: !low, width: width * 0.5, height: height * 0.5 });
  scene.add(water);

  // 孤舟蓑笠翁
  const boat = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#1a1714', roughness: 0.9, side: THREE.DoubleSide });
  boat.add(new THREE.Mesh(K.hullGeometry(5.6, 1.3, 0.6), dark));
  const snowM = new THREE.MeshStandardMaterial({ color: '#e8ebee', roughness: 1 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 1.0), snowM);
  deck.position.y = 0.42; boat.add(deck);
  const man = new THREE.Group();
  const cape = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.05, 12), new THREE.MeshStandardMaterial({ color: '#2b261f', roughness: 1 }));
  cape.position.y = 0.98; man.add(cape);
  const shoulders = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.3, 12), snowM);
  shoulders.position.y = 1.35; man.add(shoulders);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: '#1c1916' }));
  head.position.y = 1.55; man.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.28, 18), snowM);
  hat.position.y = 1.72; man.add(hat);
  const hatUnder = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.05, 18, 1, true), new THREE.MeshStandardMaterial({ color: '#3a3226', side: THREE.DoubleSide }));
  hatUnder.position.y = 1.59; man.add(hatUnder);
  man.position.set(1.4, 0, 0);
  boat.add(man);
  // 钓竿与钓线
  const rodPivot = new THREE.Group();
  rodPivot.position.set(1.15, 1.15, -0.25);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 4.6, 5), new THREE.MeshStandardMaterial({ color: '#1b1915' }));
  rod.position.y = 2.3; rodPivot.add(rod);
  rodPivot.rotation.set(-1.05, 0, 0.55);
  boat.add(rodPivot);
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#2a2a2a', transparent: true, opacity: 0.55 }));
  scene.add(line);
  boat.position.set(-9, 0, -14);
  boat.rotation.y = 0.32;
  scene.add(boat);

  // 雾带
  const mists = [];
  for (let i = 0; i < (low ? 8 : 14); i++) {
    const z = -120 - r() * 1300;
    const m = K.makeMistBand(sky, { x: cxz(z) + (r() - 0.5) * 300, y: -2, z, w: 400 + r() * 500, h: 30 + r() * 40, seed: r() * 50, color: [1.03, 1.03, 1.03], amt: 0.55 });
    mists.push(m); scene.add(m);
  }

  // 雪：近处一层细，远处一层粗
  const snowNear = K.makeWeather({ count: low ? 3500 : 8000, box: [120, 60, 120], size: 0.085, color: [0.97, 0.975, 0.985], fall: 1.0, drift: 0.7, uniforms: sky });
  const snowFar = K.makeWeather({ count: low ? 2000 : 4500, box: [520, 160, 520], size: 0.34, color: [0.95, 0.96, 0.97], fall: 1.6, drift: 1.4, uniforms: sky, opacity: 0.8 });
  scene.add(snowNear, snowFar);

  // 一只鸟：点「鸟飞绝」时飞进雪里不见
  const bird = new THREE.Group();
  const bm = new THREE.MeshBasicMaterial({ color: '#1b1c1e', side: THREE.DoubleSide, transparent: true, fog: true });
  const wingL = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.2, 0, 0.9), new THREE.Vector3(0.25, 0, 0.1)]), bm);
  const wingR = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.25, 0, -0.1), new THREE.Vector3(-0.2, 0, -0.9)]), bm);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), bm); body.scale.set(2.4, 0.8, 0.8);
  bird.add(wingL, wingR, body);
  bird.visible = false;
  scene.add(bird);

  const { dl, hl } = K.addLights(scene, { color: 0xdfe5ec, intensity: 0.9, hemiSky: 0xc9d0d8, hemiGround: 0x6a6e74, hemi: 1.7 });
  dl.position.set(-300, 600, 200);

  // ---------- 状态与动作 ----------
  const S = { clear: 0, push: 0, pushT: 0, snow: 0, rod: 0, birdT: -99, t: 0 };
  const home = { pos: new THREE.Vector3(14, 11, 62), look: new THREE.Vector3(-6, 3, -60) };
  const near = { pos: new THREE.Vector3(2, 4.2, 8), look: new THREE.Vector3(-9, 1.4, -14) };
  const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3(), tip = new THREE.Vector3(), lineEnd = new THREE.Vector3();

  function act(key, t) {
    if (key === 'mountains') S.clear = 1;
    if (key === 'bird') S.birdT = t;
    if (key === 'boat') { S.pushT = t; }
    if (key === 'fish') { S.rod = 1; water.userData.ripple(lineEnd.x, lineEnd.z, 0.7, t); setTimeout(() => water.userData.ripple(lineEnd.x + 0.3, lineEnd.z, 0.9, S.t), 900); }
    if (key === 'snow') S.snow = 1;
    if (key === 'old') { water.userData.ripple(boat.position.x + 2, boat.position.z + 1, 0.5, t); }
  }

  function update(t, dt) {
    S.t = t;
    sky.uTime.value = t;
    S.clear = Math.max(0, S.clear - dt / 11);
    S.snow = Math.max(0, S.snow - dt / 12);
    S.rod = Math.max(0, S.rod - dt / 2.5);
    const wantPush = t - S.pushT < 13 ? 1 : 0;
    S.push += (wantPush - S.push) * (1 - Math.exp(-dt * 0.55));

    const clr = K.sstep(0, 1, S.clear);
    const fd = THREE.MathUtils.lerp(0.0011, 0.00045, clr);
    scene.fog.density = fd; sky.uFogDensity.value = fd;
    sky.uHaze.value = THREE.MathUtils.lerp(0.13, 0.05, clr);
    mists.forEach((m) => (m.userData.u.uAmt.value = 0.55 * (1 - 0.7 * clr)));

    const sn = K.sstep(0, 1, S.snow);
    snowNear.userData.u.uAmt.value = 1 + sn * 0.8;
    snowNear.userData.u.uFall.value = 1.0 + sn * 1.2;
    snowFar.userData.u.uAmt.value = 0.8 + sn * 0.9;
    snowFar.userData.u.uFall.value = 1.6 + sn * 1.6;
    const proj = (height * (window.devicePixelRatio > 1 ? Math.min(window.devicePixelRatio, 1.5) : 1)) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    snowNear.userData.u.uProj.value = proj; snowFar.userData.u.uProj.value = proj;

    // 镜头：极慢地漂，点「孤舟」就推近
    const k = K.sstep(0, 1, S.push);
    tmpP.lerpVectors(home.pos, near.pos, k);
    tmpL.lerpVectors(home.look, near.look, k);
    tmpP.x += Math.sin(t * 0.05) * 3; tmpP.y += Math.sin(t * 0.07) * 0.4;
    camera.position.copy(tmpP);
    camera.lookAt(tmpL);

    // 船、竿、线
    boat.position.y = Math.sin(t * 0.6) * 0.03 - 0.05;
    boat.rotation.z = Math.sin(t * 0.45) * 0.012;
    rodPivot.rotation.x = -1.05 + Math.sin(t * 0.8) * 0.01 + Math.sin(S.rod * Math.PI * 3) * 0.12 * S.rod;
    boat.updateMatrixWorld(true);
    rod.localToWorld(tip.set(0, 2.3, 0));
    lineEnd.copy(tip); lineEnd.y = 0; lineEnd.x += 0.2;
    const lp = line.geometry.attributes.position;
    lp.setXYZ(0, tip.x, tip.y, tip.z); lp.setXYZ(1, lineEnd.x, 0, lineEnd.z); lp.needsUpdate = true;

    // 鸟：从镜头左上飞向远山，越飞越小，消失在雪里
    const ba = t - S.birdT;
    if (ba >= 0 && ba < 9) {
      bird.visible = true;
      const u = ba / 9;
      bird.position.set(K.lerp(-30, -260, u), K.lerp(26, 120, u), K.lerp(20, -900, Math.pow(u, 0.8)));
      bird.lookAt(K.lerp(-30, -260, u + 0.01), K.lerp(26, 120, u + 0.01), K.lerp(20, -900, Math.pow(u + 0.01, 0.8)));
      bird.rotateY(-Math.PI / 2);
      const f = Math.sin(t * 9) * 0.7;
      wingL.rotation.x = f; wingR.rotation.x = -f;
      bird.scale.setScalar(2.2);
      bm.opacity = 1 - K.sstep(0.55, 1, u);
    } else bird.visible = false;
  }

  return {
    id: 'jiangxue', scene, camera, update, act,
    exposure: 0.86, bloom: { strength: 0.18, radius: 0.5, threshold: 1.2 },
    grade: { vig: 0.55, tint: [1.0, 1.0, 1.02] },
  };
}
