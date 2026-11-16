#!/usr/bin/env node
/**
 * 原文双源闸门：站内正文 / 数据集文本 / 古诗文网公版文本，三者逐篇比对。
 *   node scripts/compare-texts.mjs 高中|初中|小学
 *
 * 只比事实（字数、句数、首尾句），不做语义判断。上一轮 40 篇里 14 篇有截断或脱字，
 * 都是这类差异暴露出来的。报告落 .cache/text-compare-<学段>.json，供逐篇核定。
 * 节选篇（recite 非 full，或站内标了节选）字数少于第二源属正常，单独列出不算错。
 */
import fs from 'node:fs';
import path from 'node:path';
import { load as yamlLoad } from 'js-yaml';

const root = process.cwd();
const stage = process.argv[2];
if (!['高中', '初中', '小学'].includes(stage)) {
  console.error('用法：node scripts/compare-texts.mjs 高中|初中|小学');
  process.exit(1);
}

const entries = JSON.parse(fs.readFileSync(path.join(root, 'data/教材必背清单.json'), 'utf8')).篇目.filter((x) => x.stage === stage);
const wenyanFile = path.join(root, 'data/小学文言清单.json');
if (stage === '小学' && fs.existsSync(wenyanFile)) {
  for (const w of JSON.parse(fs.readFileSync(wenyanFile, 'utf8')).篇目 ?? []) entries.push({ ...w, stage: '小学' });
}
const dataset = JSON.parse(fs.readFileSync(path.join(root, '.cache/k12-poems.json'), 'utf8')).poems;
/** 已核定台账：核到具体字句并写进页内注记的差，不再当未决警报重报 */
const settledFile = path.join(root, 'data/底本核定.json');
const settled = fs.existsSync(settledFile) ? JSON.parse(fs.readFileSync(settledFile, 'utf8')).篇目 ?? {} : {};
const CACHE = path.join(root, '.cache', 'guwen', stage);
const norm = (s) => String(s).replace(/[《》〈〉「」『』·・．.、，,；;：:！!？?（）()\[\]【】\s]/g, '');
const authorKey = (n) => {
  const s = String(n);
  return s.includes('佚名') || s.includes('乐府') || s.includes('民歌') ? '佚名' : norm(s);
};
/** 只留汉字与字母数字，去掉标点与空白，用于字数与内容比对 */
const bare = (s) => String(s).replace(/[^\p{Script=Han}A-Za-z0-9]/gu, '');
const sentences = (s) => String(s).split(/[。！？；]/).filter((x) => bare(x).length > 0);
/** 第二源把校勘夹注夹在句尾（如「(那通：哪)」），不剔掉会凭空多出字数与句数 */
const stripGloss = (s) => String(s).replace(/[（(][^）)]*(?:一作|通|同)[：:][^）)]*[）)]/g, '');

const poems = fs.readdirSync(path.join(root, 'content/poems')).map((f) => {
  const raw = fs.readFileSync(path.join(root, 'content/poems', f), 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---/);
  const d = m ? yamlLoad(m[1]) : null;
  return d ? { id: f.replace(/\.md$/, ''), d } : null;
}).filter(Boolean);
const poets = new Map(fs.readdirSync(path.join(root, 'content/poets')).map((f) => {
  const raw = fs.readFileSync(path.join(root, 'content/poets', f), 'utf8');
  return [f.replace(/\.md$/, ''), raw.match(/^name:\s*(.+)$/m)?.[1]?.trim() ?? ''];
}));
const ID_ALIAS = { minnong2: 'minnong-2' };
const titleCount = new Map();
for (const x of entries) titleCount.set(norm(x.title), (titleCount.get(norm(x.title)) ?? 0) + 1);

function storedFor(it) {
  // 课标附录的合集题名（《庄子》一则等）在清单里标了 aliasOf，正文落在别名指向的那一篇
  for (const a of it.aliasOf ?? []) {
    const p = poems.find((x) => x.id === a);
    if (p) return p;
  }
  const byId = poems.find((p) => p.id === it.id || p.id === ID_ALIAS[it.id]);
  if (byId) return byId;
  const t = norm(it.title);
  const want = authorKey(it.author);
  const series = (titleCount.get(t) ?? 0) > 1;
  return poems.find((p) => {
    const pt = norm(p.d.title);
    if (pt !== t && !pt.startsWith(t)) return false;
    if (series && pt !== t) return false;
    if (authorKey(poets.get(p.d.author) ?? '佚名') !== want) return false;
    const cs = p.d.syllabus?.stage;
    if (pt !== t && cs && cs !== it.stage) return false;
    return true;
  }) ?? null;
}
const dsFor = (it) => {
  const t = norm(it.title);
  const want = authorKey(it.author);
  const same = (x) => authorKey(x.author) === want;
  return dataset.find((x) => x.id === it.id) ?? dataset.find((x) => norm(x.title) === t && x.stage === it.stage && same(x)) ?? dataset.find((x) => norm(x.title) === t && same(x)) ?? null;
};
const dsLines = (x) => (x.fullLinesPunct?.length ? x.fullLinesPunct : x.linesPunct?.length ? x.linesPunct : (x.lines ?? x.fullLines ?? [])).map(String);
const storedLines = (p) => (p.d.body ?? []).map((b) => b.text ?? '');
const cacheFor = (it) => {
  const f = path.join(CACHE, `${it.id}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
};

const rows = [];
for (const it of entries) {
  const p = storedFor(it);
  const ds = dsFor(it);
  const gw = cacheFor(it);
  const A = p ? bare(storedLines(p).join('')) : '';
  const B = ds ? bare(dsLines(ds).join('')) : '';
  const refLines = gw ? gw.lines.map(stripGloss) : ds ? dsLines(ds) : [];
  const C = gw ? bare(refLines.join('')) : '';
  const ref = C || B;
  const refName = C ? '古诗文网' : '数据集';
  const excerpt = it.recite !== 'full' || /节选/.test(p?.d.title ?? '') || (p?.d.notes ?? []).some((n) => /节选/.test(n.text ?? ''));
  const flags = [];
  if (!p) flags.push('未入库');
  if (!ref) flags.push('缺第二源');
  const sa = p ? sentences(storedLines(p).join('')) : [];
  const sr = ref ? sentences(refLines.join('')) : [];
  const headA = bare(sa[0] ?? '');
  const headR = bare(sr[0] ?? '');
  // 同长度且只差一两个字 = 异体字或异文，不是脱字衍字（脱字必然改变字数）
  const nearEq = (x, y) => x.length > 0 && x.length === y.length && [...x].filter((c, i) => c !== y[i]).length <= 2;
  // 首句能在对方全文里找到 = 只是起点不同，或多了小序／宾白／编辑性前缀，不是抓错篇
  // 首句之外还有整句对得上 = 同一篇无疑（小序异文会让首句对不上，但诗句不会）
  const sentOverlap = sa.slice(1).some((s) => bare(s).length >= 6 && ref.includes(bare(s)))
    || sr.slice(1).some((s) => bare(s).length >= 6 && A.includes(bare(s)));
  const headOverlap = Boolean(headA && headR && (ref.includes(headA.slice(0, 12)) || A.includes(headR.slice(0, 12)) || nearEq(headA, headR) || sentOverlap));
  // 站内正文整段落在参照里 = 组诗选篇、节选或参照带小序，都不是底本错
  const partOfRef = Boolean(A && ref && ref.includes(A) && A !== ref);
  // 反过来参照整段落在站内 = 参照只取了其中一章／一支曲，须换更全的源，但不是本站底本错
  const refPartOfA = Boolean(A && ref && A.includes(ref) && A !== ref);
  const wrongRef = Boolean(A && ref && !partOfRef && !refPartOfA && !headOverlap);
  if (wrongRef) flags.push('第二源疑抓错篇');
  else if (partOfRef) flags.push('站内为第二源之一段');
  else if (refPartOfA) flags.push('参照为站内之一段');
  if (p && ref && !wrongRef && !partOfRef) {
    const dLen = A.length - ref.length;
    const tailA = bare(sa.at(-1) ?? '');
    const tailR = bare(sr.at(-1) ?? '');
    const headSame = headA.slice(0, 10) === headR.slice(0, 10) || nearEq(headA, headR);
    const tailSame = tailA.slice(-10) === tailR.slice(-10) || nearEq(tailA, tailR);
    if (A === ref) {
      // 完全一致
    } else if (excerpt && dLen < 0) {
      flags.push(`节选短 ${-dLen} 字`);
    } else if (dLen === 0 && headSame && tailSame && Math.abs(sa.length - sr.length) <= 2) {
      // 字数全同、首尾句对得上：不是脱字衍字，只差句读或一两个异体字
      flags.push(sa.length === sr.length ? '细微异（异体字或异文）' : '细微异（句读之别）');
    } else {
      if (Math.abs(dLen) > Math.max(4, ref.length * 0.02)) flags.push(`字数差 ${dLen > 0 ? '+' : ''}${dLen}（站内 ${A.length} / ${refName} ${ref.length}）`);
      if (sa.length !== sr.length && !excerpt) flags.push(`句数差 ${sa.length - sr.length}（站内 ${sa.length} / ${refName} ${sr.length}）`);
      if (!headSame && !headOverlap) flags.push('首句异');
      if (!excerpt && !tailSame) flags.push('尾句异');
      if (!flags.length) flags.push('细微异（标点或异体字）');
    }
  }
  rows.push({
    id: it.id, title: it.title, author: it.author, recite: it.recite, excerpt,
    stored: p?.id ?? null, storedChars: A.length, datasetChars: B.length, guwenChars: C.length,
    guwenTitle: gw?.fetchedTitle ?? null, guwenUrl: gw?.url ?? null, variants: gw?.variants ?? [],
    flags,
    storedHead: p ? sentences(storedLines(p).join(''))[0]?.slice(0, 24) ?? '' : '',
    refHead: ref ? sentences(refLines.join(''))[0]?.slice(0, 24) ?? '' : '',
    storedTail: p ? sentences(storedLines(p).join('')).at(-1)?.slice(-24) ?? '' : '',
    refTail: ref ? sentences(refLines.join('')).at(-1)?.slice(-24) ?? '' : '',
  });
}

const isSettled = (r) => Boolean(settled[r.id] ?? (r.stored ? settled[r.stored] : null));
const serious = rows.filter((r) => !isSettled(r) && r.flags.some((f) => /字数差|句数差|首句异|尾句异/.test(f)));
const wrongRefs = rows.filter((r) => !isSettled(r) && r.flags.includes('第二源疑抓错篇'));
const parts = rows.filter((r) => r.flags.includes('站内为第二源之一段'));
const minor = rows.filter((r) => r.flags.some((f) => /细微异/.test(f)));
const noSource = rows.filter((r) => r.flags.includes('缺第二源'));
const notStored = rows.filter((r) => r.flags.includes('未入库'));
const excerpts = rows.filter((r) => r.flags.some((f) => /节选短/.test(f)));
const refParts = rows.filter((r) => r.flags.includes('参照为站内之一段'));
const settledRows = rows.filter((r) => isSettled(r) && r.flags.length);

console.log(`【${stage}】清单 ${rows.length} 篇 · 已入库 ${rows.length - notStored.length} · 有第二源 ${rows.length - noSource.length}`);
console.log(`需核定 ${serious.length} 篇（字数/句数/首尾句不一致）：`);
for (const r of serious) console.log(`  - ${r.title}（${r.author}）${r.stored ?? r.id}：${r.flags.join('；')}\n      站内首「${r.storedHead}」尾「${r.storedTail}」\n      参照首「${r.refHead}」尾「${r.refTail}」`);
console.log(`已核定 ${settledRows.length} 篇（结论见 data/底本核定.json，页内有注记，不再当未决警报重报）：${settledRows.map((r) => r.title).join('、')}`);
console.log(`\n标点或异体字细微差异 ${minor.length} 篇：${minor.map((r) => r.title).join('、')}`);
console.log(`站内为第二源之一段 ${parts.length} 篇（组诗选篇或节选，正常）：${parts.map((r) => r.title).join('、')}`);
console.log(`参照为站内之一段 ${refParts.length} 篇（第二源只收了其中一章／一支，须换更全的源，不是本站底本错）：${refParts.map((r) => r.title).join('、')}`);
console.log(`第二源疑抓错篇 ${wrongRefs.length} 篇（须换源重核，不是本站底本错）：`);
for (const r of wrongRefs) console.log(`  - ${r.title}（${r.author}）参照却是《${r.guwenTitle}》 ${r.guwenUrl}\n      站内首「${r.storedHead}」／参照首「${r.refHead}」`);
console.log(`节选短于第二源 ${excerpts.length} 篇（正常）：${excerpts.map((r) => `${r.title}(${r.flags.find((f) => /节选短/.test(f))})`).join('、')}`);
console.log(`缺第二源 ${noSource.length} 篇：${noSource.map((r) => `${r.title}(${r.author})`).join('、')}`);
console.log(`未入库 ${notStored.length} 篇：${notStored.map((r) => r.title).join('、')}`);
const withVariants = rows.filter((r) => r.variants.length);
if (withVariants.length) console.log(`\n第二源带校勘夹注 ${withVariants.length} 篇（已剔除夹注，异文记录在此）：\n${withVariants.map((r) => `  - ${r.title}：${r.variants.join(' ')}`).join('\n')}`);

fs.writeFileSync(path.join(root, '.cache', `text-compare-${stage}.json`), JSON.stringify(rows, null, 2));
console.log(`\n明细：.cache/text-compare-${stage}.json`);