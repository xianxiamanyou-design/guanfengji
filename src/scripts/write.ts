/**
 * 写诗工作台的全部客户端逻辑。
 * 页面只负责结构与样式，这里负责：自动保存与恢复、当前句跟随、全篇韵脚、
 * 改字押韵、意象典故推荐、起兴、诗笺导出、深链带入。
 */
import { RhymeEngine, rhymeCharOf, RHYME_BOOKS } from './rhyme';
import type { RhymeBookKey } from './rhyme';
import { findLineInCorpus } from './corpus';
import { initWritingJourney } from './writing-journey';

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
  lines: { text: string; title: string }[];
};

type RhymeUnit = { id: string; label: string; tone: string; chars: string };
type Clause = { text: string; start: number; end: number; final: string; chars: number };

const CJK = /[\u4e00-\u9fff]/;
const BREAK = /[\n。！？；;!?]/;
const WORK_KEY = 'gfj.workbench';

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
  const sentenceActions = $('sentenceActions')!;
  const rhymeInput = $<HTMLInputElement>('rhymeInput')!;
  const rhymeOut = $('rhymeOut')!;
  const rhymeStatus = $('rhymeStatus')!;
  const recImagery = $<HTMLUListElement>('recImagery')!;
  const recAllusion = $<HTMLUListElement>('recAllusion')!;
  const recNote = $('recNote')!;
  const preselectBox = $('preselectBox')!;
  const assistant = $('assistant')!;
  const statLines = $('statLines')!;
  const statChars = $('statChars')!;
  const statForm = $('statForm')!;
  const lineMap = $('lineMap')!;
  const usedLex = $('usedLex')!;
  const rhymeMapList = $<HTMLOListElement>('rhymeMapList')!;
  const rhymeMapNote = $('rhymeMapNote')!;
  const rhymeMapSummary = $('rhymeMapSummary')!;
  const inspireOut = $('inspireOut')!;
  const cardDialog = $<HTMLDialogElement>('cardDialog')!;
  const cardCanvas = $<HTMLCanvasElement>('cardCanvas')!;
  const cardNote = $('cardNote')!;
  const focusBtn = $<HTMLButtonElement>('focusBtn')!;
  const newDraftBtn = $<HTMLButtonElement>('newDraft')!;
  let cardTheme: 'paper' | 'moon' | 'vermilion' = 'paper';

  const engine = new RhymeEngine();
  let book: RhymeBookKey = 'pingshui';
  let sentence = '';
  let selectedChar = '';
  let request = '';
  let requestTags: string[] = [];
  let manualLock = false;
  let lastAuto = '';
  /** 深链带入的条目强制排第一 */
  const boost = { imagery: '', allusion: '' };

  let clauses: Clause[] = [];
  let sentenceStart = 0;
  let replaceTarget: { start: number; end: number; char: string } | null = null;
  let rhymeMapToken = 0;
  let rhymeMapTimer = 0;
  let autoTimer = 0;
  let newDraftTimer = 0;
  let confirmNew = false;
  let lastSavedSig = '';
  let draftId = '';
  let draftCreatedAt = 0;
  let journey: ReturnType<typeof initWritingJourney>;
  let savedWorkbench: Record<string, any> = {};
  let lastRhymeChange: { before: string; after: string } | null = null;

  /* ---------- 自动保存 ---------- */

  const clock = (ts: number) =>
    new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });

  const todayValue = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  function setStatus(text: string, kind?: 'saving' | 'saved') {
    draftStatus.textContent = text;
    draftStatus.classList.toggle('is-saving', kind === 'saving');
    draftStatus.classList.toggle('is-saved', kind === 'saved');
  }

  function snapshot() {
    return {
      title: titleInput.value,
      text: bodyInput.value,
      author: authorInput.value,
      date: dateInput.value,
      at: Date.now(),
      draftId,
      draftCreatedAt,
      ...journey.snapshot(),
    };
  }

  function restoreWorkbench() {
    try {
      const saved = JSON.parse(localStorage.getItem(WORK_KEY) || 'null');
      const hasContent = String(saved?.text ?? '').trim() || String(saved?.title ?? '').trim() || saved?.context || saved?.versions?.length;
      if (!saved || !hasContent) return false;
      savedWorkbench = saved;
      draftId = typeof saved.draftId === 'string' ? saved.draftId : '';
      draftCreatedAt = typeof saved.draftCreatedAt === 'number' ? saved.draftCreatedAt : 0;
      titleInput.value = saved.title ?? '';
      bodyInput.value = saved.text ?? '';
      authorInput.value = saved.author ?? '';
      dateInput.value = saved.date ?? '';
      setStatus(`已恢复 ${clock(Number(saved.at) || Date.now())} 的草稿，接着写就行`, 'saved');
      return true;
    } catch {
      return false;
    }
  }

  function persistWorkbench() {
    window.clearTimeout(autoTimer);
    try {
      const snap = snapshot();
      if (!snap.text.trim() && !snap.title.trim() && !snap.context && !snap.versions.length) {
        localStorage.removeItem(WORK_KEY);
        setStatus('尚无草稿');
        return;
      }
      localStorage.setItem(WORK_KEY, JSON.stringify(snap));
      setStatus(`已自动保存 ${clock(snap.at)}`, 'saved');
    } catch {
      setStatus('自动保存失败，请保持页面打开，先生成诗笺或复制正文备份。');
    }
  }

  function scheduleAutosave() {
    setStatus('正在保存…', 'saving');
    window.clearTimeout(autoTimer);
    autoTimer = window.setTimeout(persistWorkbench, 650);
  }

  $('saveDraft')!.addEventListener('click', () => {
    const text = bodyInput.value.trim();
    if (!text) {
      setStatus('还没写内容，先写一句吧。');
      return;
    }
    const history = journey.captureForSave();
    const draft = {
      id: draftId || `poem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: titleInput.value.trim(),
      text,
      author: authorInput.value.trim(),
      date: dateInput.value,
      at: draftCreatedAt || Date.now(),
      updatedAt: Date.now(),
      ...history,
    };
    const sig = JSON.stringify([draft.title, draft.text, draft.author, draft.date, history]);
    if (sig === lastSavedSig) {
      setStatus('这篇刚保存过，不用重复保存。');
      return;
    }
    try {
      const parsed = JSON.parse(localStorage.getItem('gfj.drafts') ?? '[]');
      const list = Array.isArray(parsed) ? parsed : [];
      const existing = draftId ? list.findIndex((d: any) => (d.id || String(d.at)) === draftId) : -1;
      if (existing >= 0) list[existing] = draft;
      else list.unshift(draft);
      localStorage.setItem('gfj.drafts', JSON.stringify(list));
      draftId = draft.id;
      draftCreatedAt = draft.at;
      lastSavedSig = sig;
      persistWorkbench();
      setStatus('已保存到诗集（仍只在这台设备里）', 'saved');
    } catch {
      setStatus('保存失败：浏览器存储空间可能满了，先去诗集页导出再试。');
    }
  });

  $('toCollection')!.addEventListener('click', () => {
    location.href = '/collection.html';
  });

  function clearDraft() {
    window.clearTimeout(autoTimer);
    titleInput.value = '';
    bodyInput.value = '';
    authorInput.value = '';
    dateInput.value = todayValue();
    try { localStorage.removeItem(WORK_KEY); } catch { /* 正文仍可在页面内重新起草。 */ }
    draftId = '';
    draftCreatedAt = 0;
    lastRhymeChange = null;
    $('undoRhyme')!.hidden = true;
    journey.reset();
    sentence = '';
    sentenceStart = 0;
    selectedChar = '';
    replaceTarget = null;
    manualLock = false;
    lastAuto = '';
    lastSavedSig = '';
    rhymeInput.value = '';
    rhymeOut.innerHTML = '';
    rhymeStatus.textContent = '';
    clauses = [];
    renderStats();
    renderUsedLex();
    renderStrip();
    renderRhymeMap();
    recommend();
    activateTab('sentence');
    setStatus('已清空，写新的吧。');
    bodyInput.focus();
  }

  newDraftBtn.addEventListener('click', () => {
    const hasText = bodyInput.value.trim() || titleInput.value.trim() || authorInput.value.trim();
    if (!hasText) {
      clearDraft();
      return;
    }
    if (!confirmNew) {
      confirmNew = true;
      newDraftBtn.textContent = '确认清空？';
      window.clearTimeout(newDraftTimer);
      newDraftTimer = window.setTimeout(() => {
        confirmNew = false;
        newDraftBtn.textContent = '新写一首';
      }, 3000);
      return;
    }
    confirmNew = false;
    newDraftBtn.textContent = '新写一首';
    clearDraft();
  });

  /* ---------- 分句与统计 ---------- */

  function splitClauses(value: string): Clause[] {
    const out: Clause[] = [];
    const re = /[^\n。！？；!?;，,、：:]+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(value))) {
      const raw = m[0];
      const text = raw.trim();
      if (!CJK.test(text)) continue;
      const lead = raw.length - raw.trimStart().length;
      const start = m.index + lead;
      out.push({
        text,
        start,
        end: start + text.length,
        final: rhymeCharOf(text),
        chars: [...text].filter((c) => CJK.test(c)).length,
      });
    }
    return out;
  }

  function renderUsedLex() {
    if (!clauses.length) {
      usedLex.hidden = true;
      usedLex.textContent = '';
      return;
    }
    const text = bodyInput.value;
    const imHits: { name: string; href: string }[] = [];
    const alHits: { name: string; href: string }[] = [];
    const seen = new Set<string>();
    for (const x of data.imagery) {
      if (seen.has(x.href)) continue;
      if ([x.name, ...x.aliases].filter(Boolean).some((n) => text.includes(n))) {
        imHits.push({ name: x.name, href: x.href });
        seen.add(x.href);
      }
    }
    for (const x of data.allusions) {
      if (seen.has(x.href)) continue;
      if ([x.name, ...x.variants].filter(Boolean).some((n) => text.includes(n))) {
        alHits.push({ name: x.name, href: x.href });
        seen.add(x.href);
      }
    }
    usedLex.innerHTML = '';
    if (!imHits.length && !alHits.length) {
      usedLex.hidden = false;
      usedLex.textContent = '本篇暂未出现词表里的意象或典故。';
      return;
    }
    const appendGroup = (title: string, cls: string, rows: { name: string; href: string }[]) => {
      if (!rows.length) return;
      const grp = document.createElement('span');
      grp.className = `used-lex-group ${cls}`;
      const label = document.createElement('span');
      label.className = 'used-lex-title';
      label.textContent = `${title}：`;
      grp.append(label);
      for (const hit of rows.slice(0, 6)) {
        const a = document.createElement('a');
        a.href = hit.href;
        a.textContent = hit.name;
        grp.append(a);
      }
      if (rows.length > 6) {
        const more = document.createElement('span');
        more.textContent = `等 ${rows.length} 条`;
        grp.append(more);
      }
      usedLex.append(grp);
    };
    appendGroup('本篇用到意象', 'is-imagery', imHits);
    appendGroup('本篇用到典故', 'is-allusion', alHits);
    usedLex.hidden = false;
  }

  function renderStats() {
    clauses = splitClauses(bodyInput.value);
    const total = clauses.reduce((n, c) => n + c.chars, 0);
    const lengths = clauses.map((c) => c.chars).filter((n) => n > 0);
    const even = lengths.length > 0 && lengths.every((n) => n === lengths[0]);
    const unit = lengths[0] ?? 0;

    statLines.textContent = `${clauses.length} 句`;
    statChars.textContent = `${total} 字`;
    statForm.textContent = !lengths.length
      ? '尚未落笔'
      : even
        ? unit === 5
          ? '五言'
          : unit === 7
            ? '七言'
            : `${unit} 言`
        : '杂言';

    lineMap.innerHTML = '';
    lineMap.hidden = !clauses.length;
    clauses.slice(0, 32).forEach((c, i) => {
      const chip = document.createElement('span');
      chip.className = 'line-chip';
      if (even) chip.classList.add('even');
      chip.textContent = String(c.chars);
      chip.title = `第 ${i + 1} 句：${c.text}`;
      lineMap.append(chip);
    });
    if (clauses.length > 32) {
      const more = document.createElement('span');
      more.className = 'line-chip';
      more.textContent = `+${clauses.length - 32}`;
      lineMap.append(more);
    }
  }

  /* ---------- 标签页 ---------- */

  const tabButtons = [...document.querySelectorAll<HTMLButtonElement>('.tabs [role="tab"]')];
  const tabPanels: Record<string, string> = { sentence: 'tabSentence', revision: 'tabRevision', rhyme: 'tabRhyme', lex: 'tabLex', game: 'tabGame' };
  type TabName = 'sentence' | 'revision' | 'rhyme' | 'lex' | 'game';

  function activateTab(name: TabName, focus = false) {
    for (const btn of tabButtons) {
      const on = btn.dataset.tab === name;
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
      if (on && focus) btn.focus();
    }
    for (const [key, id] of Object.entries(tabPanels)) {
      const panel = document.getElementById(id);
      if (panel) panel.hidden = key !== name;
    }
  }

  for (const btn of tabButtons) {
    btn.addEventListener('click', () => activateTab(btn.dataset.tab as TabName));
    btn.addEventListener('keydown', (e) => {
      const i = tabButtons.indexOf(btn);
      let next = -1;
      if (e.key === 'ArrowRight') next = (i + 1) % tabButtons.length;
      if (e.key === 'ArrowLeft') next = (i - 1 + tabButtons.length) % tabButtons.length;
      if (e.key === 'Home') next = 0;
      if (e.key === 'End') next = tabButtons.length - 1;
      if (next < 0) return;
      e.preventDefault();
      activateTab(tabButtons[next].dataset.tab as TabName, true);
    });
  }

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
      sentenceActions.hidden = true;
      return;
    }
    strip.hidden = false;
    hint.hidden = true;
    sentenceActions.hidden = false;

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
        selectChar(ch, i === lastCjk, sentenceStart + i);
      });
      strip.append(b);
    });
  }

  function selectChar(ch: string, isFinal: boolean, pos?: number) {
    selectedChar = ch;
    manualLock = true;
    rhymeInput.value = ch;
    replaceTarget =
      pos != null && bodyInput.value[pos] === ch
        ? { start: pos, end: pos + 1, char: ch }
        : replacementSpan(ch);
    renderStrip();
    activateTab('rhyme');
    runRhyme(ch, isFinal);
  }

  function replacementSpan(ch: string) {
    const loc = locateSentence();
    const idx = bodyInput.value.lastIndexOf(ch, Math.max(loc.start, loc.end - 1));
    if (idx >= loc.start && idx < loc.end) return { start: idx, end: idx + 1, char: ch };
    return null;
  }

  function refreshSentence(force = false) {
    const loc = locateSentence();
    const next = loc.text;
    if (!force && next === sentence) {
      replaceTarget = selectedChar ? replacementSpan(selectedChar) : null;
      return;
    }
    sentence = next;
    sentenceStart = loc.start;
    const finalChar = rhymeCharOf(sentence);
    if (selectedChar && !sentence.includes(selectedChar)) {
      selectedChar = '';
      manualLock = false;
    }
    if (!selectedChar && finalChar) {
      selectedChar = finalChar;
      rhymeInput.value = finalChar;
    }
    replaceTarget = selectedChar ? replacementSpan(selectedChar) : null;
    renderStrip();
    recommend();
    if (!manualLock && finalChar) {
      const key = `${book}|${finalChar}`;
      if (key !== lastAuto) {
        lastAuto = key;
        runRhyme(finalChar, true);
      }
    }
  }

  let sentenceTimer = 0;
  function refreshAll(force = false) {
    renderStats();
    renderUsedLex();
    refreshSentence(force);
    scheduleRhymeMap();
  }

  function scheduleSentence() {
    window.clearTimeout(sentenceTimer);
    sentenceTimer = window.setTimeout(() => refreshAll(), 160);
  }

  /* ---------- 全篇韵脚 ---------- */

  function scheduleRhymeMap() {
    window.clearTimeout(rhymeMapTimer);
    rhymeMapTimer = window.setTimeout(renderRhymeMap, 420);
  }

  async function renderRhymeMap() {
    const token = ++rhymeMapToken;
    rhymeMapList.innerHTML = '';
    rhymeMapSummary.hidden = true;

    if (clauses.length < 2) {
      rhymeMapNote.textContent = '写两句以上，这里会按韵书列出每句末字的韵部，方便看哪几句押在一起。';
      return;
    }

    const name = RHYME_BOOKS.find((b) => b.key === book)?.name ?? book;
    rhymeMapNote.textContent = `正在按《${name}》对照每句末字…`;

    try {
      const finals = [...new Set(clauses.map((c) => c.final).filter(Boolean))];
      const unitMap = new Map<string, RhymeUnit[]>();
      await Promise.all(
        finals.map(async (ch) => {
          unitMap.set(ch, (await engine.unitsOf(ch, book)) as RhymeUnit[]);
        }),
      );
      if (token !== rhymeMapToken) return;

      const entries = clauses
        .map((clause, index) => ({ clause, index, units: unitMap.get(clause.final) ?? [] }))
        .filter((e) => e.clause.final);

      const counts = new Map<string, number>();
      for (const e of entries) {
        for (const u of e.units) counts.set(u.id, (counts.get(u.id) ?? 0) + 1);
      }
      let anchorId = '';
      let anchorCount = 0;
      for (const [id, n] of counts) {
        if (n > anchorCount) {
          anchorId = id;
          anchorCount = n;
        }
      }
      if (anchorCount < 2) anchorId = '';
      const anchorUnit = anchorId
        ? entries.flatMap((e) => e.units).find((u) => u.id === anchorId)
        : undefined;

      const charCounts = new Map<string, number>();
      for (const e of entries) charCounts.set(e.clause.final, (charCounts.get(e.clause.final) ?? 0) + 1);
      const repeats = [...charCounts].filter(([, n]) => n > 1);

      rhymeMapSummary.hidden = false;
      rhymeMapSummary.classList.toggle('warn', repeats.length > 0);
      const bits: string[] = [];
      if (anchorUnit && anchorCount >= 2) {
        bits.push(`同韵最多：《${name}》${anchorUnit.label}（${anchorUnit.tone}韵），共 ${anchorCount} 处`);
      } else {
        bits.push('还没有两句落在同一韵部');
      }
      if (repeats.length) {
        bits.push(`韵脚重复：${repeats.map(([ch, n]) => `「${ch}」${n} 次`).join('、')}`);
      }
      rhymeMapSummary.textContent = bits.join(' · ');

      for (const e of entries) {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rm-row';
        const same = !!anchorId && e.units.some((u) => u.id === anchorId);
        if (same) btn.classList.add('same');
        else if (anchorId && e.units.length) btn.classList.add('other');
        btn.title = '跳到这一句，并查它的韵脚';

        const no = document.createElement('span');
        no.className = 'rm-no';
        no.textContent = `第 ${e.index + 1} 句`;

        const text = document.createElement('span');
        text.className = 'rm-text';
        text.textContent = e.clause.text;

        const tail = document.createElement('span');
        tail.className = 'rm-tail';
        const dot = document.createElement('span');
        dot.className = 'rm-dot';
        const ch = document.createElement('span');
        ch.className = 'rm-char';
        ch.textContent = e.clause.final;
        const label = document.createElement('span');
        label.textContent = e.units.length ? e.units.map((u) => u.label).join(' / ') : '韵书未收';
        tail.append(dot, ch, label);

        btn.append(no, text, tail);
        btn.addEventListener('click', () => focusClause(e.clause));
        li.append(btn);
        rhymeMapList.append(li);
      }

      rhymeMapNote.textContent = `每句末字按《${name}》对照。同一圆点颜色表示落在同一韵部；不判断该不该押，词曲韵位另论。`;
    } catch {
      if (token !== rhymeMapToken) return;
      rhymeMapNote.textContent = '韵书数据没有加载成功。刷新页面再试；若仍失败，检查 /prosody/ 下的分片是否部署完整。';
    }
  }

  function focusClause(c: Clause) {
    selectedChar = c.final;
    manualLock = true;
    rhymeInput.value = c.final;
    replaceTarget = { start: c.end - 1, end: c.end, char: c.final };
    bodyInput.focus();
    bodyInput.setSelectionRange(c.start, c.end);
    refreshAll(true);
    activateTab('rhyme');
    renderStrip();
    runRhyme(c.final, true);
    if (matchMedia('(max-width: 62rem)').matches) {
      assistant.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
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
        btn.title = '点击替换句中的字；没有选中位置时只复制';
        btn.addEventListener('click', () => applyCandidate(c.char));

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

  async function applyCandidate(ch: string) {
    const span = replaceTarget;
    if (span && bodyInput.value.slice(span.start, span.end) === span.char) {
      const old = span.char;
      const before = bodyInput.value;
      bodyInput.focus();
      bodyInput.setRangeText(ch, span.start, span.end, 'end');
      lastRhymeChange = { before, after: bodyInput.value };
      $('undoRhyme')!.hidden = false;
      selectedChar = ch;
      rhymeInput.value = ch;
      manualLock = true;
      replaceTarget = { start: span.start, end: span.start + 1, char: ch };
      bodyInput.dispatchEvent(new Event('input', { bubbles: true }));
      renderStrip();
      runRhyme(ch, ch === rhymeCharOf(locateSentence().text)).then(() => {
        setRhymeStatus(`已把「${old}」换成「${ch}」。请重读句意；可以点「撤销这次换字」改回。`);
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(ch);
      setRhymeStatus(`已复制「${ch}」。要替换，先点句中那个字。`);
    } catch {
      rhymeInput.value = ch;
      setRhymeStatus(`已填回输入框：「${ch}」。要替换，先点句中那个字。`);
    }
  }

  $('undoRhyme')!.addEventListener('click', () => {
    if (!lastRhymeChange) return;
    if (bodyInput.value !== lastRhymeChange.after) {
      setRhymeStatus('换字之后正文又有改动，为保留这些文字，没有直接覆盖。可在「推敲」回看稿件。');
      return;
    }
    bodyInput.value = lastRhymeChange.before;
    lastRhymeChange = null;
    $('undoRhyme')!.hidden = true;
    bodyInput.dispatchEvent(new Event('input', { bubbles: true }));
    refreshAll(true);
    setRhymeStatus('已撤销这次换字，正文恢复。');
  });

  $('rhymeBtn')!.addEventListener('click', () => {
    const ch = rhymeInput.value.trim().slice(-1);
    if (!ch) {
      setRhymeStatus('先输入一个句末字。');
      activateTab('rhyme');
      return;
    }
    selectChar(ch, ch === rhymeCharOf(sentence));
  });

  $('rhymeThisBtn')!.addEventListener('click', () => {
    const ch = rhymeCharOf(sentence);
    if (!ch) {
      setRhymeStatus('当前句还没有汉字。');
      return;
    }
    selectChar(ch, true);
  });

  document.querySelectorAll<HTMLButtonElement>('.chip.book').forEach((btn) => {
    btn.addEventListener('click', () => {
      book = btn.dataset.book as RhymeBookKey;
      document.querySelectorAll<HTMLButtonElement>('.chip.book').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      lastAuto = '';
      scheduleRhymeMap();
      const ch = rhymeInput.value.trim().slice(-1) || rhymeCharOf(sentence);
      if (ch) runRhyme(ch, ch === rhymeCharOf(sentence));
    });
  });

  /* ---------- 意象与典故 ---------- */

  type Scored<T> = { item: T; score: number; why: string[] };

  const isImagery = (x: Imagery | Allusion): x is Imagery => 'aliases' in x;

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

  function rank<T extends Imagery | Allusion>(items: T[], browsing = false): Scored<T>[] {
    return items
      .map((item) => ({ item, ...score(item) }))
      .filter((row) => browsing || row.score > 0)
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
      const sub = isImagery(r.item) ? r.item.literal.slice(0, 40) : r.item.book;
      const example =
        isImagery(r.item) && r.item.examples.length
          ? `${r.item.examples[0].line} —— ${r.item.examples[0].poet}`
          : undefined;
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
      : `词表共 ${data.imagery.length} 个意象、${data.allusions.length} 个典故。先选一个情感方向，或直接搜词表。`;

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
      ), true,
    );
    const al = rank(
      data.allusions.filter((x) =>
        [x.name, ...x.variants, ...x.emotions, ...x.useTags, x.meaning, x.book].join('').includes(q),
      ), true,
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
        const imNames = rel.imagery.map((id) => data.imagery.find((x) => x.id === id)?.name).filter(Boolean);
        const alNames = rel.allusions.map((id) => data.allusions.find((x) => x.id === id)?.name).filter(Boolean);
        if (imNames.length) lines.push(`从《${rel.title}》带入意象：${imNames.join('、')}`);
        if (alNames.length) lines.push(`从《${rel.title}》带入典故：${alNames.join('、')}`);
        if (!imNames.length && !alNames.length) lines.push(`从《${rel.title}》带入：这首诗暂时没有关联意象或典故`);
        if (rel.imagery.length && !preselect.imagery) boost.imagery = rel.imagery[0];
        if (rel.allusions.length && !preselect.allusion) boost.allusion = rel.allusions[0];
      }
    }

    const im = data.imagery.find((x) => x.id === preselect.imagery);
    if (im) {
      boost.imagery = im.id;
      lines.push(`已带入意象「${im.name}」：${im.poetic.slice(0, 60)}`);
    }

    const al = data.allusions.find((x) => x.id === preselect.allusion);
    if (al) {
      boost.allusion = al.id;
      lines.push(`已带入典故「${al.name}」：${al.meaning.slice(0, 60)}`);
    }

    if (im || al || preselect.from) {
      recommend();
    }

    const cp = data.cipai.find((x) => x.id === preselect.cipai);
    if (cp) {
      const pill = [...document.querySelectorAll<HTMLAnchorElement>('#cipaiRow .pill')].find((a) =>
        a.textContent!.includes(cp.name),
      );
      pill?.classList.add('on');
      lines.push(`已带入词牌「${cp.name}」：本站只作参考，不校验格律。`);
    }

    if (!lines.length) return;
    recommend();
    const box = document.createElement('div');
    box.className = 'preselect';
    for (const line of lines) {
      const p = document.createElement('p');
      p.textContent = line;
      p.style.margin = '0.2rem 0';
      box.append(p);
    }
    preselectBox.append(box);

    if (preselect.imagery || preselect.allusion || preselect.from) {
      activateTab('lex');
      if (matchMedia('(max-width: 62rem)').matches) {
        assistant.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    }
  }

  /* ---------- 起兴 ---------- */

  const CONSTRAINTS = ['五言四句', '七言四句', '写两句就够', '长短句，句数不限'];
  let lastInspire = '';

  function pick<T>(arr: T[]): T | undefined {
    return arr.length ? arr[Math.floor(Math.random() * arr.length)] : undefined;
  }

  function shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function inspire() {
    const pools = data.groups
      .map((g) => ({
        g,
        im: data.imagery.filter((x) => [...x.emotions, ...x.useTags].some((t) => g.tags.includes(t))),
        al: data.allusions.filter((x) => [...x.emotions, ...x.useTags].some((t) => g.tags.includes(t))),
      }))
      .filter((p) => p.im.length || p.al.length);

    if (!pools.length) {
      inspireOut.textContent = '词表还没有可用条目。';
      return;
    }

    let pool = pick(pools)!;
    for (let i = 0; i < 4 && pool.g.label === lastInspire; i++) pool = pick(pools)!;
    lastInspire = pool.g.label;

    const imagery = shuffle([...pool.im]).slice(0, 2);
    const allusion = pick(pool.al);
    const constraint = pick(CONSTRAINTS)!;

    inspireOut.innerHTML = '';
    const line = document.createElement('p');
    line.className = 'inspire-line';
    line.append(document.createTextNode('写「'));
    const strong = document.createElement('strong');
    strong.textContent = pool.g.label;
    line.append(strong, document.createTextNode('」'));
    const tag = document.createElement('span');
    tag.className = 'constraint';
    tag.textContent = constraint;
    line.append(tag);
    inspireOut.append(line);

    const buildInspireGroup = (
      title: string,
      cls: string,
      entries: { href: string; name: string; detail: string }[],
    ) => {
      if (!entries.length) return;
      const grp = document.createElement('div');
      grp.className = `inspire-group ${cls}`;
      const heading = document.createElement('p');
      heading.className = 'inspire-group-title';
      heading.textContent = title;
      grp.append(heading);

      const chips = document.createElement('div');
      chips.className = 'inspire-chips';
      for (const entry of entries) {
        const box = document.createElement('div');
        box.className = 'inspire-item';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'inspire-chip';
        btn.setAttribute('aria-expanded', 'false');
        btn.textContent = entry.name;

        const detail = document.createElement('p');
        detail.className = 'inspire-detail';
        detail.hidden = true;
        detail.append(document.createTextNode(entry.detail.slice(0, 96) + (entry.detail.length > 96 ? '…' : ' ')));
        const link = document.createElement('a');
        link.href = entry.href;
        link.textContent = '看完整词条 →';
        detail.append(link);

        btn.addEventListener('click', () => {
          const open = detail.hidden;
          detail.hidden = !open;
          btn.setAttribute('aria-expanded', String(open));
        });
        box.append(btn, detail);
        chips.append(box);
      }
      grp.append(chips);
      inspireOut.append(grp);
    };

    buildInspireGroup(
      '可借意象',
      'is-imagery',
      imagery.map((x) => ({ href: x.href, name: x.name, detail: x.poetic })),
    );
    if (allusion) {
      buildInspireGroup('可借典故', 'is-allusion', [{ href: allusion.href, name: allusion.name, detail: allusion.meaning }]);
    }

    const note = document.createElement('p');
    note.className = 'meta';
    note.textContent = '只是引子：点词看一句释义，用不用、怎么用都由你定。';
    inspireOut.append(note);
  }

  $('inspireBtn')!.addEventListener('click', inspire);

  /* ---------- 飞花令 ---------- */

  const FEIHUA_CHARS = ['春', '月', '风', '花', '山', '水', '云', '雨', '酒', '江', '天', '秋', '夜', '雪', '人', '柳'];
  const feihuaCharEl = $('feihuaChar')!;
  const feihuaScoreEl = $('feihuaScore')!;
  const feihuaTimeEl = $('feihuaTime')!;
  const feihuaForm = $<HTMLFormElement>('feihuaForm')!;
  const feihuaInput = $<HTMLInputElement>('feihuaInput')!;
  const feihuaStatus = $('feihuaStatus')!;
  const feihuaHintOut = $('feihuaHintOut')!;
  const feihuaStartBtn = $<HTMLButtonElement>('feihuaStart')!;
  const feihuaHintBtn = $<HTMLButtonElement>('feihuaHint')!;
  const feihuaNextBtn = $<HTMLButtonElement>('feihuaNext')!;

  const hanOnly = (s: string) => s.replace(/[^\u4e00-\u9fff]/g, '');
  let feihuaChar = '春';
  let feihuaScore = 0;
  let feihuaLeft = 60;
  let feihuaTimer = 0;
  let feihuaRunning = false;
  const feihuaUsed = new Set<string>();
  const feihuaHints = new Set<string>();

  function sayFeihua(text: string, tone: 'good' | 'miss' | '') {
    feihuaStatus.textContent = text;
    feihuaStatus.classList.toggle('is-good', tone === 'good');
    feihuaStatus.classList.toggle('is-miss', tone === 'miss');
  }

  function paintFeihuaClock() {
    feihuaScoreEl.textContent = `${feihuaScore} 分`;
    feihuaTimeEl.textContent = `${feihuaLeft} 秒`;
  }

  function setFeihua(char: string) {
    feihuaChar = char;
    feihuaCharEl.textContent = char;
    feihuaInput.placeholder = `输入一句含「${char}」的诗`;
    feihuaInput.value = '';
    feihuaUsed.clear();
    feihuaHints.clear();
    feihuaHintOut.hidden = true;
    feihuaHintOut.textContent = '';
    window.clearInterval(feihuaTimer);
    feihuaRunning = false;
    feihuaLeft = 60;
    feihuaStartBtn.disabled = false;
    paintFeihuaClock();
    sayFeihua(`本令用「${char}」。按「开始计时」，六十秒内能对几句？`, '');
  }

  function startFeihua() {
    if (feihuaRunning) return;
    window.clearInterval(feihuaTimer);
    feihuaRunning = true;
    feihuaLeft = 60;
    feihuaStartBtn.disabled = true;
    paintFeihuaClock();
    sayFeihua('计时开始。写出含令字的诗句，站内查得到加 2 分，库外佳作加 1 分。', '');
    feihuaTimer = window.setInterval(() => {
      feihuaLeft -= 1;
      paintFeihuaClock();
      if (feihuaLeft <= 0) {
        window.clearInterval(feihuaTimer);
        feihuaRunning = false;
        feihuaStartBtn.disabled = false;
        sayFeihua(`时间到，本轮共 ${feihuaScore} 分。可以点「换一个字」再练。`, '');
      }
    }, 1000);
    feihuaInput.focus();
  }

  feihuaForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = feihuaInput.value.trim();
    const line = hanOnly(raw);
    if (line.length < 5) {
      sayFeihua('至少写五个字的一句，再来对令。', 'miss');
      return;
    }
    if (!line.includes(feihuaChar)) {
      sayFeihua(`这句里没有「${feihuaChar}」，换一句。`, 'miss');
      return;
    }
    if (feihuaUsed.has(line)) {
      sayFeihua('这一句刚对过，换一句。', 'miss');
      return;
    }
    if (!feihuaRunning) startFeihua();
    feihuaUsed.add(line);
    const hit = data.lines.find((l) => hanOnly(l.text).includes(line));
    const gain = hit ? 2 : 1;
    feihuaScore += gain;
    paintFeihuaClock();
    sayFeihua(
      hit
        ? `✓ 精编库中有此句，出自《${hit.title}》。+${gain} 分。`
        : `✓ 对上了，先计 +1 分（正在核验 9 万首经典语料库…）。`,
      'good',
    );
    if (!hit) {
      findLineInCorpus(line)
        .then((cHit) => {
          if (cHit) {
            feihuaScore += 1;
            paintFeihuaClock();
            sayFeihua(`✓ 命中 9 万首经典语料库 · ${cHit.tag} · ${cHit.author}《${cHit.title}》！补齐共 +2 分。`, 'good');
          } else {
            sayFeihua('✓ 对上了，经典语料库暂未收此句（按库外佳句计 +1 分）。', 'good');
          }
        })
        .catch(() => {});
    }
    feihuaInput.value = '';
    feihuaInput.focus();
  });

  feihuaStartBtn.addEventListener('click', startFeihua);

  feihuaNextBtn.addEventListener('click', () => {
    const rest = FEIHUA_CHARS.filter((c) => c !== feihuaChar);
    setFeihua(rest[Math.floor(Math.random() * rest.length)]);
  });

  feihuaHintBtn.addEventListener('click', () => {
    const pool = data.lines.filter((l) => l.text.includes(feihuaChar) && !feihuaHints.has(l.text));
    if (!pool.length) {
      feihuaHintOut.hidden = false;
      feihuaHintOut.textContent = `站内暂时没有含「${feihuaChar}」的句子，换一个字吧。`;
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    feihuaHints.add(pick.text);
    const deducted = feihuaScore > 0;
    if (deducted) feihuaScore -= 1;
    paintFeihuaClock();
    feihuaHintOut.hidden = false;
    feihuaHintOut.textContent = `${pick.text}　——　《${pick.title}》`;
    const note = document.createElement('span');
    note.className = 'meta';
    note.textContent = deducted ? '提示扣 1 分；这一句对令再得分。' : '本次提示不扣分（分数已为 0）。';
    feihuaHintOut.append(note);
  });

  setFeihua('春');

  /* ---------- 限韵小挑战 ---------- */

  const limitOut = $('limitOut')!;
  let limitUnit: { id: string; label: string; tone: string; chars: string } | null = null;

  $('limitBtn')!.addEventListener('click', async () => {
    limitOut.textContent = '正在抽韵部…';
    try {
      const idx = await engine.index(book);
      const pool = idx.units.filter((u) => u.chars.length >= 8);
      const unit = pool[Math.floor(Math.random() * pool.length)] ?? idx.units[0];
      limitUnit = { id: unit.id, label: unit.label, tone: unit.tone, chars: unit.chars };
      const bookName = RHYME_BOOKS.find((b) => b.key === book)?.name ?? '韵书';
      limitOut.replaceChildren();
      const head = document.createElement('span');
      head.className = 'meta';
      head.textContent = `本令：${bookName} · ${unit.label}（${unit.tone}）。可用韵脚如：`;
      const chars = document.createElement('span');
      chars.className = 'limit-chars';
      chars.textContent = [...unit.chars].slice(0, 12).join(' ');
      limitOut.append(head, chars);
    } catch {
      limitOut.textContent = '韵书数据没取到，检查网络后再抽。';
    }
  });

  $('limitCheck')!.addEventListener('click', async () => {
    if (!limitUnit) {
      limitOut.textContent = '先抽一个韵部，再检查。';
      return;
    }
    const cs = splitClauses(bodyInput.value).filter((c) => c.final);
    if (cs.length < 2) {
      limitOut.textContent = '至少写两句，才看得出押不押。';
      return;
    }
    const unit = limitUnit;
    const rows = await Promise.all(
      cs.map(async (c) => ({ final: c.final, ok: (await engine.unitsOf(c.final, book)).some((u) => u.id === unit.id) })),
    );
    const ok = rows.map((r, i) => (r.ok ? i + 1 : 0)).filter(Boolean);
    const miss = rows.map((r, i) => (r.ok ? '' : `第 ${i + 1} 句末字「${r.final}」`)).filter(Boolean);
    const bookName = RHYME_BOOKS.find((b) => b.key === book)?.name ?? '韵书';
    if (!miss.length) {
      limitOut.textContent = `四句都押在「${unit.label}」韵（${bookName}）。韵都对了，接下来才是诗本身。`;
    } else if (!ok.length) {
      limitOut.textContent = `还没有一句落在「${unit.label}」韵（${bookName}）：${miss.join('、')}。`;
    } else {
      limitOut.textContent = `押上的是第 ${ok.join('、')} 句；${miss.join('、')}不在「${unit.label}」韵（${bookName}）。`;
    }
  });

  /* ---------- 诗笺 ---------- */

  function drawVerticalText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    size: number,
    family: string,
    color: string,
    weight = '400',
    tracking = 1.24,
  ) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    [...text].forEach((ch, i) => {
      ctx.fillText(ch, x, y + i * size * tracking);
    });
    return y + [...text].length * size * tracking;
  }

  function drawPaper(ctx: CanvasRenderingContext2D, W: number, H: number, theme: 'paper' | 'moon' | 'vermilion') {
    const t = {
      paper: { bg: '#f6f1e4', fiber: '120, 105, 80', rule: '150, 125, 90', glow: '255, 255, 255' },
      moon: { bg: '#1b232e', fiber: '225, 215, 195', rule: '190, 160, 110', glow: '120, 150, 190' },
      vermilion: { bg: '#f7e9df', fiber: '150, 90, 70', rule: '168, 60, 44', glow: '255, 250, 240' },
    }[theme];

    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, W, H);

    let seed = 20261025;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 1100; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const len = 2 + rand() * 10;
      const alpha = theme === 'moon' ? 0.03 + rand() * 0.05 : 0.015 + rand() * 0.03;
      ctx.strokeStyle = `rgba(${t.fiber}, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + (rand() - 0.5) * 2);
      ctx.stroke();
    }

    const glow = ctx.createRadialGradient(W / 2, H * 0.32, 80, W / 2, H * 0.32, H * 0.8);
    glow.addColorStop(0, `rgba(${t.glow}, ${theme === 'moon' ? 0.2 : 0.55})`);
    glow.addColorStop(1, `rgba(${t.glow}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = `rgba(${t.rule}, 0.55)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(52, 52, W - 104, H - 104);
    ctx.strokeStyle = `rgba(${t.rule}, 0.3)`;
    ctx.lineWidth = 1;
    ctx.strokeRect(66, 66, W - 132, H - 132);
  }

  async function drawCard() {
    const ctx = cardCanvas.getContext('2d');
    if (!ctx) return;
    const W = cardCanvas.width;
    const H = cardCanvas.height;
    const serif = '"Noto Serif SC", "Songti SC", serif';
    const kai = '"LXGW WenKai", "Noto Serif SC", "Songti SC", serif';
    const palette = {
      paper: { ink: '#2f2a23', body: '#26221c', soft: 'rgba(70, 60, 46, 0.72)', faint: 'rgba(70, 60, 46, 0.5)', seal: '#a83c2c', sealInk: 'rgba(255, 248, 238, 0.95)' },
      moon: { ink: '#f2e8d5', body: '#ece1cb', soft: 'rgba(235, 224, 203, 0.75)', faint: 'rgba(235, 224, 203, 0.5)', seal: '#b4452f', sealInk: 'rgba(255, 246, 232, 0.95)' },
      vermilion: { ink: '#3a2620', body: '#33211c', soft: 'rgba(90, 55, 45, 0.72)', faint: 'rgba(90, 55, 45, 0.5)', seal: '#8f2f22', sealInk: 'rgba(255, 246, 232, 0.95)' },
    }[cardTheme];

    try {
      await Promise.all([
        document.fonts.load('700 58px "Noto Serif SC"'),
        document.fonts.load('400 30px "Noto Serif SC"'),
        document.fonts.load('400 46px "LXGW WenKai"'),
      ]);
    } catch {
      /* 字体没加载上就退回系统宋体，不影响出图 */
    }

    drawPaper(ctx, W, H, cardTheme);

    const title = titleInput.value.trim() || '无题';
    const author = authorInput.value.trim();
    const date = dateInput.value ? dateInput.value.replaceAll('-', ' · ') : '';
    const lines = splitClauses(bodyInput.value)
      .map((c) => c.text)
      .flatMap((line) => {
        const chars = [...line];
        if (chars.length <= 16) return [line];
        const out: string[] = [];
        for (let i = 0; i < chars.length; i += 16) out.push(chars.slice(i, i + 16).join(''));
        return out;
      });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 传统诗笺式竖排：题名居右，正文从右往左排，一列一句。
    const titleChars = [...title].length;
    const titleSize = Math.max(34, Math.min(58, Math.floor(500 / Math.max(1, titleChars) / 1.18)));
    const titleEnd = drawVerticalText(ctx, title, W - 148, 168, titleSize, serif, palette.ink, '700');

    const byline = [author, date].filter(Boolean).join('·');
    if (byline) {
      const bySize = Math.max(18, Math.min(26, Math.floor(260 / Math.max(1, [...byline].length) / 1.1)));
      drawVerticalText(ctx, byline, W - 148, titleEnd + 42, bySize, serif, palette.soft, '400', 1.15);
    }

    ctx.fillStyle = palette.seal;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(W - 160, titleEnd + (byline ? 330 : 52), 24, 2);
    ctx.globalAlpha = 1;

    // 先按固定列高折列，再根据列数调字径。超过十二列的长诗只取前十一列，避免小字密排失去笺纸气质。
    const maxRows = 17;
    const columns = lines.flatMap((line) => {
      const chars = [...line];
      if (chars.length <= maxRows) return [line];
      const out: string[] = [];
      for (let i = 0; i < chars.length; i += maxRows) out.push(chars.slice(i, i + maxRows).join(''));
      return out;
    });
    const truncated = columns.length > 12;
    const shown = truncated ? [...columns.slice(0, 11), '……'] : columns;
    const bodySize = shown.length <= 4 ? 54 : shown.length <= 8 ? 46 : 38;
    const rowStep = bodySize * 1.28;
    const colStep = bodySize * 1.52;
    const topY = shown.length <= 4 ? 246 : 216;
    const rightX = W - 282;
    ctx.fillStyle = palette.body;
    ctx.font = `400 ${bodySize}px ${kai}`;
    ctx.textBaseline = 'middle';
    shown.forEach((line, col) => {
      const x = rightX - col * colStep;
      [...line].forEach((ch, row) => {
        ctx.fillText(ch, x, topY + row * rowStep);
      });
    });

    const sealX = 116;
    const sealY = H - 226;
    const sealSize = 104;
    ctx.fillStyle = palette.seal;
    ctx.fillRect(sealX, sealY, sealSize, sealSize);
    ctx.strokeStyle = palette.sealInk;
    ctx.lineWidth = 2;
    ctx.strokeRect(sealX + 7, sealY + 7, sealSize - 14, sealSize - 14);
    ctx.fillStyle = palette.sealInk;
    ctx.font = `700 58px ${serif}`;
    ctx.fillText('观', sealX + sealSize / 2, sealY + sealSize / 2 + 3);

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.soft;
    ctx.font = `700 30px ${serif}`;
    ctx.fillText('观风集', sealX + sealSize + 26, sealY + 46);
    ctx.fillStyle = palette.faint;
    ctx.font = `400 20px ${serif}`;
    ctx.fillText('写于本地 · 未上传', sealX + sealSize + 26, sealY + 78);

    return { truncated };
  }

  $('shareCard')!.addEventListener('click', async () => {
    if (!bodyInput.value.trim()) {
      setStatus('先写几句，再生成诗笺。');
      bodyInput.focus();
      return;
    }
    if (!cardDialog.open) cardDialog.showModal();
    cardNote.textContent = '正在生成…';
    const result = await drawCard();
    cardNote.textContent = result?.truncated
      ? '这首诗较长，诗笺只排了前 19 句；完整作品仍在正文与导出里。图片在本机生成，不会上传。'
      : '图片在你这台设备上生成，不会上传。';
  });

  $('cardClose')!.addEventListener('click', () => cardDialog.close());
  cardDialog.addEventListener('click', (e) => {
    if (e.target === cardDialog) cardDialog.close();
  });

  const savedTheme = localStorage.getItem('gfj.cardTheme');
  if (savedTheme === 'moon' || savedTheme === 'vermilion' || savedTheme === 'paper') cardTheme = savedTheme;
  const themeButtons = [...document.querySelectorAll<HTMLButtonElement>('.card-themes button')];
  for (const btn of themeButtons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.theme === cardTheme));
    btn.addEventListener('click', async () => {
      const next = btn.dataset.theme;
      if (next !== 'paper' && next !== 'moon' && next !== 'vermilion') return;
      cardTheme = next;
      localStorage.setItem('gfj.cardTheme', next);
      for (const b of themeButtons) b.setAttribute('aria-pressed', String(b === btn));
      if (!cardDialog.open || !bodyInput.value.trim()) return;
      cardNote.textContent = '正在换底色…';
      const result = await drawCard();
      cardNote.textContent = result?.truncated
        ? '这首诗较长，诗笺只排了前 19 句；完整作品仍在正文与导出里。图片在本机生成，不会上传。'
        : '图片在你这台设备上生成，不会上传。';
    });
  }

  $('cardDownload')!.addEventListener('click', () => {
    const name = (titleInput.value.trim() || '无题').replace(/[\\/:*?"<>|]/g, '');
    cardCanvas.toBlob((blob) => {
      if (!blob) {
        cardNote.textContent = '生成图片失败，换一个浏览器再试。';
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${name}-诗笺.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      cardNote.textContent = '已生成 PNG。浏览器会问你存到哪里。';
    }, 'image/png');
  });

  /* ---------- 专注模式与快捷键 ---------- */

  function setFocus(on: boolean) {
    document.body.classList.toggle('writing-focus', on);
    focusBtn.setAttribute('aria-pressed', String(on));
    focusBtn.textContent = on ? '退出专注' : '专注';
    if (on) {
      bodyInput.focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  focusBtn.addEventListener('click', () => setFocus(!document.body.classList.contains('writing-focus')));

  document.addEventListener('keydown', (e) => {
    if (cardDialog.open) return;
    if (e.key === 'Escape' && document.body.classList.contains('writing-focus')) {
      setFocus(false);
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      ($('saveDraft') as HTMLButtonElement).click();
    }
  });

  /* ---------- 启动 ---------- */

  journey = initWritingJourney({
    getText: () => bodyInput.value,
    setText: (text) => {
      bodyInput.value = text;
      bodyInput.dispatchEvent(new Event('input', { bubbles: true }));
      refreshAll(true);
    },
    changed: scheduleAutosave,
    focusBody: () => {
      bodyInput.focus({ preventScroll: true });
      $('composePanel')!.scrollIntoView({ block: 'start' });
    },
    useEmotion: (emotion) => {
      request = emotion;
      requestTags = data.groups.find((g) => g.label === emotion)?.tags || [emotion];
      document.querySelectorAll<HTMLButtonElement>('[data-emotion]').forEach((button) => {
        button.classList.toggle('on', button.dataset.emotion === emotion);
      });
      recommend();
      activateTab('revision');
    },
  });
  const restored = restoreWorkbench();
  journey.restore(savedWorkbench, restored);
  if (params.get('scene') === 'farewell' && $('journeyGuide')!.hidden) {
    $('toggleJourney')!.click();
  }
  if (savedWorkbench.context?.route) {
    const emotion = savedWorkbench.context.tone === '开阔' ? '旷达' : '离别';
    document.querySelector<HTMLButtonElement>(`[data-emotion="${emotion}"]`)?.click();
    activateTab('revision');
  }

  for (const el of [titleInput, authorInput, dateInput, bodyInput]) {
    el.addEventListener('input', scheduleAutosave);
  }
  bodyInput.addEventListener('input', scheduleSentence);
  bodyInput.addEventListener('input', () => journey.refresh());
  window.addEventListener('pagehide', persistWorkbench);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persistWorkbench(); });
  for (const ev of ['keyup', 'click', 'select', 'focus'] as const) {
    bodyInput.addEventListener(ev, scheduleSentence);
  }

  if (!restored) {
    setStatus('写完会自动存在这台设备上');
    if (!dateInput.value) dateInput.value = todayValue();
  }
  refreshAll(true);
  recommend();
  applyPreselect();
  inspire();
}
