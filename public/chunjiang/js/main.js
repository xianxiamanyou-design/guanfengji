// 春江花月夜 —— 一夜，从月升到月落。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { makeSky, skyUniforms } from './sky.js';
import { makeWater, waterUniforms, ripple } from './water.js';
import { makeTerrain, makeFarRidges, heightAt, LM } from './terrain.js';
import { makeFlora, floraUniforms, setSkyRef } from './flora.js';
import { makeTower, makeBoat, structUniforms } from './structures.js';
import { makeGeese, updateGeese, makeFish, updateFish, creatureUniforms } from './creatures.js';
import { makeFogBanks, updateFogBanks, fogUniforms } from './fog.js';
import { sampleTimeline, moonDirection, N_CH } from './timeline.js';
import { NightAudio } from './audio.js';
import { UI } from './ui.js';
import { smoothstep, mulberry } from './noise.js';

const qs = new URLSearchParams(location.search);
const SHOT = qs.has('shot');
const coarse = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const QUALITY = qs.get('q') || (coarse ? 'low' : 'med');
const AUTO_SEC = 18; // 自动游走：每章多少秒

const canvas = document.getElementById('stage');
const loadfill = document.getElementById('loadfill');
const enterBtn = document.getElementById('enter');
const step = (p) => { loadfill.style.width = Math.round(p * 100) + '%'; return new Promise((r) => requestAnimationFrame(() => r())); };

let renderer, scene, camera, composer, bloom, grade;
let sky, water, flora, tower, boat, geese, fish, fogBanks, ridges, moonLight, hemi;
let ui, audio;
let dpr;

const state = {
  u: qs.has('u') ? parseFloat(qs.get('u')) : 0,
  target: qs.has('u') ? parseFloat(qs.get('u')) : 0,
  auto: !SHOT,
  entered: false,
  finaleShown: false,
  time: qs.has('t') ? parseFloat(qs.get('t')) : 8,
  px: 0, py: 0, spx: 0, spy: 0,
};

const tl = {};
const moonDir = new THREE.Vector3();
const C = {
  silver: new THREE.Color(0.86, 0.92, 1.0),
  warm: new THREE.Color(1.0, 0.50, 0.22),
  moon: new THREE.Color(),
  horizonBase: new THREE.Color(0.020, 0.040, 0.066),
  zenithBase: new THREE.Color(0.0018, 0.0042, 0.013),
  seaFog: new THREE.Color(0.06, 0.075, 0.09),
  tmp: new THREE.Color(),
};

async function init() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: SHOT, stencil: false });
  dpr = Math.min(window.devicePixelRatio || 1, QUALITY === 'high' ? 2 : QUALITY === 'med' ? 1.5 : 1);
  if (qs.has('dpr')) dpr = parseFloat(qs.get('dpr'));
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0a1016, 0.0004);
  camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.4, 40000);
  await step(0.08);

  sky = makeSky(); scene.add(sky);
  scene.add(makeTerrain(QUALITY));
  ridges = makeFarRidges(); scene.add(ridges);
  await step(0.25);

  water = makeWater(QUALITY, innerWidth * dpr, innerHeight * dpr);
  scene.add(water);
  if (QUALITY === 'low') waterUniforms.uGlitter.value = 0.55;
  await step(0.35);

  setSkyRef(skyUniforms);
  flora = makeFlora(QUALITY); scene.add(flora);
  await step(0.6);

  tower = makeTower(); scene.add(tower);
  boat = makeBoat(); scene.add(boat);
  geese = makeGeese(); scene.add(geese);
  fish = makeFish(); scene.add(fish);
  fogBanks = makeFogBanks(QUALITY); scene.add(fogBanks);

  moonLight = new THREE.DirectionalLight(0xffffff, 2);
  scene.add(moonLight, moonLight.target);
  hemi = new THREE.HemisphereLight(0x2a3a5a, 0x05080a, 0.8);
  scene.add(hemi);
  await step(0.72);

  // 后期：泛光 → 调色/暗角/颗粒 → 色调映射
  composer = new EffectComposer(renderer);
  composer.setPixelRatio(dpr);
  composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bscale = QUALITY === 'low' ? 0.5 : 1;
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth * bscale, innerHeight * bscale), 0.42, 0.55, 0.92);
  composer.addPass(bloom);
  grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: innerWidth / innerHeight }, uVig: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform float uTime; uniform float uAspect; uniform float uVig;
      varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
        // 边缘一点点色散
        float r2 = dot(d,d);
        vec2 off = d * 0.0016 * r2;
        vec3 c;
        c.r = texture2D(tDiffuse, vUv + off).r;
        c.g = texture2D(tDiffuse, vUv).g;
        c.b = texture2D(tDiffuse, vUv - off).b;
        float vig = smoothstep(1.15, 0.25, length(d));
        c *= mix(0.42, 1.0, mix(1.0, vig, uVig));
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // 暗部偏青，亮部偏暖一点点
        c += vec3(-0.0004, 0.0012, 0.0026) * (1.0 - smoothstep(0.0, 0.08, l));
        c = mix(c, c * vec3(1.03, 1.0, 0.96), smoothstep(0.3, 2.0, l));
        float g = h(vUv * 1000.0 + fract(uTime) * 97.0) - 0.5;
        c += g * 0.010 * (0.35 + 0.65 * (1.0 - smoothstep(0.0, 0.25, l)));
        gl_FragColor = vec4(max(c, 0.0), 1.0);
      }`,
  });
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  await step(0.82);

  // 先摆好第一帧，再编译着色器，避免进场时卡顿
  applyTimeline(0);
  try { renderer.compile(scene, camera); } catch (e) { /* 部分浏览器不支持，忽略 */ }
  composer.render(0.016);
  await step(1);

  ui = new UI({
    onJump: (u) => { state.target = u; setAuto(false); },
    onAuto: (on) => { state.auto = on; if (on && state.target >= N_CH - 0.05) { state.target = 0; state.u = 0; state.finaleShown = false; } },
    onSound: (on) => audio.setOn(on),
    onAgain: () => { state.u = 0; state.target = 0; state.finaleShown = false; setAuto(true); },
    onStay: () => { setAuto(false); state.target = 8.95; },
  });
  audio = new NightAudio();
  bindInput();
  window.addEventListener('resize', onResize);

  document.body.classList.add('ready');
  enterBtn.disabled = false;
  enterBtn.querySelector('.enter-label').textContent = '入夜';
  enterBtn.addEventListener('click', enter);

  if (SHOT) {
    document.body.classList.add('ready', 'shot');
    if (!qs.has('intro')) document.body.classList.add('entered');
    if (qs.has('finale')) { document.getElementById('finale').hidden = false; document.getElementById('finale').classList.add('show'); document.body.classList.add('dim'); }
    if (qs.has('notext')) document.body.classList.add('notext');
    if (qs.has('ui')) { document.getElementById('hud').hidden = false; document.getElementById('arc').hidden = false; }
    for (let i = 0; i < 2; i++) frame(0);
    if (qs.has('ui')) { ui.update(state.u); }
    window.__ready = true;
    return;
  }
  last = performance.now();
  requestAnimationFrame(loop);
}

function setAuto(on) {
  state.auto = on;
  ui && ui.setAuto(on);
}

function enter() {
  if (state.entered) return;
  state.entered = true;
  audio.start();
  document.body.classList.add('entered');
  document.getElementById('hud').hidden = false;
  document.getElementById('arc').hidden = false;
  const hint = document.getElementById('hint');
  hint.hidden = false;
  setTimeout(() => hint.classList.add('show'), 3500);
  setTimeout(() => hint.classList.remove('show'), 10000);
  state.target = Math.max(state.target, 0.0);
  setAuto(true);
}

// ---------- 输入：滚轮、拖动、轻点、键盘 ----------
function bindInput() {
  const manual = (du) => {
    if (!state.entered || ui.finaleOn) return;
    state.target = THREE.MathUtils.clamp(state.target + du, 0, N_CH);
    if (state.auto) setAuto(false);
  };
  window.addEventListener('wheel', (e) => {
    if (e.target.closest && e.target.closest('.finale-scroll')) return;
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    manual(THREE.MathUtils.clamp(e.deltaY * k, -120, 120) * 0.0011);
  }, { passive: false });

  let sx = 0, sy = 0, ly = 0, st = 0, moved = false, down = false;
  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, #hud, #arc, #finale, .gloss-k')) return;
    down = true; moved = false; sx = e.clientX; sy = ly = e.clientY; st = performance.now();
  });
  window.addEventListener('pointermove', (e) => {
    state.px = (e.clientX / innerWidth) * 2 - 1;
    state.py = (e.clientY / innerHeight) * 2 - 1;
    if (!down) return;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) moved = true;
    if (moved && e.pointerType !== 'mouse') {
      manual((ly - e.clientY) * 0.0042);
    }
    ly = e.clientY;
  });
  window.addEventListener('pointerup', (e) => {
    if (!down) return;
    down = false;
    if (!moved && performance.now() - st < 450) {
      if (!state.entered) return;
      nextChapter(1);
    }
  });
  window.addEventListener('keydown', (e) => {
    if (!state.entered) { if (e.key === 'Enter' || e.key === ' ') enter(); return; }
    if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); nextChapter(1); }
    if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); nextChapter(-1); }
  });
}

function nextChapter(dir) {
  if (ui.finaleOn) return;
  const c = Math.floor(state.target + 1e-3);
  const t = dir > 0 ? Math.min(N_CH - 0.5, c + 1.5) : Math.max(0.5, c - 0.5);
  state.target = state.target >= N_CH - 0.55 && dir > 0 ? N_CH : t;
  if (state.auto) setAuto(false);
}

function onResize() {
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  grade.uniforms.uAspect.value = innerWidth / innerHeight;
  ui && ui.placeArc();
}

// ---------- 每帧 ----------
const rnd = mulberry(99);
let nextPetalRipple = 0;
const reflectPts = [];

function applyTimeline(dt) {
  sampleTimeline(state.u, tl);
  const t = state.time;

  // 镜头：关键帧 + 一点点手持的呼吸 + 鼠标视差
  camera.position.copy(tl.camPos);
  const breathe = 0.18 + Math.min(1.2, tl.camPos.y * 0.004);
  camera.position.x += Math.sin(t * 0.31) * breathe;
  camera.position.y += Math.sin(t * 0.23 + 1.3) * breathe * 0.45;
  camera.position.z += Math.cos(t * 0.27) * breathe;
  const ground = heightAt(camera.position.x, camera.position.z);
  camera.position.y = Math.max(camera.position.y, Math.max(ground, 0) + 1.6);
  camera.lookAt(tl.camTarget);
  const k = 1 - Math.exp(-dt * 2.2);
  state.spx += (state.px - state.spx) * k;
  state.spy += (state.py - state.spy) * k;
  if (!coarse) { camera.rotateY(-state.spx * 0.025); camera.rotateX(-state.spy * 0.014); }
  let fov = tl.fov;
  if (camera.aspect < 1.2) {
    // 竖屏：保住一部分横向视野，不然主角会被裁掉
    const h = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * (16 / 9)) * 0.62;
    fov = Math.min(78, Math.max(fov, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) / camera.aspect))));
  }
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  sky.position.copy(camera.position);

  // 月
  moonDirection(tl.moonEl, tl.moonAz, moonDir);
  const el = tl.moonEl;
  C.moon.copy(C.silver).lerp(C.warm, Math.pow(smoothstep(26, 0, el), 1.6));
  const bright = 0.42 + 0.58 * smoothstep(-1, 24, el);
  const up = smoothstep(-2.5, 4, el);
  skyUniforms.uMoonDir.value.copy(moonDir);
  skyUniforms.uMoonCol.value.copy(C.moon);
  skyUniforms.uMoonBright.value = bright;
  skyUniforms.uTime.value = t;
  skyUniforms.uStars.value = tl.stars;
  skyUniforms.uCloud.value = tl.cloud;
  skyUniforms.uSeaFog.value = tl.seaFog;

  // 伍章那一片白云：从月的一侧飘过去
  {
    const py = Math.max(moonDir.y, 0) + 0.09;
    const mx = moonDir.x / py, mz = moonDir.z / py;
    const len = Math.hypot(mx, mz) || 1;
    const px = -mz / len, pz = mx / len;
    const s = (tl.cloudPass - 0.5) * 1.5;
    const r = 0.26 * smoothstep(3.55, 4.0, state.u) * (1 - smoothstep(5.0, 5.45, state.u));
    skyUniforms.uCloudC.value.set(mx + px * s + mx / len * 0.06, mz + pz * s + mz / len * 0.06, r);
  }

  // 天色：月越高，天越亮一点；海雾时整片发灰
  const hz = skyUniforms.uHorizon.value.copy(C.horizonBase).add(C.tmp.copy(C.moon).multiplyScalar(0.022 * bright * up));
  hz.lerp(C.seaFog, tl.seaFog * 0.6);
  skyUniforms.uZenith.value.copy(C.zenithBase).add(C.tmp.copy(C.moon).multiplyScalar(0.006 * bright * up));
  skyUniforms.uFogCol.value.copy(hz).multiplyScalar(1.05);
  scene.fog.color.copy(skyUniforms.uFogCol.value);
  scene.fog.density = tl.fogDen * 0.001;
  waterUniforms.uFogDensity.value = scene.fog.density;
  waterUniforms.uWave.value = tl.wave;

  // 月光
  moonLight.position.copy(camera.position).addScaledVector(moonDir, 1000);
  moonLight.target.position.copy(camera.position);
  moonLight.color.copy(C.moon);
  moonLight.intensity = 1.5 * bright * up;
  hemi.intensity = 0.35 + 0.25 * bright * up;

  // 植物、雾、光尘
  floraUniforms.uTime.value = t;
  floraUniforms.uSway.value = tl.sway;
  floraUniforms.uFrost.value = tl.frost;
  floraUniforms.uSpark.value = tl.spark * up;
  floraUniforms.uPetal.value = tl.petal;
  floraUniforms.uMoonLight.value.copy(C.moon).multiplyScalar(bright * (0.25 + 0.75 * up));
  floraUniforms.uProj.value = (innerHeight * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  fogUniforms.uMist.value = tl.mist;
  fogUniforms.uSea.value = tl.seaFog;
  updateFogBanks(fogBanks, camera);

  // 楼与舟
  structUniforms.uTime.value = t;
  const flick = 0.92 + 0.08 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1.0);
  tower.userData.windowMats.forEach((m, i) => (m.emissiveIntensity = (i ? 1.8 : 2.2) * flick));
  tower.userData.lanterns.forEach((l, i) => { l.rotation.z = Math.sin(t * 1.1 + i) * 0.06; });
  boat.position.y = Math.sin(t * 0.9) * 0.07 - 0.05;
  boat.rotation.z = Math.sin(t * 0.7) * 0.025;
  boat.rotation.x = Math.sin(t * 0.55 + 1) * 0.018;
  boat.position.x = LM.boat.x + Math.sin(t * 0.05) * 1.5;

  // 水里的暖光倒影
  if (!reflectPts.length) {
    tower.userData.reflectPoints.forEach((p) => reflectPts.push(p));
    reflectPts.push(new THREE.Vector3());
  }
  boat.userData.lamp.getWorldPosition(reflectPts[3]);
  for (let i = 0; i < 4; i++) {
    const p = reflectPts[i];
    const w = i === 0 ? 1.0 : i < 3 ? 0.6 : 1.2;
    waterUniforms.uLights.value[i].set(p.x, p.y, p.z, w * flick);
  }
  waterUniforms.uLightCol.value[0].setRGB(1.0, 0.62, 0.30);
  waterUniforms.uLightCol.value[1].setRGB(1.0, 0.42, 0.18);
  waterUniforms.uLightCol.value[2].setRGB(1.0, 0.42, 0.18);
  waterUniforms.uLightCol.value[3].setRGB(1.0, 0.55, 0.25);

  // 雁与鱼
  creatureUniforms.uTime.value = t;
  geese.userData.mat.uniforms.uMoonCol.value.copy(C.moon);
  updateGeese(geese, camera, moonDir, tl.geeseK, tl.geese);
  updateFish(fish, camera, t, tl.fish, (p, s) => audio && audio.splash(s * 0.8));

  // 落花点水
  if (tl.petal > 0.4 && t > nextPetalRipple) {
    nextPetalRipple = t + 0.5 + rnd() * 1.2;
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 40;
    ripple(LM.pool.x + 10 + Math.cos(a) * r, LM.pool.z - 10 + Math.sin(a) * r * 0.8, 0.22, t);
  }

  grade.uniforms.uTime.value = t;
  renderer.toneMappingExposure = tl.exposure * (qs.has('exp') ? parseFloat(qs.get('exp')) : 1);
  if (audio) audio.update(tl, camera.position.y);
}

let last = 0, acc = 0, frames = 0, slowWindows = 0;
function frame(dt) {
  state.time += dt;
  if (state.auto && state.entered && !(ui && ui.finaleOn)) {
    state.target = Math.min(N_CH, state.target + dt / AUTO_SEC);
  }
  const k = 1 - Math.exp(-dt * 1.35);
  state.u += (state.target - state.u) * (SHOT ? 1 : k);
  if (Math.abs(state.target - state.u) < 1e-4) state.u = state.target;
  applyTimeline(dt);
  if (ui) ui.update(state.u);
  if (state.entered && !state.finaleShown && state.u > N_CH - 0.03) {
    state.finaleShown = true;
    setAuto(false);
    ui.showFinale(true);
  }
  if (qs.has('debug')) { renderer.info.autoReset = false; renderer.info.reset(); }
  composer.render(dt);
  if (qs.has('debug')) window.__info = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, points: renderer.info.render.points, u: state.u, dpr };
}

function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  frame(dt);
  // 帧率不够就悄悄降分辨率
  acc += dt; frames++;
  if (acc > 2.5) {
    const fps = frames / acc;
    if (fps < 26 && dpr > 0.7) {
      slowWindows++;
      if (slowWindows >= 1) {
        dpr = Math.max(0.7, dpr - 0.25);
        renderer.setPixelRatio(dpr);
        composer.setPixelRatio(dpr);
        composer.setSize(innerWidth, innerHeight);
        slowWindows = 0;
      }
    }
    acc = 0; frames = 0;
  }
  requestAnimationFrame(loop);
}

init().catch((e) => {
  console.error(e);
  const l = enterBtn.querySelector('.enter-label');
  l.textContent = '这台设备暂时无法渲染三维场景';
});
