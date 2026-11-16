#!/usr/bin/env node
/**
 * 教材覆盖率审计：清单每篇 → 是否已入库 / 是否有本站讲解。
 * 按标题归一化匹配（去《》·・空格与括号标点），并按作者消歧（同题不同人，如两首《浣溪沙》）。
 * 不按文件 id 匹配：id 口径会把缺口虚报（实测差 10 篇）。
 *
 * 默认只报告、不报错，挂进 npm run verify 作为证据；
 * 内容冻结时用 `node scripts/audit-textbook.mjs --require-full`，有缺口即退出码 1。
 */
import fs from 'node:fs';
import path from 'node:path';
import { load as yamlLoad } from 'js-yaml';

const root = process.cwd();
const requireFull = process.argv.includes('--require-full');

const norm = (s) =>
  String(s)
    .replace(/[《》〈〉「」『』·・．.、，,；;：:！!？?（）()\[\]【】\s]/g, '')
    .trim();

function readDir(dir) {
  const abs = path.join(root, 'content', dir);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const raw = fs.readFileSync(path.join(abs, f), 'utf8');
      const m = raw.match(/^---\n([\s\S]*?)\n---/);
      return { id: f.replace(/\.md$/, ''), data: m ? yamlLoad(m[1]) : null };
    })
    .filter((x) => x.data);
}

const poems = readDir('poems');
const poets = readDir('poets');
const poetName = (a) => {
  const id = typeof a === 'string' ? a : a?.id;
  return poets.find((p) => p.id === id)?.data.name ?? '佚名';
};

const hasExplain = (p) => (p.data.translation?.length ?? 0) > 0 && (p.data.appreciation?.length ?? 0) > 0;

/** 清单条目 → 站内篇目：标题归一化相等或站内标题以其开头，且作者一致。
 *  作者不一致一律不算命中（否则杜牧《赤壁》会误配苏轼《赤壁赋》）；
 *  「佚名」家族（佚名 / 佚名（汉乐府） / 《诗经》等）互相视为同一作者。 */
const authorKey = (name) => {
  const s = String(name);
  return s.includes('佚名') || s.includes('乐府') || s.includes('民歌') ? '佚名' : norm(s);
};
/** 精编层旧 id 与清单 id 不一致的别名 */
const ID_ALIAS = { minnong2: 'minnong-2' };
function matchEntry(entry) {
  const byId = poems.find((p) => p.id === entry.id || p.id === ID_ALIAS[entry.id]);
  if (byId) return byId;
  const t = norm(entry.title);
  const want = authorKey(entry.author);
  const cands = poems.filter((p) => {
    const pt = norm(p.data.title);
    if (pt !== t && !pt.startsWith(t)) return false;
    if (authorKey(poetName(p.data.author)) !== want) return false;
    // 前缀匹配（清单无副题）必须同学段，否则苏轼《江城子》会把密州出猎配到乙卯记梦
    if (pt !== t) {
      const cs = p.data.syllabus?.stage;
      if (cs && entry.stage && cs !== entry.stage) return false;
    }
    return true;
  });
  return cands[0] ?? null;
}

const list = JSON.parse(fs.readFileSync(path.join(root, 'data/教材必背清单.json'), 'utf8')).篇目;
const titleCount = new Map();
for (const x of list) titleCount.set(norm(x.title), (titleCount.get(norm(x.title)) ?? 0) + 1);
const wenyanFile = path.join(root, 'data/小学文言清单.json');
const wenyan = fs.existsSync(wenyanFile) ? JSON.parse(fs.readFileSync(wenyanFile, 'utf8')).篇目 ?? [] : [];

const groups = [
  ...['高中', '初中', '小学'].map((stage) => ({ name: stage, entries: list.filter((x) => x.stage === stage) })),
  { name: '小学文言（自建）', entries: wenyan },
];

let gapTotal = 0;
const lines = [];
// 先全部匹配一遍：初高中共见的篇目（如《论语》十二章）在两个学段都算命中，不算学段错
const matched = groups.map((g) => g.entries.map((e) => ({ e, p: matchEntry(e) })));
const idStages = new Map();
for (const rows of matched) for (const { p } of rows) if (p) idStages.set(p.id, (idStages.get(p.id) ?? 0) + 1);

for (let gi = 0; gi < groups.length; gi++) {
  const g = groups[gi];
  const missing = [];
  const noExplain = [];
  const stageMismatch = [];
  let inStore = 0;
  let explained = 0;
  for (const { e, p } of matched[gi]) {
    if (!p) {
      missing.push(e);
      continue;
    }
    inStore++;
    if (hasExplain(p)) explained++;
    else noExplain.push({ e, p });
    const cs = p.data.syllabus?.stage;
    if (cs && e.stage && cs !== e.stage && idStages.get(p.id) === 1) stageMismatch.push({ e, p, got: cs });
  }
  const gap = missing.length + noExplain.length;
  gapTotal += gap;
  lines.push(`\n【${g.name}】清单 ${g.entries.length} 篇 · 已入库 ${inStore} · 有讲解 ${explained} · 缺口 ${gap}`);
  if (noExplain.length) {
    lines.push(`  已入库但缺讲解 ${noExplain.length}：`);
    for (const { e, p } of noExplain) lines.push(`    - ${e.title}（${e.author}）→ ${p.id}`);
  }
  if (missing.length) {
    lines.push(`  未入库 ${missing.length}：`);
    for (const e of missing) lines.push(`    - ${e.title}（${e.author}）${e.recite ? ' recite:' + e.recite : ''}`);
  }
  if (stageMismatch.length) {
    lines.push(`  ! 学段与清单不一致 ${stageMismatch.length}（需人工核对）：`);
    for (const { e, p, got } of stageMismatch) lines.push(`    - ${e.title}：清单 ${e.stage} / 站内 ${got}（${p.id}）`);
  }
}

const explainedAll = poems.filter(hasExplain).length;
lines.push(`\n合计：站内 ${poems.length} 篇，其中有讲解 ${explainedAll} 篇；清单口径缺口 ${gapTotal} 篇。`);
lines.push(`口径：有讲解 = translation 与 appreciation 均非空；纯原文不计入。`);
console.log(lines.join('\n'));

if (requireFull && gapTotal > 0) {
  console.error(`\n✗ 未达全覆盖：缺口 ${gapTotal} 篇`);
  process.exit(1);
}
if (requireFull) console.log('\n✓ 教材全覆盖达成');