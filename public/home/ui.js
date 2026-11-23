// 首页界面：题签、竖排诗句、朱笔圈点（点哪个字，画里就发生什么）、四方境印、注释签。
import { SCENES } from './data.js';

const $ = (s, el = document) => el.querySelector(s);

export class HomeUI {
  constructor({ onWord, onRealm }) {
    this.onWord = onWord;
    this.onRealm = onRealm;
    this.verse = $('#hv-verse');
    this.note = $('#hv-note');
    this.realms = $('#hv-realms');
    this.read = $('#hv-read');
    this.more = $('#hv-more');
    this.hourline = $('#hv-hour');
    this.buildRealms();
    this.bindNote();
  }

  buildRealms() {
    this.realms.innerHTML = '';
    SCENES.forEach((s, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'realm';
      b.dataset.id = s.id;
      b.setAttribute('aria-label', `${s.title}（${s.author}）`);
      b.innerHTML = `<span class="realm-seal">${s.seal}</span><span class="realm-name">${s.title}</span>`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const r = b.getBoundingClientRect();
        this.onRealm(s.id, (r.left + r.width / 2) / innerWidth, 1 - (r.top + r.height / 2) / innerHeight);
      });
      this.realms.appendChild(b);
    });
  }

  show(id, { hourNote = false } = {}) {
    const s = SCENES.find((x) => x.id === id);
    this.cur = s;
    document.body.dataset.realm = id;
    [...this.realms.children].forEach((b) => b.setAttribute('aria-current', b.dataset.id === id ? 'true' : 'false'));
    this.hideNote();

    const old = this.verse.firstElementChild;
    const box = document.createElement('div');
    box.className = 'hv-poem ' + (s.side === 'left' ? 'left' : 'right');
    const slip = document.createElement('div');
    slip.className = 'slip';
    slip.innerHTML = `<span class="slip-title">${s.title}</span><span class="slip-by">${s.dynasty} · ${s.author}</span>`;
    const cols = document.createElement('div');
    cols.className = 'cols';
    const keys = [...s.words].sort((a, b) => b.k.length - a.k.length);
    let d = 0;
    s.lines.forEach((line, li) => {
      const p = document.createElement('p');
      p.className = 'col';
      let i = 0;
      while (i < line.length) {
        const w = keys.find((x) => line.startsWith(x.k, i));
        const ch = (c) => { const sp = document.createElement('span'); sp.className = 'ch'; sp.textContent = c; sp.style.setProperty('--d', String(380 + li * 520 + (d++) * 55)); return sp; };
        if (w) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'word';
          b.dataset.k = w.k;
          b.setAttribute('aria-label', `${w.k}：点一下看画里的变化`);
          for (const c of w.k) b.appendChild(ch(c));
          b.addEventListener('click', (e) => { e.stopPropagation(); this.pick(w, b); });
          b.addEventListener('mouseenter', () => this.preview(w, b));
          b.addEventListener('mouseleave', () => this.unpreview(w));
          b.addEventListener('focus', () => this.preview(w, b));
          b.addEventListener('blur', () => this.unpreview(w));
          p.appendChild(b);
          i += w.k.length;
        } else { p.appendChild(ch(line[i])); i++; }
        if (li % 2 === 0 && i === line.length) { const pc = ch('，'); pc.classList.add('pc'); p.appendChild(pc); }
        if (li % 2 === 1 && i === line.length) { const pc = ch('。'); pc.classList.add('pc'); p.appendChild(pc); }
      }
      cols.appendChild(p);
    });
    box.append(slip, cols);
    this.verse.appendChild(box);
    requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
    if (old) { old.classList.remove('on'); old.classList.add('off'); setTimeout(() => old.remove(), 1400); }

    this.read.href = s.poem;
    this.read.querySelector('span').textContent = `读《${s.title}》全诗`;
    if (s.more) { this.more.hidden = false; this.more.href = s.more[1]; this.more.querySelector('span').textContent = s.more[0]; }
    else this.more.hidden = true;
    if (this.hourline) {
      this.hourline.textContent = hourNote ? `此刻${s.hour}，先给你看这一首` : `${s.hour} · ${s.title}`;
    }
    clearTimeout(this._hintT);
    this._hintT = setTimeout(() => { box.classList.add('settled'); const f = this.verse.querySelector('.hv-poem.on .word'); if (f && !this.touched) f.classList.add('hint'); }, 5200);
  }

  pick(w, el) {
    this.touched = true;
    this.verse.querySelectorAll('.word.hint').forEach((x) => x.classList.remove('hint'));
    el.classList.remove('ping'); void el.offsetWidth; el.classList.add('ping');
    this.verse.querySelectorAll('.word.picked').forEach((x) => x.classList.remove('picked'));
    el.classList.add('picked');
    this.pinned = { w, el };
    this.onWord(w);
    this.noteFor(w, el);
  }

  // 悬停只预览注释，不触发画面动作；移开后回到最后点选的字
  preview(w, el) {
    this.touched = true;
    this.verse.querySelectorAll('.word.hint').forEach((x) => x.classList.remove('hint'));
    this._pv = w;
    this.noteFor(w, el);
  }

  unpreview(w) {
    if (this._pv !== w) return;
    this._pv = null;
    if (this.pinned) this.noteFor(this.pinned.w, this.pinned.el);
    else this.hideNote();
  }

  // 注释签贴着所点字的列放，放不下时挪到诗的上方，不盖住别的字
  noteFor(w, el) {
    const n = this.note;
    $('.nt-k', n).textContent = w.k;
    $('.nt-t', n).textContent = w.note;
    const a = $('.nt-a', n);
    if (w.link) { a.hidden = false; a.href = w.link[1]; a.textContent = w.link[0] + ' →'; } else a.hidden = true;
    n.hidden = false;
    const narrow = innerWidth < 760;
    if (!narrow) {
      const poem = el.closest('.hv-poem');
      const box = poem.getBoundingClientRect();
      const h = n.offsetHeight || 170;
      const left = poem.classList.contains('left');
      let x = left ? box.left : box.right - 280, y = box.bottom + 18;
      if (y + h + 12 > innerHeight - 140) { y = box.top; x = left ? box.right + 22 : box.left - 22 - 280; }
      n.style.left = Math.max(12, Math.min(innerWidth - 292, x)) + 'px';
      n.style.top = Math.max(70, y) + 'px';
    } else { n.style.left = ''; n.style.top = ''; }
    requestAnimationFrame(() => n.classList.add('on'));
  }

  bindNote() {
    $('.nt-x', this.note).addEventListener('click', (e) => { e.stopPropagation(); this.hideNote(); });
    document.addEventListener('click', (e) => { if (!e.target.closest('#hv-note, .word')) this.hideNote(); });
  }

  hideNote() {
    this.note.classList.remove('on');
    this.note.hidden = true;
    this.pinned = null;
    this._pv = null;
    this.verse.querySelectorAll('.word.picked').forEach((x) => x.classList.remove('picked'));
  }
}
