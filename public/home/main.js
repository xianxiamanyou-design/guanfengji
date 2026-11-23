// 观风集首页：四个诗境，按此刻的时辰先开一境；点诗里圈出的字，画里就有回应。
import { Engine } from './engine.js';
import { SCENES, sceneForHour } from './data.js';
import { HomeUI } from './ui.js';
import { HomeAudio } from './audio.js';

const qs = new URLSearchParams(location.search);
const SHOT = qs.has('shot');
const coarse = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const QUALITY = qs.get('q') || (coarse ? 'low' : 'med');
const builders = {
  jiangxue: () => import('./scenes/jiangxue.js'),
  saishang: () => import('./scenes/saishang.js'),
  fengqiao: () => import('./scenes/fengqiao.js'),
  chunjiang: () => import('./scenes/chunjiang.js'),
};

const views = {};
let engine, ui, audio;
let cur = null, next = null, mix = 0, mixing = false;
let time = qs.has('t') ? parseFloat(qs.get('t')) : 0;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

async function getView(id) {
  if (views[id]) return views[id];
  const mod = await builders[id]();
  const v = mod.build({ quality: QUALITY, width: engine.w * engine.dpr, height: engine.h * engine.dpr });
  views[id] = v;
  try { engine.renderer.compile(v.scene, v.camera); } catch (e) { /* 忽略 */ }
  return v;
}

function startId() {
  const s = qs.get('scene');
  if (s && builders[s]) return { id: s, byHour: false };
  return { id: sceneForHour(new Date().getHours()), byHour: true };
}

async function boot() {
  if (SHOT) document.body.classList.add('shot');
  if (qs.has('bare')) document.body.classList.add('bare');
  const canvas = document.getElementById('hv-stage');
  const { id, byHour } = startId();
  ui = new HomeUI({ onWord, onRealm: (rid, ox, oy) => go(rid, ox, oy) });
  ui.show(id, { hourNote: byHour });
  try {
    engine = new Engine(canvas, QUALITY, qs.has('dpr') ? parseFloat(qs.get('dpr')) : 0);
  } catch (e) {
    // 没有三维也能读：静帧留着，圈点照样能点开注释，换境就换静帧
    document.body.classList.add('no-webgl');
    ui.onRealm = (rid) => { ui.show(rid); document.getElementById('hv-poster').src = '/home/posters/' + rid + '.jpg'; };
    return;
  }
  audio = new HomeAudio();
  cur = await getView(id);
  cur.update(time, 0.016);
  engine.frame(cur, null, 0, time);
  document.body.classList.add('live');
  if (SHOT) {
    for (let i = 0; i < 2; i++) { cur.update(time, 0.016); engine.frame(cur, null, 0, time); }
    if (qs.has('act')) { qs.get('act').split(',').forEach((a) => cur.act(a, time)); const adv = parseFloat(qs.get('adv') || '4'); for (let k = 0; k < adv; k += 0.25) { time += 0.25; cur.update(time, 0.25); } engine.frame(cur, null, 0, time); }
    window.__ready = true;
    return;
  }
  window.addEventListener('resize', () => engine.resize());
  // 第一次点击页面任意处才能出声（浏览器规定）
  const wake = () => { audio.start(cur.id); window.removeEventListener('pointerdown', wake); };
  window.addEventListener('pointerdown', wake);
  document.getElementById('hv-sound').addEventListener('click', (e) => {
    e.stopPropagation();
    const on = !audio.on;
    audio.setOn(on);
    if (on) audio.start(cur.id);
    e.currentTarget.setAttribute('aria-pressed', on ? 'true' : 'false');
    e.currentTarget.classList.toggle('on', on);
  });
  window.addEventListener('keydown', (e) => {
    const i = SCENES.findIndex((s) => s.id === (next || cur).id);
    if (e.key === 'ArrowRight') go(SCENES[(i + 1) % SCENES.length].id, 0.5, 0.5);
    if (e.key === 'ArrowLeft') go(SCENES[(i + SCENES.length - 1) % SCENES.length].id, 0.5, 0.5);
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= SCENES.length) go(SCENES[n - 1].id, 0.5, 0.5);
  });
  // 手机：左右滑换境
  let sx = 0, sy = 0;
  window.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  window.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      const i = SCENES.findIndex((s) => s.id === (next || cur).id);
      go(SCENES[(i + (dx < 0 ? 1 : SCENES.length - 1)) % SCENES.length].id, dx < 0 ? 0.9 : 0.1, 0.5);
    }
  }, { passive: true });
  // 其余三境趁空闲先备好，换的时候不卡
  const rest = SCENES.map((s) => s.id).filter((x) => x !== id);
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 600));
  const prep = () => { const n = rest.shift(); if (!n) return; getView(n).then(() => idle(prep)); };
  setTimeout(() => idle(prep), 2500);
  last = performance.now();
  requestAnimationFrame(loop);
}

let pending = null, mixStart = 0;
async function go(id, ox = 0.5, oy = 0.5) {
  if (!cur) return;
  if (mixing) { pending = [id, ox, oy]; return; }
  if (id === cur.id) return;
  mixing = true;
  ui.show(id);
  const v = await getView(id);
  next = v;
  mix = 0.0001;
  mixStart = performance.now();
  engine.mat.uniforms.uOrigin.value.set(ox, oy);
  engine.mat.uniforms.uSeed.value = Math.random() * 50;
  audio.switchTo(id);
}

function onWord(w) {
  const v = next || cur;
  if (!v) return;
  v.act(w.act, time);
  audio.cue(v.id, w.act);
}

let last = 0, acc = 0, frames = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;
  cur.update(time, dt);
  if (next) {
    next.update(time, dt);
    // 按真实时间推进，掉帧的机器上转场也是两秒多一点
    mix = Math.min(1, Math.max(0.0001, (now - mixStart) / 1000 / (reduce ? 0.5 : 2.2)));
    if (mix >= 1) {
      cur = next; next = null; mix = 0; mixing = false;
      if (pending) { const p = pending; pending = null; go(...p); }
    }
  }
  engine.frame(cur, next, mix, time);
  audio.update(cur.id, dt);
  acc += dt; frames++;
  if (acc > 3) {
    if (frames / acc < 28 && engine.dpr > 0.7) engine.setDpr(Math.max(0.7, engine.dpr - 0.25));
    acc = 0; frames = 0;
  }
  requestAnimationFrame(loop);
}

boot().catch((e) => { console.error(e); document.body.classList.add('no-webgl'); });
