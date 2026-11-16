#!/usr/bin/env node
/**
 * 古诗文网「古籍」整书章节里切出教材选段，补齐作者页与教材目录都没有的篇目。
 *   node scripts/fetch-guwen-books.mjs
 *
 * 只取公版原文。产物写进 .cache/guwen/<学段>/<id>.json，格式与 fetch-guwen.mjs 一致。
 * 章节页地址先存 .cache/guwen-books/，重跑不再请求。
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const DIR = path.join(root, '.cache', 'guwen-books');
fs.mkdirSync(DIR, { recursive: true });
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let requests = 0;
async function get(url, file) {
  const f = path.join(DIR, file);
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' }, signal: AbortSignal.timeout(25000) });
      if (r.ok) {
        const h = await r.text();
        fs.writeFileSync(f, h);
        requests++;
        await sleep(300);
        return h;
      }
    } catch {}
    await sleep(800 * (i + 1));
  }
  throw new Error(`取不到 ${url}`);
}

/** splitIndent：教材同步页把几则语录排在同一个 contson 里，靠全角空格缩进分隔 */
function paragraphs(html, splitIndent = false) {
  const m = html.match(/<div class="contson"[^>]*>([\s\S]*?)<\/div>/);
  if (!m) return [];
  const s = m[1]
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
  return s.split(splitIndent ? /\n|　{2,}/ : /\n/).map((x) => x.replace(/[　\s]+/g, '').trim()).filter(Boolean);
}

/** 整书目录：册次标题 + 节次链接 */
function sections(html) {
  const out = [];
  let chapter = '';
  const re = /<div class="bookMl"><strong>([\s\S]*?)<\/strong><\/div>|href="(\/guwen\/bookv_[a-z0-9]+\.aspx)"[^>]*>([\s\S]{0,30}?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[1]) { chapter = m[1].replace(/<[^>]+>/g, '').trim(); continue; }
    out.push({ chapter, label: m[3].replace(/<[^>]+>/g, '').trim(), href: `https://www.gushiwen.cn${m[2]}` });
  }
  return [...new Map(out.map((x) => [x.href, x])).values()];
}

const BOOKS = {
  列子: 'book_69c502d5c006',
  吕氏春秋: 'book_b59f91268b84',
  孟子: 'book_9b11ea1dfd91',
  庄子: 'book_f38f3b211c76',
  礼记: 'book_09514c5b00f8',
  论语: 'book_1bd76a1c3d01',
};

/** 从一段散文里按起止标记切出选段；跨段时按段收，末段截到 end */
function cut(lines, start, end) {
  const i = lines.findIndex((l) => l.includes(start));
  if (i < 0) throw new Error(`找不到起句「${start}」`);
  const out = [];
  for (let k = i; k < lines.length; k++) {
    let l = lines[k];
    if (k === i) l = l.slice(l.indexOf(start));
    const e = l.indexOf(end);
    if (e >= 0) { out.push(l.slice(0, e + end.length)); return out; }
    out.push(l);
  }
  throw new Error(`找不到结句「${end}」`);
}

const stripVariants = (lines) => {
  const variants = [];
  const kept = lines.map((l) => l.replace(/[（(][^（）()]{0,40}(?:一作|部分教材|教材无|通：|同：)[^（）()]{0,40}[）)]/g, (m) => { variants.push(m); return ''; }));
  return { lines: kept.filter(Boolean), variants };
};

async function chapterLines(book, chapter, label) {
  const index = await get(`https://www.gushiwen.cn/guwen/${BOOKS[book]}.aspx`, `${book}-index.html`);
  const all = sections(index);
  // 子书按「章名」直接做链接文字（列子·天瑞第一）；孟子另有册次标题 + 第 N 节两级
  const sec = all.find((s) => s.chapter === chapter && s.label === label) ?? all.find((s) => s.label === chapter);
  if (!sec) throw new Error(`${book} 找不到「${chapter}${label ? ' ' + label : ''}」`);
  const file = `${book}-${chapter}${label ? '-' + label : ''}.html`;
  return { lines: paragraphs(await get(sec.href, file)), url: sec.href };
}

/** 一个 part 要么是古籍章节（book/chapter/label），要么是单篇页（url；教材合编页常把几则排在同一页） */
async function sourceLines(p) {
  if (!p.url) return chapterLines(p.book, p.chapter, p.label);
  const id = p.url.match(/shiwenv_([a-z0-9]+)\.aspx/)?.[1] ?? p.name;
  return { lines: paragraphs(await get(p.url, `page-${id}.html`), true), url: p.url };
}

/** 一条产出 = 一个清单 id。parts 按顺序拼成合编选篇 */
const TARGETS = [
  {
    id: 'qirenyoutian', stage: '初中', title: '杞人忧天', author: '佚名', grade: '七年级上册',
    parts: [{ book: '列子', chapter: '天瑞第一', start: '杞国有人忧天地崩坠', end: '其人舍然大喜，晓之者亦舍然大喜。' }],
    note: '选自《列子·天瑞》。教材题作《杞人忧天》，古籍原文无题。底本异文：古籍作「晓者曰：地积块耳」，统编教材作「晓之者曰：地，积块耳」，义同；本站正文从古籍本。',
  },
  {
    id: 'boyaguqin', stage: '小学', title: '伯牙鼓琴', author: '佚名', grade: '六年级上册',
    parts: [{ book: '吕氏春秋', chapter: '孝行览第二', start: '伯牙鼓琴', end: '以为世无足复为鼓琴者。' }],
    note: '《列子·汤问》另有一则文字不同的伯牙子期故事（「峨峨兮若泰山」「洋洋兮若江河」），教材取的是《吕氏春秋》这一则。',
  },
  {
    id: 'gurentandushu', stage: '小学', title: '古人谈读书', author: '佚名', grade: '五年级上册',
    parts: [
      { name: '古人谈读书（《论语》五则、朱熹）', url: 'https://www.gushiwen.cn/shiwenv_04f7c4ccfa13.aspx', whole: true },
      { name: '盖士人读书', url: 'https://www.gushiwen.cn/shiwenv_9696661c3d68.aspx', whole: true, tail: '(——【清】曾国藩)' },
    ],
    note: '教材由三部分合成：《论语》数则、朱熹《训学斋规》「读书有三到」、曾国藩《曾文正公家书》「盖士人读书」。古诗文网的《古人谈读书》页只收前两部分，第三部分另见其曾国藩名下《盖士人读书》，本站合为一篇并补齐出处署名。《论语》部分本站取五则；旧版教材另有「学如不及，犹恐失之」一则，今本未收。',
  },
  {
    id: 'mengzi3', stage: '初中', title: '《孟子》三则', author: '孟子', grade: '九年级下册',
    parts: [
      { book: '孟子', chapter: '告子章句上', label: '第十节', head: '鱼我所欲也', start: '鱼，我所欲也', end: '此之谓失其本心。' },
      { book: '孟子', chapter: '滕文公章句下', label: '第二节', head: '富贵不能淫', start: '景春曰', end: '此之谓大丈夫。”' },
      { book: '孟子', chapter: '告子章句下', label: '第十五节', head: '生于忧患，死于安乐', start: '舜发于畎亩之中', end: '然后知生于忧患而死于安乐也。' },
    ],
    note: '课标附录把三章合称《孟子》三则。统编教材分收：《鱼我所欲也》在九年级下册，《富贵不能淫》《生于忧患，死于安乐》在八年级下册《孟子》二则。此处按课标顺序合为一篇，各章前标出章名。',
  },
  {
    id: 'xiaoyaoyou', stage: '高中', title: '逍遥游', author: '庄子', grade: '选择性必修下册',
    parts: [{ book: '庄子', chapter: '逍遥游第一', start: '惠子谓庄子曰', end: '则夫子犹有蓬之心也夫' }],
    note: '教材节选《庄子·逍遥游》末段「五石之瓠」寓言。逍遥游篇内有两处「惠子谓庄子曰」，前一处即大瓠，后一处是樗树，故按首次出现切起。',
  },
  {
    id: 'daxue', stage: '高中', title: '大学', author: '佚名', grade: '选择性必修上册',
    parts: [{ book: '礼记', chapter: '大学第四十二', start: '大学之道', end: '壹是皆以修身为本' }],
    note: '教材节选《礼记·大学》开头「三纲八目」一段，非全篇。',
  },
  {
    id: 'zhongyong', stage: '高中', title: '中庸', author: '佚名', grade: '选择性必修上册',
    parts: [
      { book: '礼记', chapter: '中庸第三十一', start: '喜怒哀乐之未发', end: '万物育焉' },
      { book: '礼记', chapter: '中庸第三十一', start: '博学之', end: '虽柔必强' },
    ],
    note: '教材节选《礼记·中庸》两段不相连的文字：「喜怒哀乐之未发」至「万物育焉」，与「博学之」至「虽柔必强」。两段之间原文尚有大段，一刀切会把它一起收进来，故分两次切。',
  },
  {
    id: 'liyun', stage: '高中', title: '礼运', author: '佚名', grade: '选择性必修下册',
    parts: [{ book: '礼记', chapter: '礼运第九', start: '大道之行也', end: '是谓大同' }],
    note: '教材节选《礼记·礼运》「大同」一段。初中八年级下册《大道之行也》即此段，两处同源。',
  },
  {
    id: 'jishi-jiangfanjueyu', stage: '高中', title: '季氏将伐颛臾', author: '佚名', grade: '必修下册',
    parts: [{ book: '论语', chapter: '季氏篇第十六', start: '季氏将伐颛臾', end: '而在萧墙之内也' }],
    note: '出《论语·季氏》首章，古籍原无题，教材以首句为题。',
  },
];

for (const t of TARGETS) {
  const lines = [];
  const variants = [];
  const urls = [];
  for (const p of t.parts) {
    const { lines: raw, url } = await sourceLines(p);
    const piece = p.whole ? raw : cut(raw, p.start, p.end);
    if (p.tail && piece.length) piece[piece.length - 1] += p.tail;
    const s = stripVariants(piece);
    variants.push(...s.variants);
    if (p.head) lines.push(p.head);
    lines.push(...s.lines);
    urls.push(url);
  }
  const partName = (p) => p.name ?? `${p.book}·${p.chapter}${p.label ? p.label : ''}`;
  const rec = {
    id: t.id, title: t.title, author: t.author,
    fetchedTitle: t.parts.map(partName).join(' + '),
    sourceLabels: t.parts.map((p) => `古诗文网${p.url ? '' : '古籍'}·${partName(p)}（公版原文）`),
    candidateId: `book:${t.id}`, url: urls[0], urls, lines, variants, chars: lines.join('').length, grade: t.grade, note: t.note,
  };
  const out = path.join(root, '.cache', 'guwen', t.stage);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `${t.id}.json`), JSON.stringify(rec, null, 2));
  console.log(`✓ ${t.title}（${t.grade}）${lines.length} 段 / ${rec.chars} 字 ← ${rec.fetchedTitle}`);
  if (variants.length) console.log(`  夹注：${variants.join('；')}`);
}
console.log(`\n新请求 ${requests} 次（章节页已缓存则不请求）`);