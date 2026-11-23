// 春江花月夜 · 张若虚 —— 江口连海，月亮刚从海上升起；点「春江」，岸上的花瓣随风落进潮水。
// 这是首页的一幕；完整的九章一夜在 /chunjiang/。
import * as THREE from 'three';
import * as K from '../kit.js';

export function build({ quality, width, height }) {
  const low = quality === 'low';
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 30000);
  const EL = 4.5, AZ = -84;
  const sky = K.skyUniforms({
    diskDir: K.dirFrom(EL, AZ).toArray(), diskCol: [1.0, 0.66, 0.40], diskBright: 1.1, diskSize: 0.046, maria: 1,
    glowCol: [1.0, 0.70, 0.46], glow: 0.9, glowWide: 0.03, glowHor: 0.06,
    zen: [0.0018, 0.0042, 0.013], mid: [0.010, 0.022, 0.040], hor: [0.030, 0.050, 0.072], hazeCol: [0.034, 0.052, 0.074], haze: 0.05,
    stars: 1, cloud: 0.2, cloudCol: [0.02, 0.03, 0.045], cloudLit: [0.5, 0.36, 0.26], cloudAlpha: 0.85, fogDensity: 0.00042,
  });
  scene.add(K.makeSky(sky));
  scene.fog = new THREE.FogExp2(new THREE.Color(0.034, 0.052, 0.074), 0.00042);

  // 左岸：一道低低的岬角，远远伸进海里
  const h = (x, z) => {
    const edge = -260 - 0.35 * (z + 200) + 40 * Math.sin(z * 0.004);
    const d = edge - x; // 左边是陆
    if (d < 0) return -6;
    return -1.0 + K.sstep(0, 30, d) * 2.2 + K.sstep(20, 400, d) * (30 + 70 * K.ridge(x * 0.003, z * 0.003, 4)) + 0.6 * K.fbm(x * 0.03, z * 0.03, 2);
  };
  const terrain = K.makeHeightfield({
    W: 3600, D: 4200, cx: -1400, cz: -1400, nx: low ? 200 : 300, h,
    color: (c, x, y) => { c.setRGB(0.03, 0.04, 0.035); if (y < 0.6) c.setRGB(0.30, 0.29, 0.26); },
  });
  scene.add(terrain);
  const r = K.rng(5);
  const tg = K.treeGeometry({ seed: 9, H: 4, CR: 3.4, blobs: 11, c1: '#111a16', c2: '#22302a', detail: 0 });
  const items = [];
  for (let i = 0; i < (low ? 150 : 320); i++) {
    const z = 100 - r() * 2000, x = -300 - 0.35 * (z + 200) - 20 - r() * 260;
    const y = h(x, z); if (y < 0.8 || y > 60) continue;
    items.push([x, y - 0.2, z, 0.8 + r() * 0.8, r() * 6]);
  }
  const timeU = sky.uTime, swayU = { value: 0.6 };
  scene.add(K.instanceTrees(tg, K.swayMaterial(timeU, swayU), items));

  // 海
  const wu = K.waterUniforms({ wave: 1.0, waveLen: 26, chop: 0.1, body: [0.0025, 0.009, 0.012], shin: 5200, glitter: 1, distort: 0.045 });
  const water = K.makeWater(sky, wu, { mirror: !low, width: width * 0.5, height: height * 0.5 });
  scene.add(water);


  // 落花：从枝头飘向海面
  const petals = K.makeWeather({ count: low ? 300 : 700, box: [40, 16, 40], size: 0.08, color: [0.62, 0.50, 0.53], fall: 0.5, drift: 1.2, uniforms: sky, opacity: 0.0 });
  scene.add(petals);

  const { dl } = K.addLights(scene, { color: 0xffc89a, intensity: 1.2, hemiSky: 0x24324e, hemiGround: 0x05080a, hemi: 0.5 });

  const S = { tide: 0, moon: 0, glitter: 0, petals: 0 };
  const camP = new THREE.Vector3(0, 4.6, 0), camL = new THREE.Vector3(80, 100, -1800);
  const md = new THREE.Vector3();

  function act(key) { if (key in S) S[key] = 1; }

  function update(t, dt) {
    sky.uTime.value = t;
    for (const k of Object.keys(S)) S[k] = Math.max(0, S[k] - dt / 11);
    const mk = K.sstep(0, 0.3, S.moon) * K.sstep(0, 1, S.moon);
    md.copy(K.dirFrom(EL + 2.5 * mk, AZ));
    sky.uDiskDir.value.copy(md);
    sky.uDiskBright.value = 1.1 + 0.35 * mk;
    sky.uGlow.value = 0.9 + 0.5 * mk;
    dl.position.copy(md).multiplyScalar(800);
    wu.uSpecCol.value.setRGB(1.0, 0.72, 0.46).multiplyScalar(1.0 + 0.4 * mk);
    wu.uWave.value = 1.0 + 1.1 * K.sstep(0, 1, S.tide);
    wu.uGlitter.value = 1 + 1.5 * K.sstep(0, 1, S.glitter);
    petals.userData.u.uAmt.value = 0.9 * K.sstep(0, 0.4, S.petals);
    const proj = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    petals.userData.u.uProj.value = proj;
    // 潮：整片海面缓缓起伏
    const swell = Math.sin(t * 0.35) * (0.25 + 0.6 * K.sstep(0, 1, S.tide));
    camera.position.copy(camP);
    camera.position.y += swell;
    camera.lookAt(camL);
  }

  return { id: 'chunjiang', scene, camera, update, act, exposure: 1.0, bloom: { strength: 0.42, radius: 0.55, threshold: 1.0 }, grade: { vig: 0.8, tint: [1, 1, 1] } };
}
