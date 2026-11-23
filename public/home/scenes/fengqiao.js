// 枫桥夜泊 · 张继 —— 坐在泊着的客船上：一弯将落的月，一座石拱桥连着水里的倒影成一个圆，
// 江边的枫树、几点渔火，远处寒山寺的塔。夜半的钟声从寺里一圈圈传到船上。
import * as THREE from 'three';
import * as K from '../kit.js';

export function build({ quality, width, height }) {
  const low = quality === 'low';
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 30000);
  const MOON_EL = 11, MOON_AZ = -70;
  const sky = K.skyUniforms({
    diskDir: K.dirFrom(MOON_EL, MOON_AZ).toArray(), diskCol: [1.0, 0.86, 0.66], diskBright: 1.25, diskSize: 0.04, phase: 0.42, maria: 0.4,
    glowCol: [0.75, 0.72, 0.68], glow: 0.55, glowWide: 0.03, glowHor: 0.05,
    zen: [0.003, 0.005, 0.014], mid: [0.010, 0.016, 0.032], hor: [0.028, 0.036, 0.055], hazeCol: [0.032, 0.040, 0.058], haze: 0.09,
    stars: 1.3, cloud: 0.18, cloudCol: [0.012, 0.016, 0.026], cloudLit: [0.18, 0.17, 0.16], cloudAlpha: 0.8, fogDensity: 0.0028,
  });
  scene.add(K.makeSky(sky));
  scene.fog = new THREE.FogExp2(new THREE.Color(0.032, 0.040, 0.058), 0.0028);

  // 河道与两岸（石驳岸），远处寒山寺所在的小山
  const half = (z) => 27 + 4 * Math.sin(z * 0.01);
  const h = (x, z) => {
    const d = Math.abs(x) - half(z);
    if (d < 0) return -2.5;
    let y = -2.5 + K.sstep(0, 2.2, d) * 4.2 + K.sstep(10, 80, d) * 1.5 + 0.4 * K.fbm(x * 0.05, z * 0.05, 2);
    y += K.sstep(-280, -620, z) * K.sstep(20, 120, d + (z < -350 ? 80 : 0)) * (26 + 30 * K.ridge(x * 0.004, z * 0.004, 4));
    y += K.sstep(120, 600, d) * 60 * K.ridge(x * 0.002 + 3, z * 0.002, 4);
    return y;
  };
  const STONE = new THREE.Color(0.11, 0.11, 0.115), GRASS = new THREE.Color(0.035, 0.045, 0.04), HILL = new THREE.Color(0.03, 0.035, 0.04);
  const terrain = K.makeHeightfield({
    W: 2400, D: 2600, cx: 0, cz: -700, nx: low ? 240 : 360, h,
    color: (c, x, y, z, ny) => {
      c.copy(ny < 0.55 ? STONE : GRASS);
      if (y > 6) c.lerp(HILL, K.sstep(6, 30, y));
    },
  });
  scene.add(terrain);

  // 水
  const wu = K.waterUniforms({ wave: 0.14, waveLen: 6, chop: 0.06, body: [0.004, 0.006, 0.009], shin: 6000, glitter: 0.35, distort: 0.03 });
  const water = K.makeWater(sky, wu, { mirror: !low, width: width * 0.5, height: height * 0.5 });
  scene.add(water);

  // 石拱桥：一个半圆的桥洞，和倒影合成满圆
  const stone = new THREE.MeshStandardMaterial({ color: '#57585a', roughness: 0.92 });
  const bridge = new THREE.Group();
  {
    const L = 36, top = 11.2, foot = 2.0, R = 8.6, cy = 0.2;
    const sh = new THREE.Shape();
    sh.moveTo(-L, -2.5);
    for (let i = 0; i <= 40; i++) { const x = -L + (2 * L * i) / 40; sh.lineTo(x, foot + (top - foot) * Math.pow(Math.cos((x / L) * Math.PI / 2), 1.3)); }
    sh.lineTo(L, -2.5);
    sh.lineTo(-L, -2.5);
    const hole = new THREE.Path();
    hole.moveTo(R, -2.5); hole.lineTo(R, cy);
    hole.absarc(0, cy, R, 0, Math.PI, false);
    hole.lineTo(-R, -2.5); hole.lineTo(R, -2.5);
    sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 7.5, bevelEnabled: false, curveSegments: 40 });
    g.translate(0, 0, -3.75);
    bridge.add(new THREE.Mesh(g, stone));
    // 栏板
    for (const zz of [-3.6, 3.6]) {
      const pts = [];
      for (let i = 0; i <= 40; i++) { const x = -L * 0.92 + (2 * L * 0.92 * i) / 40; pts.push(new THREE.Vector3(x, foot + (top - foot) * Math.pow(Math.cos((x / L) * Math.PI / 2), 1.3) + 0.55, zz)); }
      bridge.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.32, 4), stone));
    }
    // 拱圈上一道细细的券石边
    const arc = new THREE.Mesh(new THREE.TorusGeometry(R + 0.35, 0.35, 6, 40, Math.PI), new THREE.MeshStandardMaterial({ color: '#6a6b6c', roughness: 0.9 }));
    arc.position.set(0, cy, 3.8); bridge.add(arc);
  }
  bridge.position.set(0, 0, -95);
  scene.add(bridge);

  // 寒山寺：山上的一座塔和一段黄墙
  const temple = new THREE.Group();
  const tiles = new THREE.MeshStandardMaterial({ color: '#1a1c1f', roughness: 0.8, side: THREE.DoubleSide });
  const woodM = new THREE.MeshStandardMaterial({ color: '#2a1612', roughness: 0.9 });
  const winM = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffb46a', emissiveIntensity: 2.2 });
  const tW = [11, 9.4, 8, 6.8, 5.8];
  let yy = 0;
  tW.forEach((w, i) => {
    const hgt = i === 0 ? 7 : 5.2;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.5, w * 0.55, hgt, 8), woodM);
    body.position.y = yy + hgt / 2; temple.add(body);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 8;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.22, hgt * 0.45), winM);
      win.position.set(Math.sin(a) * w * 0.52, yy + hgt * 0.5, Math.cos(a) * w * 0.52);
      win.rotation.y = a; temple.add(win);
    }
    yy += hgt;
    const roof = new THREE.Mesh(K.ringRoof({ iw: w * 0.9, id: w * 0.9, ow: w * 1.75, od: w * 1.75, yTop: yy + 1.4, yBot: yy - 0.4, lift: 1.1 }), tiles);
    temple.add(roof);
    yy += 0.6;
  });
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.6, 6, 6), tiles); spire.position.y = yy + 3; temple.add(spire);
  const wallM = new THREE.MeshStandardMaterial({ color: '#7a5a22', roughness: 1 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(70, 5, 1.5), wallM); wall.position.set(-30, 2.5, 18); temple.add(wall);
  const TX = 70, TZ = -470;
  temple.position.set(TX, h(TX, TZ) - 0.5, TZ);
  temple.scale.setScalar(1.25);
  scene.add(temple);
  const templeGlow = K.glowSprite('#ffb066', 40, 0.25); templeGlow.position.set(TX, temple.position.y + 18, TZ); scene.add(templeGlow);

  // 枫树：深红的树冠
  const timeU = sky.uTime, swayU = { value: 0.8 };
  const r = K.rng(42);
  const mapleGeo = [0, 1, 2].map((i) => K.treeGeometry({ seed: 70 + i, H: 4.5, CR: 3.6, blobs: 13, br: [1.2, 2.3], squash: 0.85, c1: '#2a0606', c2: '#7a1d0f', detail: 1 }));
  const mapleItems = [[], [], []];
  for (let i = 0; i < (low ? 50 : 90); i++) {
    const side = r() < 0.5 ? -1 : 1;
    const z = 40 - r() * 380;
    const x = side * (half(z) + 4 + r() * 40);
    const y = h(x, z);
    if (Math.abs(z + 95) < 14 && Math.abs(x) < 50) continue;
    mapleItems[i % 3].push([x, y - 0.3, z, 0.9 + r() * 0.8, r() * 6]);
  }
  // 左前方一株大的，压住画面的一角
  mapleItems[0].push([-33, h(-33, 18) - 0.3, 18, 2.1, 0.4, 0.12]);
  mapleItems[1].push([31, h(31, -20) - 0.3, -20, 1.7, 2.0, -0.1]);
  const mapleMat = K.swayMaterial(timeU, swayU);
  mapleGeo.forEach((g, i) => scene.add(K.instanceTrees(g, mapleMat, mapleItems[i])));

  // 岸上几户人家：白墙黑瓦，有的窗还亮着
  const wallW = new THREE.MeshStandardMaterial({ color: '#8f8c85', roughness: 1 });
  const roofD = new THREE.MeshStandardMaterial({ color: '#16181a', roughness: 0.8 });
  const homeWin = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffaa5c', emissiveIntensity: 1.8 });
  [[-45, -150, 1], [-52, -60, 0], [46, -170, 1], [55, -250, 0], [-48, -260, 1], [40, -130, 0]].forEach(([x, z, lit], i) => {
    const g = new THREE.Group();
    const wb = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 7), wallW); wb.position.y = 2.5; g.add(wb);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 6.2, 3, 4, 1), roofD); roof.rotation.y = Math.PI / 4; roof.scale.set(1.25, 1, 0.85); roof.position.y = 6.4; g.add(roof);
    if (lit) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.4), homeWin); w.position.set(0, 2.8, 3.55 * (x < 0 ? 1 : 1)); g.add(w); }
    g.position.set(x, h(x, z) - 0.2, z);
    g.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(g);
  });

  // 渔火：三条小渔船，船头一盆火
  const fires = [];
  const hullM = new THREE.MeshStandardMaterial({ color: '#141210', roughness: 0.9, side: THREE.DoubleSide });
  [[-15, -42, 0.3], [13, -165, -0.4], [-9, -250, 0.2]].forEach(([x, z, ry], i) => {
    const b = new THREE.Group();
    b.add(new THREE.Mesh(K.hullGeometry(5, 1.3, 0.55), hullM));
    const f = K.glowSprite('#ff7a2a', 2.6, 0.9); f.position.set(-2.1, 1.5, 0); b.add(f);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff9a40', emissiveIntensity: 2.5 })); core.position.copy(f.position); b.add(core);
    const pl = new THREE.PointLight('#ff8a3a', 16, 30, 2); pl.position.copy(f.position).add(new THREE.Vector3(0, 0.5, 0)); b.add(pl);
    b.position.set(x, -0.05, z); b.rotation.y = ry;
    scene.add(b);
    fires.push({ b, f, pl, core, ph: i * 1.7 });
  });

  // 自己坐的这条客船：只看得见船头
  const bow = new THREE.Mesh(K.hullGeometry(14, 3.4, 1.1), new THREE.MeshStandardMaterial({ color: '#16120f', roughness: 0.85, side: THREE.DoubleSide }));
  bow.rotation.y = Math.PI / 2; bow.position.set(1, -0.3, 33);
  scene.add(bow);
  const bowLamp = K.glowSprite('#ffb36a', 1.2, 0.7); bowLamp.position.set(-1.6, 3.4, 28.5); scene.add(bowLamp);
  const bowPL = new THREE.PointLight('#ffa45a', 14, 12, 2); bowPL.position.copy(bowLamp.position); scene.add(bowPL);

  // 乌鸦：栖在右边枫树上，点「乌啼」就飞起来掠过月亮
  const crows = makeCrows(); scene.add(crows.group);

  // 霜：空气里细碎发亮的霜粒
  const frost = K.makeWeather({ count: low ? 1800 : 4200, box: [90, 30, 90], size: 0.05, color: [0.75, 0.82, 0.95], fall: 0.06, drift: 0.5, uniforms: sky, additive: true, twinkle: 1, opacity: 0.5 });
  scene.add(frost);
  // 红叶
  const leaves = K.makeWeather({ count: low ? 200 : 450, box: [50, 16, 50], size: 0.16, color: [0.45, 0.07, 0.03], fall: 0.8, drift: 1.2, uniforms: sky, opacity: 0 });
  scene.add(leaves);

  // 钟声：一层层光的波纹从寺里荡开，越过水面，扫过船头
  const ringU = { uA: { value: 0 } };
  const ring = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: ringU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }',
    fragmentShader: `uniform float uA; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = normalize(cameraPosition - vW); float rim = pow(1.0 - abs(dot(normalize(vN), V)), 4.0);
        float low = smoothstep(60.0, 0.0, vW.y);
        gl_FragColor = vec4(vec3(1.0, 0.76, 0.46) * rim * uA * (0.35 + 0.65*low), 1.0); }`,
  }));
  ring.position.set(TX, 0, TZ);
  ring.visible = false;
  scene.add(ring);
  const ring2 = ring.clone(); ring2.material = ring.material.clone(); ring2.material.uniforms = { uA: { value: 0 } }; scene.add(ring2);

  for (let i = 0; i < (low ? 6 : 10); i++) scene.add(K.makeMistBand(sky, { x: (r() - 0.5) * 120, y: -1.5, z: -60 - r() * 600, w: 160 + r() * 200, h: 8 + r() * 10, seed: r() * 30, color: [1.6, 1.6, 1.7], amt: 0.55 }));

  const { dl, hl } = K.addLights(scene, { color: 0xb8c4d8, intensity: 0.9, hemiSky: 0x2a3a5e, hemiGround: 0x06080a, hemi: 0.7 });

  const S = { moon: 0, frost: 0, maple: 0, fire: 0, temple: 0, bellT: -99, crowT: -99, autoBell: 14 };
  const camP = new THREE.Vector3(2, 2.6, 30), camL = new THREE.Vector3(-2, 8, -100);
  const md = new THREE.Vector3();

  function act(key, t) {
    if (key === 'moon') S.moon = 1;
    if (key === 'crows') S.crowT = t;
    if (key === 'frost') S.frost = 1;
    if (key === 'maple') S.maple = 1;
    if (key === 'fire') S.fire = 1;
    if (key === 'temple') S.temple = 1;
    if (key === 'bell') S.bellT = t;
  }

  function update(t, dt) {
    sky.uTime.value = t;
    for (const k of ['moon', 'frost', 'maple', 'fire', 'temple']) S[k] = Math.max(0, S[k] - dt / 10);
    const mk = K.sstep(0, 0.4, S.moon) * K.sstep(0, 1, S.moon);
    md.copy(K.dirFrom(MOON_EL - 4 * mk, MOON_AZ));
    sky.uDiskDir.value.copy(md);
    dl.position.copy(md).multiplyScalar(500);
    wu.uSpecCol.value.setRGB(1.0, 0.88, 0.7).multiplyScalar(0.9);
    frost.userData.u.uAmt.value = 0.5 + 1.2 * K.sstep(0, 1, S.frost);
    const proj = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    frost.userData.u.uProj.value = proj; leaves.userData.u.uProj.value = proj;
    leaves.userData.u.uAmt.value = K.sstep(0, 0.3, S.maple) * 0.9;
    swayU.value = 0.8 + 1.8 * K.sstep(0, 1, S.maple);
    const fk = K.sstep(0, 1, S.fire);
    fires.forEach((F, i) => {
      const fl = 0.85 + 0.15 * Math.sin(t * 9 + F.ph) * Math.sin(t * 5.3 + F.ph * 2);
      const k = fl * (1 + 1.2 * fk);
      F.f.material.color.copy(F.f.userData.base).multiplyScalar(k);
      F.pl.intensity = 16 * k;
      F.b.position.y = -0.05 + Math.sin(t * 0.7 + F.ph) * 0.05;
      F.b.updateMatrixWorld();
      const wp = F.f.getWorldPosition(new THREE.Vector3());
      wu.uLights.value[i].set(wp.x, wp.y, wp.z, 0.45 * k);
      wu.uLightCol.value[i].setRGB(1.0, 0.5, 0.18);
    });
    wu.uLights.value[3].set(bowLamp.position.x, bowLamp.position.y, bowLamp.position.z, 0.5);
    wu.uLightCol.value[3].setRGB(1.0, 0.62, 0.3);

    // 钟：自己每隔一阵也会响
    const ba = t - S.bellT;
    const tk = K.sstep(0, 1, S.temple) + (ba >= 0 && ba < 6 ? Math.exp(-ba * 0.8) : 0);
    winM.emissiveIntensity = 2.2 * (1 + 1.5 * tk);
    templeGlow.material.color.copy(templeGlow.userData.base).multiplyScalar(1 + 3 * tk);
    if (ba >= 0 && ba < 7) {
      [ring, ring2].forEach((m, i) => {
        const a = ba - i * 0.9;
        m.visible = a > 0;
        const rad = Math.max(1, a * 105);
        m.scale.set(rad, rad * 0.35, rad);
        m.material.uniforms.uA.value = 0.55 * (1 - K.sstep(2.5, 5.8, a)) * K.sstep(0, 0.3, a);
      });
      if (!S.rippled && ba > 4.4) { S.rippled = true; for (let k = 0; k < 3; k++) water.userData.ripple(-3 + k * 3, 18 - k * 4, 0.5, t + k * 0.2); }
    } else { ring.visible = false; ring2.visible = false; S.rippled = false; }

    camera.position.copy(camP);
    camera.position.y += Math.sin(t * 0.8) * 0.06;
    camera.position.x += Math.sin(t * 0.05) * 1.2;
    camera.lookAt(camL);
    camera.rotateZ(Math.sin(t * 0.6) * 0.004);
    bow.position.y = -0.3 + Math.sin(t * 0.8) * 0.06;

    crows.update(t, t - S.crowT, md, camera);
  }

  return { id: 'fengqiao', scene, camera, update, act, exposure: 1.15, bloom: { strength: 0.5, radius: 0.6, threshold: 1.0 }, grade: { vig: 0.85, tint: [1.0, 0.98, 1.03] } };
}

function makeCrows() {
  const P = [];
  const tri = (a, b, c) => P.push(...a, ...b, ...c);
  tri([0.6, 0.05, 0], [-0.5, 0.05, 0.12], [-0.5, 0.05, -0.12]); tri([0.6, 0, 0], [-0.5, -0.06, -0.1], [-0.5, -0.06, 0.1]);
  tri([-0.4, 0, 0], [-0.9, 0, 0.2], [-0.9, 0, -0.2]);
  const bodyG = new THREE.BufferGeometry(); bodyG.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const W = [];
  W.push(0.2, 0, 0.05, -0.25, 0, 0.05, -0.15, 0, 1.0);
  const wingG = new THREE.BufferGeometry(); wingG.setAttribute('position', new THREE.Float32BufferAttribute(W, 3));
  const mat = new THREE.MeshBasicMaterial({ color: '#050506', side: THREE.DoubleSide, fog: false });
  const group = new THREE.Group();
  const birds = [];
  const perch = [[33, 9.5, -20], [35, 10.2, -22], [30.5, 9, -18.5], [36.5, 8.6, -19], [32, 10.8, -23]];
  perch.forEach((p, i) => {
    const b = new THREE.Group();
    b.add(new THREE.Mesh(bodyG, mat));
    const wl = new THREE.Mesh(wingG, mat), wr = new THREE.Mesh(wingG, mat); wr.scale.z = -1;
    b.add(wl, wr);
    b.userData = { perch: new THREE.Vector3(...p), wl, wr, ph: i * 0.9, d: i * 0.25 };
    b.scale.setScalar(0.9);
    group.add(b); birds.push(b);
  });
  const tmp = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return {
    group,
    update(t, age, moonDir, cam) {
      birds.forEach((b) => {
        const a = age - b.userData.d;
        if (a < 0 || a > 9) {
          // 落在枝头：偶尔动一动
          b.position.copy(b.userData.perch);
          b.rotation.set(0, 2.4 + Math.sin(t * 0.3 + b.userData.ph) * 0.2, 0);
          b.userData.wl.rotation.x = -1.2; b.userData.wr.rotation.x = 1.2;
          b.visible = a > 9 ? false : true;
          if (a > 9 && a < 40) b.visible = false;
          if (a >= 40 || age < 0) b.visible = true;
          return;
        }
        b.visible = true;
        const u = a / 9;
        side.crossVectors(moonDir, up).normalize();
        tmp.copy(cam.position).addScaledVector(moonDir, 60 + u * 140).addScaledVector(side, (0.6 - u * 1.4) * 60).addScaledVector(up, 4 + u * 10);
        b.position.lerpVectors(b.userData.perch, tmp, K.sstep(0, 0.25, u));
        b.lookAt(tmp.clone().addScaledVector(side, -10));
        b.rotateY(-Math.PI / 2);
        const f = Math.sin(t * 11 + b.userData.ph) * 0.9;
        b.userData.wl.rotation.x = f; b.userData.wr.rotation.x = -f;
        b.scale.setScalar(0.9 + u * 1.5);
      });
    },
  };
}
