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
            const g = document.createElement('span');
            g.className = 'gloss-k';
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

    // 注释：桌面悬停，手机轻点
    const show = (el) => {
      const ci = +el.dataset.ch, k = el.dataset.k;
      const [py, txt] = CHAPTERS[ci].notes[k];
      this.gloss.querySelector('b').textContent = k;
      this.gloss.querySelector('em').textContent = py;
      this.gloss.querySelector('p').textContent = txt;
      this.gloss.hidden = false;
      const r = el.getBoundingClientRect();
      const gw = 260;
      let x = r.left - gw - 14;
      if (x < 10) x = r.right + 14;
      x = Math.min(x, window.innerWidth - gw - 10);
      this.gloss.style.left = x + 'px';
      this.gloss.style.top = Math.max(10, Math.min(window.innerHeight - 160, r.top)) + 'px';
    };
    document.addEventListener('pointerover', (e) => {
      const el = e.target.closest && e.target.closest('.gloss-k');
      if (el && e.pointerType === 'mouse') show(el);
    });
    document.addEventListener('pointerout', (e) => {
      const el = e.target.closest && e.target.closest('.gloss-k');
      if (el && e.pointerType === 'mouse') this.gloss.hidden = true;
    });
    document.addEventListener('click', (e) => {
      const el = e.target.closest && e.target.closest('.gloss-k');
      if (el) { e.stopPropagation(); show(el); clearTimeout(this._gt); this._gt = setTimeout(() => (this.gloss.hidden = true), 5200); }
      else if (!this.gloss.hidden) this.gloss.hidden = true;
    }, true);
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
      this.gloss.hidden = true;
    }
    if (!this.arcW) this.placeArc();
    const t = Math.min(1, Math.max(0, u / CHAPTERS.length));
    const [x, y] = this.arcPoint(t);
    this.arcMoon.style.transform = `translate(${x}px, ${y}px)`;
    this.arcDone.style.strokeDasharray = `${t} 1`;
    this.ticks.forEach((tk, i) => tk.classList.toggle('cur', i === ci));
  }
}
