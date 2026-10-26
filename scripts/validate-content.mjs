#!/usr/bin/env node
/**
 * 内容层校验器（不依赖 Vite/Astro，可在任何环境跑）
 * 检查：YAML 能否解析、必填字段、正文标注锚点是否命中、词条引用是否存在、
 *      反向链接与 related 是否存在、依据与讲解链接格式、内链是否有对应页面、
 *      中文正文里是否混进了英文单词。
 */
import fs from 'node:fs';
import path from 'node:path';
import { load as yamlLoad } from 'js-yaml';

const root = process.cwd();
const pages = fs.readdirSync(path.join(root, 'src/pages'), { recursive: true }).filter((f) => String(f).endsWith('.astro'));
const has = (p) => pages.some((f) => String(f) === p);

let errors = 0;
let warnings = 0;
const fail = (where, msg) => {
  errors++;
  console.log(`✗ ${where} ${msg}`);
};
const warn = (where, msg) => {
  warnings++;
  console.log(`! ${where} ${msg}`);
};

function readAll(dir) {
  const abs = path.join(root, 'content', dir);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const raw = fs.readFileSync(path.join(abs, f), 'utf8');
      const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
      if (!m) {
        fail(`${dir}/${f}`, '没有 YAML frontmatter');
        return null;
      }
      let data;
      try {
        data = yamlLoad(m[1]);
      } catch (e) {
        fail(`${dir}/${f}`, `YAML 解析失败：${e.message}`);
        return null;
      }
      return { id: f.replace(/\.md$/, ''), file: `${dir}/${f}`, data, body: m[2] };
    })
    .filter(Boolean);
}

const collections = {
  poems: readAll('poems'),
  poets: readAll('poets'),
  imagery: readAll('imagery'),
  allusions: readAll('allusions'),
  cipai: readAll('cipai'),
};
const ids = Object.fromEntries(Object.entries(collections).map(([k, v]) => [k, new Set(v.map((e) => e.id))]));

/** 用户可见内容里不能出现开发备注 / 内部阶段名 */
const BANNED_TERMS = [
  { re: /frontmatter/i, label: 'frontmatter' },
  { re: /\bM[1-5]\b/, label: 'M1–M5 内部阶段名' },
  { re: /\b(?:TODO|FIXME)\b/, label: 'TODO/FIXME' },
  { re: /待补深链/, label: '待补深链' },
  { re: /讲解待人工挑选/, label: '讲解待人工挑选' },
];
for (const list of Object.values(collections)) {
  for (const e of list) {
    const visible = JSON.stringify(e.data) + '\n' + e.body;
    for (const t of BANNED_TERMS) {
      if (t.re.test(visible)) fail(e.file, `读者可见内容里出现了内部备注「${t.label}」，请改成读者能懂的话，或移到 docs/`);
    }
  }
}

/** 同一首诗不能有两条同题记录；例句必须真的出现在所引诗里 */
const titleSeen = new Map();
const poemText = new Map();
const normLine = (v) => String(v).replace(/[，。？！、；：「」『』《》〈〉·・\s]/g, '');
for (const p of collections.poems) {
  const t = p.data.title;
  if (titleSeen.has(t)) fail(p.file, `与 ${titleSeen.get(t)} 重复同题「${t}」`);
  else titleSeen.set(t, p.file);
  poemText.set(p.id, (p.data.body ?? []).map((l) => normLine(l.text)).join(''));
}
for (const kind of ['imagery', 'allusions']) {
  for (const e of collections[kind]) {
    for (const x of e.data.examples ?? []) {
      if (!x.poemId) continue;
      const body = poemText.get(x.poemId);
      if (body !== undefined && !body.includes(normLine(x.line))) {
        fail(e.file, `例句在所引诗里找不到：${x.poemId}「${x.line}」`);
      }
    }
  }
}


/** 与 src/lib/marks.ts 相同的锚点解析逻辑 */
function findNth(text, needle, nth) {
  let idx = -1;
  for (let n = 0; n < nth; n++) {
    idx = text.indexOf(needle, idx + 1);
    if (idx === -1) return -1;
  }
  return idx;
}

// place（地名）还没有独立内容集合，只能校验 note 是否存在，不做引用校验
const refTypeToCollection = { imagery: 'imagery', allusion: 'allusions', poet: 'poets', cipai: 'cipai' };

for (const p of collections.poems) {
  const d = p.data;
  for (const field of ['title', 'dynasty', 'form', 'source', 'body']) {
    if (d[field] === undefined) fail(p.file, `缺字段 ${field}`);
  }
  if (!Array.isArray(d.body) || !d.body.length) {
    fail(p.file, 'body 为空');
    continue;
  }
  const authorId = typeof d.author === 'string' ? d.author : d.author?.id;
  if (!authorId || !ids.poets.has(authorId)) fail(p.file, `作者引用不存在：${authorId}`);
  if (d.cipai && !ids.cipai.has(d.cipai)) fail(p.file, `词牌引用不存在：${d.cipai}`);

  let marks = 0;
  let tongjia = 0;
  for (const line of d.body) {
    if (!line.text) {
      fail(p.file, '有一行没有 text');
      continue;
    }
    for (const mk of line.marks ?? []) {
      marks++;
      const at = findNth(line.text, mk.on, mk.nth ?? 1);
      if (at === -1) fail(p.file, `标注锚点没命中：「${mk.on}」不在句子里 → ${line.text}`);
      if (mk.type === 'tongjia') {
        tongjia++;
        if (!mk.into || !mk.pinyin) fail(p.file, `通假字「${mk.on}」缺 into 或 pinyin`);
      }
      const col = refTypeToCollection[mk.type];
      if (col && mk.ref && !ids[col].has(mk.ref)) fail(p.file, `${mk.type} 引用不存在：${mk.ref}`);
      if (col && !mk.ref && !mk.note) fail(p.file, `${mk.type} 标注既没有 ref 也没有 note`);
      if (mk.type === 'place' && !mk.note) fail(p.file, `地名标注「${mk.on}」缺 note`);
    }
  }

  for (const key of ['imagery', 'allusions', 'poems']) {
    for (const id of d.related?.[key] ?? []) {
      if (!ids[key].has(id)) fail(p.file, `related.${key} 引用不存在：${id}`);
    }
  }

  for (const e of d.evidence ?? []) {
    if (!/^https?:\/\//.test(e.url)) fail(p.file, `依据链接格式不对：${e.url}`);
  }
  for (const c of d.commentary ?? []) {
    if (!/^https?:\/\//.test(c.url)) fail(p.file, `讲解链接格式不对：${c.url}`);
    if (!/(bilibili|youtube|cctv|sou-yun|163|jinrishici|ximalaya|zdic|gushiwen|ctext|shidianguji)/.test(c.url)) {
      warn(p.file, `讲解链接来源非常规：${c.url}`);
    }
  }

  const cn = [d.background ?? '', ...(d.translation ?? []), ...(d.appreciation ?? []).map((a) => a.text ?? ''), ...(d.notes ?? []).map((n) => n.text ?? ''), ...d.body.flatMap((l) => [l.gloss ?? '', ...(l.marks ?? []).map((m) => m.note ?? '')])].join(' ');
  const leaks = cn.match(/[A-Za-z]{4,}/g) ?? [];
  if (leaks.length) warn(p.file, `中文正文里疑似混入英文：${[...new Set(leaks)].join(', ')}`);
  console.log(`  ${p.file}：${d.body.length} 句，${marks} 处标注（含 ${tongjia} 处通假），状态 ${d.status}`);
}

for (const e of collections.poets) {
  if (!e.data.name || !e.data.bio) fail(e.file, '缺 name 或 bio');
  if (e.data.selectedPoems && !e.data.selectedPoems.every((id) => ids.poems.has(id))) fail(e.file, `selectedPoems 有失效 id`);
}
for (const e of collections.imagery) {
  if (!e.data.name || !e.data.literal || !e.data.poetic) fail(e.file, '缺 name/literal/poetic');
  for (const x of e.data.examples ?? []) { if (x.poemId && !ids.poems.has(x.poemId)) fail(e.file, `例句指向不存在的诗：${x.poemId}`); if (!x.poemId && !x.poemTitle) warn(e.file, `例句「${x.line.slice(0,12)}」既无 poemId 也无 poemTitle`); }
}
for (const e of collections.allusions) {
  if (!e.data.name || !e.data.meaning || !e.data.source?.book) fail(e.file, '缺 name/meaning/source.book');
  for (const x of e.data.examples ?? []) { if (x.poemId && !ids.poems.has(x.poemId)) fail(e.file, `例句指向不存在的诗：${x.poemId}`); if (!x.poemId && !x.poemTitle) warn(e.file, `例句「${x.line.slice(0,12)}」既无 poemId 也无 poemTitle`); }
}
for (const e of collections.cipai) {
  if (!e.data.name || !e.data.intro) fail(e.file, '缺 name/intro');
  for (const r of e.data.representative ?? []) if (!ids.poems.has(r.poemId)) fail(e.file, `代表作指向不存在的词：${r.poemId}`);
}

/** 站点页面是否齐（内链不会 404） */
for (const need of ['index.astro', 'search.astro', 'browse.astro', 'write.astro', 'collection.astro', 'settings.astro', '404.astro', path.join('poems', '[id].astro'), path.join('poets', '[id].astro'), path.join('imagery', '[id].astro'), path.join('allusions', '[id].astro'), path.join('cipai', '[id].astro')]) {
  if (!has(need)) fail('src/pages', `缺少页面 ${need}`);
}

console.log(`\n统计：诗 ${ids.poems.size}、作者 ${ids.poets.size}、意象 ${ids.imagery.size}、典故 ${ids.allusions.size}、词牌 ${ids.cipai.size}`);
console.log(errors ? `✗ ${errors} 个错误、${warnings} 个提醒` : `✓ 全部通过（${warnings} 个提醒）`);
process.exit(errors ? 1 : 0);
