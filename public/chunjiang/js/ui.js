// 界面：竖排诗句一字一字浮现、可点的字词注释、月轨进度、终章全诗。
import { CHAPTERS, POEM } from './poem.js';

const $ = (s) => document.querySelector(s);

// 每章诗句放左边还是右边：避开画面里的主角
const SIDE = ['right', 'left', 'left', 'right', 'left', 'right', 'left', 'left', 'right'];

export class UI {
  constructor({ onJump, onAuto, onSound, onText, onAgain, onStay }) {
    this.cur = -1;
    this.onJump = onJump;
    this.buildVerses();
    this.buildArc();
    this.buildFinale();
    this.gloss = $('#gloss');
    this.bind({ onAuto, onSound, onText, onAgain, onStay });
  }

  buildVerses() {
    const root = $('#verses');
    CHAPTERS.forEach((ch, ci) => {
      const sec = document.createElement('section');
      sec.className = 'verse ' + SIDE[ci];
      sec.dataset.ch = ci;
      const head = document.createElement('div');
      head.className = 'head';
      head.innerHTML = `<span class="seal">${ch.seal}</span><span class="name">${ch.name}</span>`;
      const lines = document.createElement('div');
      lines.className = 'lines';
      const keys = Object.keys(ch.notes || {}).sort((a, b) => b.length - a.length);
      ch.lines.forEach((text, li) => {
        const p = document.createElement('p');
        p.className = 'line';
        let i = 0;
        while (i < text.length) {
          const k = keys.find((key) => text.startsWith(key, i));
          const make = (chr, idx) => {
            const s = document.createElement('span');
            s.className = 'c';
            s.textContent = chr;
            s.style.setProperty('--d', String(li * 1100 + idx * 95));
            return s;
          };
          if (k) {
            const g = document.createElement('button');
            g.type = 'button';
            g.className = 'gloss-k';
            g.setAttribute('aria-label', `${k}：查看注释`);
            g.dataset.ch = ci;
            g.dataset.k = k;
            for (let j = 0; j < k.length; j++) g.appendChild(make(text[i + j], i + j));
            p.appendChild(g);
            i += k.length;
          } else {
            p.appendChild(make(text[i], i));
            i++;
          }
        }
        lines.appendChild(p);
      });
      const prose = document.createElement('p');
      prose.className = 'prose';
      prose.textContent = ch.prose;
      sec.append(head, lines, prose);
      root.appendChild(sec);
    });
    this.sections = [...root.querySelectorAll('.verse')];
  }

  buildArc() {
    const ticks = $('#arcTicks');
    this.arc = $('#arc');
    CHAPTERS.forEach((ch, i) => {
      const b = document.createElement('button');
      b.className = 'tick';
      b.setAttribute('aria-label', `${ch.name}`);
      b.innerHTML = `<span>${ch.name}</span>`;
      b.addEventListener('click', (e) => { e.stopPropagation(); this.onJump(i + 0.5); });
      ticks.appendChild(b);
    });
    this.ticks = [...ticks.children];
    this.arcDone = $('#arcDone');
    this.arcDone.setAttribute('pathLength', '1');
    this.arcMoon = $('#arcMoon');
    const place = () => {
      const r = this.arc.getBoundingClientRect();
      this.arcW = r.width; this.arcH = r.height;
      this.ticks.forEach((t, i) => {
        const [x, y] = this.arcPoint((i + 0.5) / CHAPTERS.length);
        t.style.left = x + 'px'; t.style.top = y + 'px';
      });
    };
    this.placeArc = place;
    window.addEventListener('resize', place);
  }

  arcPoint(t) {
    const P0 = [20, 82], P1 = [300, -40], P2 = [580, 82];
    const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
    const x = a * P0[0] + b * P1[0] + c * P2[0];
    const y = a * P0[1] + b * P1[1] + c * P2[1];
    return [(x / 600) * (this.arcW || 1), (y / 90) * (this.arcH || 1)];
  }

  buildFinale() {
    const root = $('#finalePoem');
    // 三十六句的句读
    const P = '，。，！，；，。，。？？，。，。，。？？，。，。，。，。，。，。，。，。';
    let html = `<h2 class="t">${POEM.title}</h2><p class="a">${POEM.dynasty} · ${POEM.author}</p>`;
    let n = 0;
    CHAPTERS.forEach((ch) => {
      html += '<div class="q">' + ch.lines.map((l) => { const p = `<p style="--d:${n * 120}">${l}${P[n]}</p>`; n++; return p; }).join('') + '</div>';
    });
    root.innerHTML = html;
  }

  bind({ onAuto, onSound, onText, onAgain, onStay }) {
    const toggle = (btn, fn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const on = !btn.classList.contains('on');
      this.setToggle(btn, on);
      fn(on);
    });
    toggle($('#btnAuto'), onAuto);
    toggle($('#btnSound'), onSound);
    toggle($('#btnText'), (on) => { document.body.classList.toggle('notext', !on); onText && onText(on); });
    $('#btnPoem').addEventListener('click', (e) => { e.stopPropagation(); this.showFinale(true); });
    $('#again').addEventListener('click', (e) => { e.stopPropagation(); this.showFinale(false); onAgain(); });
    $('#stay').addEventListener('click', (e) => { e.stopPropagation(); this.showFinale(false); onStay(); });

    // 注释签：桌面悬停预览，点一下钉住；钉住后直到点关闭或点别处才收起
    let pinned = null;
    const hide = () => {
      this.gloss.hidden = true;
      this.gloss.classList.remove('pinned');
      this.sections?.forEach((s) => s.querySelectorAll('.gloss-k.picked').forEach((x) => x.classList.remove('picked')));
    };
    this.resetGlossPin = () => { pinned = null; hide(); };
    const show = (el, pin = false) => {
      const ci = +el.dataset.ch, k = el.dataset.k;
      const [py, txt, href] = CHAPTERS[ci].notes[k];
      this.gloss.querySelector('b').textContent = k;
      this.gloss.querySelector('em').textContent = py;
      this.gloss.querySelector('p').textContent = txt;
      const more = this.gloss.querySelector('#glossMore');
      if (href) { more.hidden = false; more.href = href; } else more.hidden = true;
      this.gloss.hidden = false;
      this.gloss.classList.toggle('pinned', pin);
      const r = el.getBoundingClientRect();
      const gw = Math.min(280, window.innerWidth - 20);
      const verse = el.closest('.verse');
      const vr = verse ? verse.getBoundingClientRect() : null;
      let x;
      if (vr && vr.right + 16 + gw <= window.innerWidth - 10) x = vr.right + 16;
      else if (vr && vr.left - 16 - gw >= 10) x = vr.left - 16 - gw;
      else {
        x = r.left - gw - 14;
        if (x < 10) x = r.right + 14;
      }
      x = Math.max(10, Math.min(x, window.innerWidth - gw - 10));
      this.gloss.style.left = x + 'px';
      this.gloss.style.top = Math.max(10, Math.min(window.innerHeight - 180, r.top - 16)) + 'px';
    };
    const pin = (el) => {
      this.sections?.forEach((s) => s.querySelectorAll('.gloss-k.picked').forEach((x) => x.classList.remove('picked')));
      pinned = el;
      el.classList.add('picked');
      show(el, true);
    };
    document.addEventListener('pointerover', (e) => {
      const el = e.target.closest && e.target.closest('.gloss-k');
      if (el && e.pointerType === 'mouse') show(el, el === pinned);
    });
    document.addEventListener('pointerout', (e) => {
      const el = e.target.closest && e.target.closest('.gloss-k');
      if (!el || e.pointerType !== 'mouse') return;
      const to = e.relatedTarget;
      if (to && to.closest && (to.closest('#gloss') || to.closest('.gloss-k') === el)) return;
      if (pinned) show(pinned, true);
      else this.gloss.hidden = true;
    });
    document.addEventListener('focusin', (e) => {
      const el = e.target.closest && e.target.closest('.gloss-k');
      if (el) show(el, el === pinned);
    });
    document.addEventListener('click', (e) => {
      const close = e.target.closest && e.target.closest('#glossClose');
      if (close) { e.stopPropagation(); pinned = null; hide(); return; }
      const el = e.target.closest && e.target.closest('.gloss-k');
      if (el) { e.stopPropagation(); pin(el); return; }
      if (e.target.closest && e.target.closest('#gloss')) return;
      if (!this.gloss.hidden) { pinned = null; hide(); }
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.gloss.hidden) { pinned = null; hide(); }
    });
  }

  setToggle(btn, on) {
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  setAuto(on) { this.setToggle($('#btnAuto'), on); }

  showFinale(on) {
    const f = $('#finale');
    if (on) {
      f.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add('show')));
      document.body.classList.add('dim');
    } else {
      f.classList.remove('show');
      document.body.classList.remove('dim');
      setTimeout(() => { if (!f.classList.contains('show')) f.hidden = true; }, 2200);
    }
    this.finaleOn = on;
  }

  update(u) {
    const ci = Math.min(CHAPTERS.length - 1, Math.floor(u));
    const local = u - ci;
    const active = u > 0.06 && local > 0.06 && local < 0.94 ? ci : -1;
    if (active !== this.cur) {
      this.sections.forEach((s, i) => {
        if (i === active) { s.classList.remove('leaving'); s.classList.add('on'); }
        else if (s.classList.contains('on')) {
          s.classList.remove('on'); s.classList.add('leaving');
          setTimeout(() => s.classList.remove('leaving'), 1200);
        }
      });
      this.cur = active;
      this.resetGlossPin?.();
    }
    if (!this.arcW) this.placeArc();
    const t = Math.min(1, Math.max(0, u / CHAPTERS.length));
    const [x, y] = this.arcPoint(t);
    this.arcMoon.style.transform = `translate(${x}px, ${y}px)`;
    this.arcDone.style.strokeDasharray = `${t} 1`;
    this.ticks.forEach((tk, i) => tk.classList.toggle('cur', i === ci));
  }
}
