// 使至塞上 · 王维 —— 黄昏的大漠：一道直上的孤烟，一条长河，河的尽头是又大又圆的落日。
import * as THREE from 'three';
import * as K from '../kit.js';

export function build({ quality, width, height }) {
  const low = quality === 'low';
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 30000);

  const SUN_EL = 3.0;
  const sky = K.skyUniforms({
    diskDir: K.dirFrom(SUN_EL, -90).toArray(), diskCol: [1.0, 0.34, 0.08], diskBright: 1.15, diskSize: 0.05,
    glowCol: [1.0, 0.42, 0.15], glow: 0.7, glowWide: 0.12, glowHor: 0.3,
    zen: [0.045, 0.055, 0.12], mid: [0.32, 0.19, 0.17], hor: [1.15, 0.55, 0.22], hazeCol: [0.78, 0.42, 0.20], haze: 0.045,
    cloud: 0.38, cloudStretch: 4.5, cloudScale: 0.5, cloudCol: [0.20, 0.11, 0.11], cloudLit: [1.25, 0.52, 0.26], cloudAlpha: 0.75,
    fogDensity: 0.00026,
  });
  scene.add(K.makeSky(sky));
  scene.fog = new THREE.FogExp2(new THREE.Color(0.78, 0.42, 0.20), 0.00026);

  // 长河：近处弯曲，越远越直，直直伸向落日
  const rc = (z) => (230 * Math.sin(z * 0.0019 + 0.5) + 70 * Math.sin(z * 0.0055 + 1.2)) * K.sstep(-4200, -300, z) + 30;
  const rw = (z) => K.lerp(55, 85, K.sstep(0, -3000, z));
  const dune = (x, z) => {
    // 新月形沙丘：沿风向的不对称脊
    const a = x * 0.82 + z * 0.57, b = -x * 0.57 + z * 0.82;
    const w1 = 1 - Math.abs(Math.sin(a * 0.011 + 1.6 * K.fbm(x * 0.0014, z * 0.0014, 2)));
    const w2 = 1 - Math.abs(Math.sin(a * 0.035 + b * 0.008 + 2.0 * K.fbm(x * 0.004, z * 0.004, 2)));
    return 28 * Math.pow(w1, 2.2) * (0.6 + 0.4 * K.fbm(b * 0.002, a * 0.002, 2)) + 6 * Math.pow(w2, 2.5) + 10 * K.fbm(x * 0.0007, z * 0.0007, 3);
  };
  const h = (x, z) => {
    const d = Math.abs(x - rc(z)) - rw(z);
    const y = 4 + dune(x, z);
    if (d < 0) return -2.2 + d * 0.02;
    return K.lerp(-1.2, y, K.sstep(0, 70, d));
  };
  const SAND = new THREE.Color(0.60, 0.43, 0.27), SAND2 = new THREE.Color(0.48, 0.33, 0.20), WET = new THREE.Color(0.22, 0.15, 0.10);
  const terrain = K.makeHeightfield({
    W: 9000, D: 8200, cx: 0, cz: -3300, nx: low ? 260 : 420, h,
    color: (c, x, y, z, ny) => {
      const n = K.fbm(x * 0.01, z * 0.01, 2);
      c.copy(SAND).lerp(SAND2, K.clamp(0.5 + n * 0.8 - y * 0.004, 0, 1));
      if (y < 1.5) c.lerp(WET, K.sstep(1.5, -1, y));
    },
  });
  scene.add(terrain);

  // 河
  const wu = K.waterUniforms({ wave: 0.45, waveLen: 14, chop: 0.08, body: [0.025, 0.017, 0.012], shin: 2600, glitter: 1.0, distort: 0.03 });
  const water = K.makeWater(sky, wu, { mirror: !low, width: width * 0.5, height: height * 0.5 });
  scene.add(water);

  // 烽燧
  const tx = -420, tz = -760;
  const ty = h(tx, tz);
  const earth = new THREE.MeshStandardMaterial({ color: '#5a3d26', roughness: 1 });
  const tower = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 7.4, 15, 4, 1), earth);
  body.rotation.y = Math.PI / 4; body.position.y = 7.5; tower.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.6, 7.6), earth); top.position.y = 15.6; tower.add(top);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(26, 3.2, 1.6), earth); wall.position.set(-14, 1.6, 6); wall.rotation.y = 0.3; tower.add(wall);
  tower.position.set(tx, ty - 0.6, tz);
  scene.add(tower);

  // 孤烟：一道笔直的烟柱，越往上越散
  const smokeU = { ...sky, uAmt: { value: 1 }, uRise: { value: 1 } };
  const smoke = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 60), new THREE.ShaderMaterial({
    uniforms: smokeU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uAmt; uniform float uRise; uniform vec3 uDiskDir; uniform vec3 uGlowCol; uniform vec3 uHazeCol;
      varying vec2 vUv; varying vec3 vW;
      ${K.NOISE}
      void main(){
        float y = vUv.y;
        float top = 0.55 + 0.45*uRise;
        float w = 0.05 + 0.42*pow(y, 1.4);
        float x = (vUv.x - 0.5) / w;
        float n = fbm(vec2(vUv.x*6.0, y*9.0 - uTime*0.35)) ;
        float n2 = fbm(vec2(vUv.x*14.0 + 3.0, y*22.0 - uTime*0.6));
        float core = exp(-x*x*2.2);
        float a = core * (0.55 + 0.75*n) * (0.8 + 0.3*n2);
        a *= smoothstep(0.0, 0.02, y) * smoothstep(top, top*0.55, y) * uAmt;
        vec3 c = mix(vec3(0.07, 0.065, 0.07), vec3(0.32, 0.22, 0.18), y);
        c += uGlowCol * 0.35 * smoothstep(-0.2, 1.0, vUv.x - 0.5 + 0.3) * (0.3 + 0.7*y);
        c = mix(c, uHazeCol*0.9, smoothstep(0.4, 1.0, y)*0.5);
        gl_FragColor = vec4(c, clamp(a, 0.0, 1.0)*0.92);
      }`,
  }));
  smoke.scale.set(110, 520, 1);
  smoke.position.set(tx, ty + 15 + 260, tz);
  smoke.renderOrder = 3;
  smoke.onBeforeRender = (r, s, cam) => { smoke.rotation.y = Math.atan2(cam.position.x - smoke.position.x, cam.position.z - smoke.position.z); smoke.updateMatrixWorld(); };
  scene.add(smoke);
  const ember = K.glowSprite('#ff7a30', 10, 1.4); ember.position.set(tx, ty + 17, tz); scene.add(ember);

  // 归雁
  const geese = makeGeese();
  scene.add(geese.group);

  // 征蓬：几团干蓬草在沙丘上被风推着滚
  const tumble = new THREE.Group();
  const tmat = new THREE.MeshBasicMaterial({ color: '#2a1a10', wireframe: true, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7 + i * 0.15, 1), tmat); m.userData.o = i * 7; tumble.add(m); }
  tumble.visible = false;
  scene.add(tumble);

  // 风沙
  const sand = K.makeWeather({ count: low ? 1500 : 3500, box: [160, 18, 160], size: 0.06, color: [0.95, 0.65, 0.38], fall: 0.05, drift: 0.3, uniforms: sky, opacity: 0.0 });
  sand.userData.u.uWind.value.set(9, -2);
  scene.add(sand);

  // 远处的低雾带
  const r = K.rng(7);
  for (let i = 0; i < (low ? 5 : 9); i++) scene.add(K.makeMistBand(sky, { x: (r() - 0.5) * 3000, y: 0, z: -1500 - r() * 2500, w: 900 + r() * 900, h: 40 + r() * 40, seed: r() * 40, color: [1.05, 0.95, 0.9], amt: 0.45 }));

  const { dl, hl } = K.addLights(scene, { color: 0xff9a5a, intensity: 2.4, hemiSky: 0x4a3c5c, hemiGround: 0x3a2414, hemi: 0.75 });

  const S = { wind: 0, smoke: 0, river: 0, sun: 0, geeseT: -99, tumbleT: -99 };
  const camP = new THREE.Vector3(60, 78, 260), camL = new THREE.Vector3(10, 70, -1000);
  const sunDir = new THREE.Vector3();

  function act(key, t) {
    if (key === 'wind') S.wind = 1;
    if (key === 'smoke') S.smoke = 1;
    if (key === 'river') S.river = 1;
    if (key === 'sun') S.sun = 1;
    if (key === 'geese') S.geeseT = t;
    if (key === 'tumble') S.tumbleT = t;
  }

  function update(t, dt) {
    sky.uTime.value = t;
    S.wind = Math.max(0, S.wind - dt / 9);
    S.smoke = Math.max(0, S.smoke - dt / 14);
    S.river = Math.max(0, S.river - dt / 8);
    S.sun = Math.max(0, S.sun - dt / 16);
    const sunK = K.sstep(0, 1, Math.min(1, S.sun * 1.6)) * K.sstep(0, 0.35, S.sun);
    const el = SUN_EL - 1.6 * sunK;
    sunDir.copy(K.dirFrom(el, -90));
    sky.uDiskDir.value.copy(sunDir);
    sky.uGlow.value = 1 + 0.5 * sunK;
    sky.uDiskCol.value.setRGB(1.0, 0.34 - 0.08 * sunK, 0.08);
    wu.uSpecCol.value.setRGB(1.0, 0.45, 0.16).multiplyScalar(1.6);
    wu.uGlitter.value = 1 + 1.6 * K.sstep(0, 1, S.river);
    dl.position.copy(sunDir).multiplyScalar(1000);
    smokeU.uRise.value = 0.75 + 0.25 * K.sstep(0, 1, S.smoke);
    smokeU.uAmt.value = 0.85 + 0.35 * K.sstep(0, 1, S.smoke);
    smoke.scale.y = 520 * (0.8 + 0.4 * K.sstep(0, 1, S.smoke));
    smoke.position.y = ty + 15 + smoke.scale.y * 0.5;
    const w = K.sstep(0, 1, S.wind);
    sand.userData.u.uAmt.value = 0.15 + 0.85 * w;
    sand.userData.u.uProj.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));

    camera.position.copy(camP);
    camera.position.x += Math.sin(t * 0.04) * 6;
    camera.position.y += Math.sin(t * 0.06) * 0.8;
    camera.lookAt(camL);

    geese.update(t, t - S.geeseT, camera, sunDir);

    const ta = t - S.tumbleT;
    if (ta >= 0 && ta < 10) {
      tumble.visible = true;
      tumble.children.forEach((m, i) => {
        const u = ta / 10;
        const x = K.lerp(-120, 160, u) + i * 9 - m.userData.o;
        const z = 40 - i * 14;
        m.position.set(x, h(x, z) + 0.8 + Math.abs(Math.sin(ta * 3 + i)) * 1.2, z);
        m.rotation.z = -ta * 4; m.rotation.x = ta * 1.3;
      });
      tmat.opacity = 0.85 * (1 - K.sstep(0.8, 1, ta / 10));
    } else tumble.visible = false;
  }

  return { id: 'saishang', scene, camera, update, act, exposure: 0.95, bloom: { strength: 0.55, radius: 0.6, threshold: 0.95 }, grade: { vig: 0.8, tint: [1.02, 1.0, 0.97] } };
}

function makeGeese() {
  const P = [];
  const tri = (a, b, c) => P.push(...a, ...b, ...c);
  tri([1, 0, 0], [0, 0.1, 0.12], [0, 0.1, -0.12]); tri([1, 0, 0], [0, -0.08, -0.1], [0, -0.08, 0.1]);
  tri([-0.9, 0, 0], [0, 0.1, 0.12], [0, 0.1, -0.12]);
  for (const s of [1, -1]) { tri([0.3, 0, 0.1 * s], [-0.3, 0, 0.1 * s], [-0.4, 0, 1.9 * s]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({ color: '#160d0a', side: THREE.DoubleSide, fog: false, transparent: true });
  const group = new THREE.Group();
  const birds = [];
  for (let i = 0; i < 9; i++) {
    const row = Math.ceil(i / 2), side = i === 0 ? 0 : i % 2 ? 1 : -1;
    const m = new THREE.Mesh(g, mat);
    m.userData.off = new THREE.Vector3(-row * 3.4, row * 0.3, side * row * 3.6);
    m.userData.ph = i * 0.7;
    group.add(m); birds.push(m);
  }
  group.visible = false;
  const side = new THREE.Vector3(), c = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return {
    group,
    update(t, age, cam, sunDir) {
      if (age < 0 || age > 16) { group.visible = false; return; }
      group.visible = true;
      const k = age / 16;
      side.crossVectors(sunDir, up).normalize();
      c.copy(cam.position).addScaledVector(sunDir, 520).addScaledVector(side, (0.5 - k) * 700).addScaledVector(up, 14 + k * 30);
      group.position.copy(c);
      group.lookAt(c.clone().addScaledVector(side, -1));
      group.rotateY(-Math.PI / 2);
      group.scale.setScalar(3.2);
      mat.opacity = K.sstep(0, 0.08, k) * (1 - K.sstep(0.9, 1, k));
      birds.forEach((b) => { b.position.copy(b.userData.off); b.scale.y = 1; b.rotation.x = Math.sin(t * 4.5 + b.userData.ph) * 0.5; });
    },
  };
}
