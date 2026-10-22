/**
 * 写诗工作台的全部客户端逻辑。
 * 页面只负责结构与样式，这里负责：当前句跟随、改字押韵、意象典故推荐、草稿保存、深链带入。
 */
import { RhymeEngine, rhymeCharOf, RHYME_BOOKS } from './rhyme';
import type { RhymeBookKey } from './rhyme';

type Imagery = {
  id: string;
  name: string;
  aliases: string[];
  emotions: string[];
  useTags: string[];
  literal: string;
  poetic: string;
  href: string;
  examples: { line: string; poet: string }[];
};

type Allusion = {
  id: string;
  name: string;
  variants: string[];
  emotions: string[];
  useTags: string[];
  meaning: string;
  book: string;
  href: string;
};

type Payload = {
  groups: { label: string; tags: string[] }[];
  imagery: Imagery[];
  allusions: Allusion[];
  cipai: { id: string; name: string; chars?: number; href: string }[];
  poemRelated: Record<string, { title: string; imagery: string[]; allusions: string[] }>;
};

const CJK = /[\u4e00-\u9fff]/;
const BREAK = /[\n。！？；;]/;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;

export function initWrite() {
  const data: Payload = JSON.parse($('page-data')!.textContent);

  /** 静态站：查询串在构建时不存在，深链只能在浏览器里读 */
  const params = new URLSearchParams(location.search);
  const preselect = {
    imagery: params.get('imagery') ?? '',
    allusion: params.get('allusion') ?? '',
    cipai: params.get('cipai') ?? '',
    from: params.get('from') ?? '',
  };

  const bodyInput = $<HTMLTextAreaElement>('dBody')!;
  const titleInput = $<HTMLInputElement>('dTitle')!;
  const authorInput = $<HTMLInputElement>('dAuthor')!;
  const dateInput = $<HTMLInputElement>('dDate')!;
  const draftStatus = $('draftStatus')!;
  const strip = $('sentenceStrip')!;
  const hint = $('sentenceHint')!;
  const rhymeInput = $<HTMLInputElement>('rhymeInput')!;
  const rhymeOut = $('rhymeOut')!;
  const rhymeStatus = $('rhymeStatus')!;
  const recImagery = $<HTMLUListElement>('recImagery')!;
  const recAllusion = $<HTMLUListElement>('recAllusion')!;
  const recNote = $('recNote')!;
  const preselectBox = $('preselectBox')!;

  const engine = new RhymeEngine();
  let book: RhymeBookKey = 'pingshui';
  let sentence = '';
  let selectedChar = '';
  let selectedIsFinal = true;
  let request = '';
  let requestTags: string[] = [];
  let manualLock = false;
  let lastAuto = '';
  /** 深链带入的条目强制排第一 */
  const boost = { imagery: '', allusion: '' };

  /* ---------- 草稿 ---------- */

  $('saveDraft')!.addEventListener('click', () => {
    const title = titleInput.value.trim();
    const text = bodyInput.value.trim();
    const author = authorInput.value.trim();
    const date = dateInput.value;
    if (!text) {
      draftStatus.textContent = '还没写内容，先写一句吧。';
      return;
    }
    const list = JSON.parse(localStorage.getItem('gfj.drafts') ?? '[]');
    list.unshift({ title, text, author, date, at: Date.now() });
    localStorage.setItem('gfj.drafts', JSON.stringify(list.slice(0, 60)));
    draftStatus.textContent = '已保存（只在这台设备的浏览器里，去「我的诗集」导出才不会丢）。';
  });

  $('toCollection')!.addEventListener('click', () => {
    location.href = '/collection';
  });

  /* ---------- 当前句 ---------- */

  function locateSentence() {
    const v = bodyInput.value;
    const pos = Math.min(bodyInput.selectionStart ?? v.length, v.length);
    if (!v.trim()) return { text: '', start: 0, end: 0 };

    let start = 0;
    for (let i = 0; i < pos; i++) {
      if (BREAK.test(v[i])) start = i + 1;
    }
    let end = v.length;
    for (let i = pos; i < v.length; i++) {
      if (BREAK.test(v[i])) {
        end = i;
        break;
      }
    }

    // 光标正好停在句号/换行之后时，上面会算出空区间——这时应该回到刚写完的那一句
    if (start >= end) {
      end = Math.max(0, pos - 1);
      start = 0;
      for (let i = 0; i < end; i++) {
        if (BREAK.test(v[i])) start = i + 1;
      }
    }

    return { text: v.slice(start, end), start, end };
  }

  function renderStrip() {
    strip.innerHTML = '';
    if (!sentence.trim()) {
      strip.hidden = true;
      hint.hidden = false;
      return;
    }
    strip.hidden = false;
    hint.hidden = true;

    const chars = [...sentence];
    const cjkIndexes = chars.map((c, i) => (CJK.test(c) ? i : -1)).filter((i) => i >= 0);
    const lastCjk = cjkIndexes[cjkIndexes.length - 1];

    chars.forEach((ch, i) => {
      if (!CJK.test(ch)) {
        const s = document.createElement('span');
        s.className = 'punct';
        s.textContent = ch;
        strip.append(s);
        return;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sc';
      if (i === lastCjk) b.classList.add('final');
      if (ch === selectedChar) b.classList.add('sel');
      b.textContent = ch;
      b.title = i === lastCjk ? '这是本句韵脚，点击查同韵字' : '点击查这个字的同韵字（非韵脚位置）';
      b.addEventListener('click', () => {
        selectChar(ch, i === lastCjk);
      });
      strip.append(b);
    });
  }

  function selectChar(ch: string, isFinal: boolean) {
    selectedChar = ch;
    selectedIsFinal = isFinal;
    manualLock = true;
    rhymeInput.value = ch;
    renderStrip();
    runRhyme(ch, isFinal);
  }

  const refreshSentence = () => {
    const next = locateSentence().text;
    if (next === sentence) return;
    sentence = next;
    const finalChar = rhymeCharOf(sentence);
    if (selectedChar && !sentence.includes(selectedChar)) {
      selectedChar = '';
      manualLock = false;
    }
    if (!selectedChar && finalChar) {
      selectedChar = finalChar;
      selectedIsFinal = true;
      rhymeInput.value = finalChar;
    }
    renderStrip();
    recommend();
    if (!manualLock && finalChar) {
      const key = `${book}|${finalChar}`;
      if (key !== lastAuto) {
        lastAuto = key;
        runRhyme(finalChar, true);
      }
    }
  };

  let sentenceTimer = 0;
  const scheduleSentence = () => {
    window.clearTimeout(sentenceTimer);
    sentenceTimer = window.setTimeout(refreshSentence, 160);
  };

  for (const ev of ['input', 'keyup', 'click', 'select', 'focus'] as const) {
    bodyInput.addEventListener(ev, scheduleSentence);
  }

  /* ---------- 改字押韵 ---------- */

  function setRhymeStatus(text: string) {
    rhymeStatus.textContent = text;
  }

  async function runRhyme(ch: string, isFinal: boolean) {
    rhymeOut.innerHTML = '';
    setRhymeStatus('查韵部中…');

    if (!isFinal) {
      const warn = document.createElement('p');
      warn.className = 'rhyme-warn';
      warn.textContent = '这不是当前句的韵脚位置，换它不影响押韵。';
      rhymeOut.append(warn);
    }

    const used = new Set([...bodyInput.value].filter((c) => CJK.test(c)));

    let groups;
    try {
      groups = await engine.groupsFor(ch, book, used);
    } catch {
      setRhymeStatus('韵律数据没加载成功。请刷新页面再试；若仍失败，说明 /prosody/ 下的分片没部署上。');
      return;
    }

    const name = RHYME_BOOKS.find((b) => b.key === book)?.name ?? book;
    if (!groups.length) {
      setRhymeStatus(`《${name}》里没有收录「${ch}」。换一套韵书试试，或去搜韵查。`);
      return;
    }

    setRhymeStatus(`「${ch}」在《${name}》里命中 ${groups.length} 个韵部。`);

    for (const g of groups) {
      const sec = document.createElement('section');
      sec.className = 'rhyme-group';

      const h = document.createElement('h3');
      h.textContent = g.label;
      const meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = ` ${g.tone}韵 · 共 ${g.total} 字`;
      h.append(meta);
      sec.append(h);

      const list = document.createElement('ul');
      list.className = 'rhyme-list';
      for (const c of g.candidates) {
        const item = document.createElement('li');
        item.className = 'rhyme-item';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rhyme-char';
        btn.textContent = c.char;
        btn.title = '点击复制';
        btn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(c.char);
            setRhymeStatus(`已复制「${c.char}」。`);
          } catch {
            rhymeInput.value = c.char;
            setRhymeStatus(`已填回输入框：「${c.char}」。`);
          }
        });

        const tone = document.createElement('span');
        tone.className = `tone tone-${c.tone || 'none'}`;
        tone.textContent = c.tone || '未收录';

        item.append(btn, tone);
        if (c.similar) {
          const badge = document.createElement('span');
          badge.className = 'badge';
          badge.textContent = '字义相近';
          item.append(badge);
        }
        if (c.gloss) {
          const gl = document.createElement('span');
          gl.className = 'gloss';
          gl.textContent = c.gloss;
          item.append(gl);
        }
        list.append(item);
      }
      sec.append(list);
      rhymeOut.append(sec);
    }

    const foot = document.createElement('p');
    foot.className = 'meta';
    foot.textContent =
      '排序按字义相关度与收录情况粗略参考，不代表换字后句意不变；「字义相近」只是字面重合，不是语义判断。多音字会同时落在多个韵部，请按你的语境选用。';
    rhymeOut.append(foot);
  }

  $('rhymeBtn')!.addEventListener('click', () => {
    const ch = rhymeInput.value.trim().slice(-1);
    if (!ch) {
      setRhymeStatus('先输入一个句末字。');
      return;
    }
    selectChar(ch, ch === rhymeCharOf(sentence));
  });

  document.querySelectorAll<HTMLButtonElement>('.chip.book').forEach((btn) => {
    btn.addEventListener('click', () => {
      book = btn.dataset.book as RhymeBookKey;
      document.querySelectorAll<HTMLButtonElement>('.chip.book').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      lastAuto = '';
      const ch = rhymeInput.value.trim().slice(-1) || rhymeCharOf(sentence);
      if (ch) runRhyme(ch, ch === rhymeCharOf(sentence));
    });
  });

  /* ---------- 意象与典故 ---------- */

  type Scored<T> = { item: T; score: number; why: string[] };

  function score(item: Imagery | Allusion) {
    const why: string[] = [];
    let s = 0;
    if (item.id === boost.imagery || item.id === boost.allusion) {
      s += 10;
      why.push('从词条页带入');
    }
    const names = 'aliases' in item ? [item.name, ...item.aliases] : [item.name, ...item.variants];
    const hit = names.find((n) => n && sentence.includes(n));
    if (hit) {
      s += 3;
      why.push(`句子里有「${hit}」`);
    }
    if (requestTags.length && item.useTags.some((t) => requestTags.includes(t))) {
      s += 2;
      why.push(`场景是「${request}」`);
    }
    if (requestTags.length && item.emotions.some((t) => requestTags.includes(t))) {
      s += 1;
      why.push(`情绪合「${request}」`);
    }
    if (request && !('aliases' in item) && requestTags.some((t) => item.meaning.includes(t))) {
      s += 1;
      why.push('释义里提到这个要求');
    }
    return { score: s, why };
  }

  function rank<T extends Imagery | Allusion>(items: T[]): Scored<T>[] {
    return items
      .map((item) => ({ item, ...score(item) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }

  function recRow(title: string, href: string, sub: string, why: string[], example?: string) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = href;
    a.textContent = title;
    li.append(a);
    if (why.length) {
      const w = document.createElement('span');
      w.className = 'why';
      w.textContent = why.join(' · ');
      li.append(w);
    }
    const m = document.createElement('span');
    m.className = 'meta';
    m.textContent = ' ' + sub;
    li.append(m);
    if (example) {
      const ex = document.createElement('div');
      ex.className = 'example';
      ex.textContent = example;
      li.append(ex);
    }
    return li;
  }

  function renderList<T extends Imagery | Allusion>(host: HTMLUListElement, rows: Scored<T>[], empty: string) {
    host.innerHTML = '';
    if (!rows.length) {
      const li = document.createElement('li');
      li.className = 'meta';
      li.textContent = empty;
      host.append(li);
      return;
    }
    for (const r of rows) {
      const isImagery = 'aliases' in r.item;
      const sub = isImagery ? r.item.literal.slice(0, 40) : r.item.book;
      const example = isImagery && r.item.examples.length ? `${r.item.examples[0].line} —— ${r.item.examples[0].poet}` : undefined;
      host.append(recRow(r.item.name, r.item.href, sub, r.why, example));
    }
  }

  function recommend() {
    const im = rank(data.imagery);
    const al = rank(data.allusions);

    const bits: string[] = [];
    if (sentence.trim()) bits.push(`当前句「${sentence.trim()}」`);
    if (request) bits.push(`要求「${request}」`);
    recNote.textContent = bits.length
      ? `${bits.join(' · ')}：推荐 ${im.length} 个意象、${al.length} 个典故。`
      : `词表共 ${data.imagery.length} 个意象、${data.allusions.length} 个典故。点一个要求，或把光标放进正文。`;

    renderList(recImagery, im, '没有匹配的意象。换一个要求，或直接搜词表。');
    renderList(recAllusion, al, '没有匹配的典故。换一个要求，或直接搜词表。');
  }

  document.querySelectorAll<HTMLButtonElement>('[data-emotion]').forEach((b) => {
    b.addEventListener('click', () => {
      const value = b.dataset.emotion!;
      request = request === value ? '' : value;
      requestTags = request ? (data.groups.find((g) => g.label === request)?.tags ?? [request]) : [];
      document.querySelectorAll<HTMLButtonElement>('[data-emotion]').forEach((x) => {
        x.classList.toggle('on', x.dataset.emotion === request);
      });
      recommend();
    });
  });

  /* ---------- 搜词表 ---------- */

  const lex = $<HTMLInputElement>('lexSearch')!;
  lex.addEventListener('input', () => {
    const q = lex.value.trim();
    document.querySelectorAll<HTMLButtonElement>('#emotionRow .chip').forEach((chip) => {
      chip.hidden = !!q && !chip.textContent!.includes(q);
    });
    if (!q) {
      recommend();
      return;
    }
    const im = rank(
      data.imagery.filter((x) =>
        [x.name, ...x.aliases, ...x.emotions, ...x.useTags, x.literal, x.poetic].join('').includes(q),
      ),
    );
    const al = rank(
      data.allusions.filter((x) => [x.name, ...x.variants, ...x.emotions, ...x.useTags, x.meaning, x.book].join('').includes(q)),
    );
    recNote.textContent = `词表里含「${q}」的：意象 ${im.length} 个、典故 ${al.length} 个。`;
    renderList(recImagery, im, '没有匹配的意象。换一个词，或点上面的要求。');
    renderList(recAllusion, al, '没有匹配的典故。换一个词，或点上面的要求。');
  });

  /* ---------- 深链带入 ---------- */

  function applyPreselect() {
    const lines: string[] = [];

    if (preselect.from) {
      const rel = data.poemRelated[preselect.from];
      if (rel) {
        const names = [
          ...rel.imagery.map((id) => data.imagery.find((x) => x.id === id)?.name).filter(Boolean),
          ...rel.allusions.map((id) => data.allusions.find((x) => x.id === id)?.name).filter(Boolean),
        ];
        lines.push(`从《${rel.title}》带入：${names.length ? names.join('、') : '这首诗暂时没有关联条目'}`);
      }
    }

    const im = data.imagery.find((x) => x.id === preselect.imagery);
    if (im) {
      boost.imagery = im.id;
      lex.value = im.name;
      lex.dispatchEvent(new Event('input'));
      lines.push(`已带入意象「${im.name}」：${im.poetic.slice(0, 60)}`);
    }

    const al = data.allusions.find((x) => x.id === preselect.allusion);
    if (al) {
      boost.allusion = al.id;
      lex.value = al.name;
      lex.dispatchEvent(new Event('input'));
      lines.push(`已带入典故「${al.name}」：${al.meaning.slice(0, 60)}`);
    }

    const cp = data.cipai.find((x) => x.id === preselect.cipai);
    if (cp) {
      const pill = [...document.querySelectorAll<HTMLAnchorElement>('#cipaiRow .pill')].find((a) => a.textContent!.includes(cp.name));
      pill?.classList.add('on');
      lines.push(`已带入词牌「${cp.name}」：本站只作参考，不校验格律。`);
    }

    if (!lines.length) return;
    const box = document.createElement('div');
    box.className = 'preselect';
    for (const line of lines) {
      const p = document.createElement('p');
      p.textContent = line;
      p.style.margin = '0.2rem 0';
      box.append(p);
    }
    preselectBox.append(box);

    if (preselect.imagery || preselect.allusion) {
      $('lexPanel')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }

  /* ---------- 启动 ---------- */

  const initial = locateSentence().text;
  sentence = initial;
  const finalChar = rhymeCharOf(sentence);
  if (finalChar) {
    selectedChar = finalChar;
    rhymeInput.value = finalChar;
    lastAuto = `${book}|${finalChar}`;
    runRhyme(finalChar, true);
  }
  renderStrip();
  recommend();
  applyPreselect();
}
