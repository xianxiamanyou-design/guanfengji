#!/usr/bin/env node
/**
 * 从古诗文网（境内、开放、无需登录）取公版原文，作为教材篇目的第二底本。
 *   node scripts/fetch-guwen.mjs 初中|小学|高中 [--pages 6]
 *
 * 只取原文，不取该站的注释、译文、赏析（那些是现代人的著作权作品）。
 * 产物落 gitignored 的 .cache/guwen/<学段>/，供 import-stage 与双源闸门使用。
 * 作者列表页 /shiwens/default.aspx?astr= 同时收诗与文言，详情页 contson 是全文。
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const stage = process.argv[2];
const maxPages = Number(process.argv.includes('--pages') ? process.argv[process.argv.indexOf('--pages') + 1] : 40);
if (!['高中', '初中', '小学'].includes(stage)) {
  console.error('用法：node scripts/fetch-guwen.mjs 高中|初中|小学 [--pages 6]');
  process.exit(1);
}
const OUT = path.join(root, '.cache', 'guwen', stage);
fs.mkdirSync(OUT, { recursive: true });

const entries = JSON.parse(fs.readFileSync(path.join(root, 'data/教材必背清单.json'), 'utf8')).篇目.filter((x) => x.stage === stage);
const wenyanFile = path.join(root, 'data/小学文言清单.json');
if (stage === '小学' && fs.existsSync(wenyanFile)) {
  for (const w of JSON.parse(fs.readFileSync(wenyanFile, 'utf8')).篇目 ?? []) entries.push({ ...w, stage: '小学' });
}
const norm = (s) => String(s).replace(/[《》〈〉「」『』·・．.、，,；;：:！!？?（）()\[\]【】\s]/g, '');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 清单署「佚名」的篇目，该站可能挂在典籍作者名下 */
const AUTHOR_FALLBACK = {
  杞人忧天: ['列子', '佚名'],
  愚公移山: ['列子', '佚名'],
  穿井得一人: ['吕不韦', '佚名'],
  唐雎不辱使命: ['刘向', '佚名'],
  庭中有奇树: ['佚名', '古诗十九首'],
  '得道多助，失道寡助': ['孟子', '佚名'],
  庄子与惠子游于濠梁之上: ['庄子', '佚名'],
  咏雪: ['刘义庆', '佚名'],
  陈太丘与友期行: ['刘义庆', '佚名'],
  孙权劝学: ['司马光', '佚名'],
  活板: ['沈括', '佚名'],
  狼: ['蒲松龄', '佚名'],
  核舟记: ['魏学洢', '佚名'],
  周亚夫军细柳: ['司马迁', '佚名'],
  陈涉世家: ['司马迁', '佚名'],
  卖油翁: ['欧阳修', '佚名'],
  诫子书: ['诸葛亮', '佚名'],
  // 该站署名与清单不同：陶潜→陶渊明，诗经篇目挂「佚名」，典籍篇目挂编者
  桃花源记: ['陶渊明', '陶潜'],
  饮酒: ['陶渊明', '陶潜'],
  归园田居: ['陶渊明', '陶潜'],
  北冥有鱼: ['庄子', '庄周', '佚名'],
  庄子与惠子游于濠梁之上: ['庄子', '庄周', '佚名'],
  杞人忧天: ['列子', '列御寇', '佚名'],
  愚公移山: ['列子', '列御寇', '佚名'],
  两小儿辩日: ['列子', '列御寇', '佚名'],
  大道之行也: ['戴圣', '礼记', '佚名'],
  虽有嘉肴: ['戴圣', '礼记', '佚名'],
  邹忌讽齐王纳谏: ['刘向', '战国策', '佚名'],
  唐雎不辱使命: ['刘向', '战国策', '佚名'],
  木兰辞: ['佚名', '郭茂倩', '乐府诗集'],
  十五从军征: ['佚名', '郭茂倩', '乐府诗集'],
  关雎: ['佚名', '诗经'],
  蒹葭: ['佚名', '诗经'],
  子衿: ['佚名', '诗经'],
  式微: ['佚名', '诗经'],
  '《论语》十二章': ['孔子', '佚名', '论语'],
  古人谈读书: ['佚名', '孔子', '朱熹', '曾国藩'],
  司马光: ['佚名', '脱脱'],
  守株待兔: ['韩非', '韩非子', '佚名'],
  自相矛盾: ['韩非', '韩非子', '佚名'],
  精卫填海: ['佚名', '山海经'],
  王戎不取道旁李: ['刘义庆', '佚名'],
  杨氏之子: ['刘义庆', '佚名'],
  囊萤夜读: ['佚名', '房玄龄'],
  铁杵成针: ['祝穆', '佚名'],
  少年中国说: ['梁启超'],
  伯牙鼓琴: ['佚名', '吕不韦'],
  书戴嵩画牛: ['苏轼', '苏东坡'],
  学弈: ['佚名', '孟子'],
  穿井得一人: ['吕不韦', '佚名'],
  雪梅: ['卢钺', '卢梅坡'],
  画: ['王维', '佚名'],
  竹石: ['郑燮', '郑板桥'],
  相思: ['王维'],
  长相思: ['纳兰性德'],
  春日: ['朱熹'],
  回乡偶书: ['贺知章'],
  行香子: ['秦观'],
  江南: ['佚名', '汉乐府'],
  长歌行: ['佚名', '汉乐府'],
  敕勒歌: ['佚名', '北朝民歌'],
  望洞庭湖赠张丞相: ['孟浩然'],
  满江红: ['秋瑾'],
  '《孟子》三则': ['孟子'],
  '《庄子》一则': ['庄子', '庄周'],
  '《礼记》一则': ['戴圣', '佚名'],
  '《吕氏春秋》一则': ['吕不韦', '佚名'],
  悯农其二: ['李绅'],
  悯农其一: ['李绅'],
  伯牙鼓琴: ['吕不韦', '列子', '佚名'],
};

/** 清单 id 里带着副题线索：同题不同篇（两首《山坡羊》、两首《渔家傲》、两首《己亥杂诗》）
 *  必须靠它区分，否则会把同一首的正文配给两个条目。线索在标题或首句里出现即算命中。 */
const ID_HINT = {
  'bosuanzi-yongmei': '咏梅',
  'bosuanzi-huangzhou': '黄州',
  'bosuanzi-song': '送鲍浩然',
  'yujiaao-tianjie': '天接云涛',
  'yujiaao-qiusi': '塞下秋来',
  'huanxisha-yanque': '一曲新词',
  'huanxisha-qishui': '游蕲水',
  'jiangchengzi-laofeng': '密州出猎',
  'jiangchengzi-yimao': '乙卯',
  'jihai-jimao': '浩荡离愁',
  jihai: '九州生气',
  'jueju-huangli': '两个黄鹂',
  'jueju-chiri': '迟日江山',
  'liangzhouci-wanghan': '葡萄美酒',
  'liangzhouci-wangzhihuan': '黄河远上',
  shanpoyang: '潼关怀古',
  lishanhuaigu: '骊山怀古',
  'minnong-2': '锄禾',
  minnong2: '锄禾',
  jiangnan: '江南可采莲',
  jiangpan: '黄师塔前',
  xiangjianhuan: '无言独上',
  hexinlao: '国脉微如缕',
};

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' }, signal: AbortSignal.timeout(25000) });
      if (r.ok) return await r.text();
      if (r.status === 404) return '';
    } catch {}
    await sleep(800 * (i + 1));
  }
  return '';
}

/** 列表页：一个条目块 = 标题链接 + contson 正文 */
function parseList(html) {
  const out = [];
  const re =/<div id="zhengwen([a-z0-9]+)">([\s\S]*?)(?=<div id="zhengwen|<div class="tool">|$)/g;
  let m;
  while ((m = re.exec(html))) {
    const id = m[1];
    const a = m[2].match(/href="\/(shiwenv|guwenv)_[a-z0-9]+\.aspx"[^>]*>([\s\S]*?)<\/a>/);
    const title = a ? a[2].replace(/<[^>]+>/g, '').trim() : '';
    if (title) out.push({ id, title, href: `https://www.gushiwen.cn/shiwenv_${id}.aspx` });
  }
  return out;
}

/** 详情页正文：保留段落（<br>、</p>、全角空格缩进），去掉标签与校勘夹注 */
function parseText(html) {
  const m = html.match(/<div class="contson"[^>]*>([\s\S]*?)<\/div>/);
  if (!m) return { lines: [], variants: [] };
  let s = m[1]
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'");
  const variants = [...s.matchAll(/[（(][^（）()]{0,40}(?:一作|部分教材|教材无|通：|同：)[^（）()]{0,40}[）)]/g)].map((x) => x[0]);
  s = s.replace(/[（(][^（）()]{0,40}(?:一作|部分教材|教材无|通：|同：)[^（）()]{0,40}[）)]/g, '');
  const lines = s
    .split(/\n|　{2,}/)
    .map((x) => x.replace(/[　\s]+/g, '').trim())
    .filter(Boolean);
  return { lines, variants };
}

const byAuthor = new Map();
for (const it of entries) {
  const names = [it.author, ...(AUTHOR_FALLBACK[it.title] ?? [])].filter((n, i, a) => n && a.indexOf(n) === i);
  for (const n of names) {
    if (!byAuthor.has(n)) byAuthor.set(n, []);
    byAuthor.get(n).push(it);
  }
}

const found = new Map();
const usedCandidates = new Set();
// 复用上一次已取到的缓存，只补没取到的篇目
for (const f of fs.readdirSync(OUT)) {
  if (!f.endsWith('.json')) continue;
  try {
    const j = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
    if (j.lines?.length) {
      found.set(j.id, j);
      if (j.candidateId) usedCandidates.add(j.candidateId);
    }
  } catch {}
}
let requests = 0;

/** 教材目录优先：该站按册次编了教材篇目目录（/gushi/chuzhong.aspx、/wenyan/xiaowen.aspx 等），
 *  标题与详情链接都比作者页准，还自带册次。目录不全的篇目再走作者页兜底。 */
const CATALOGS = { 小学: ['xiaoxue', 'xiaowen'], 初中: ['chuzhong', 'chuwen'], 高中: ['gaozhong', 'gaowen'] };
const CATALOG_URLS = {
  xiaoxue: 'https://www.gushiwen.cn/gushi/xiaoxue.aspx',
  chuzhong: 'https://www.gushiwen.cn/gushi/chuzhong.aspx',
  gaozhong: 'https://www.gushiwen.cn/gushi/gaozhong.aspx',
  xiaowen: 'https://www.gushiwen.cn/wenyan/xiaowen.aspx',
  chuwen: 'https://www.gushiwen.cn/wenyan/chuwen.aspx',
  gaowen: 'https://www.gushiwen.cn/wenyan/gaowen.aspx',
};
function parseCatalog(html) {
  const out = [];
  let grade = '';
  const re = /<div class="bookMl"><strong>([^<]+)<\/strong><\/div>|<span><a href="\/(?:shiwenv|guwenv)_([a-z0-9]+)\.aspx"[^>]*>([^<]+)<\/a>(?:\(([^)]*)\))?<\/span>/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[1]) { grade = m[1]; continue; }
    out.push({ id: m[2], grade, title: m[3], author: m[4] || '', href: `https://www.gushiwen.cn/shiwenv_${m[2]}.aspx` });
  }
  return out;
}
const catalog = [];
for (const name of CATALOGS[stage]) {
  const f = path.join(root, '.cache', `guwen-catalog-${name}.json`);
  if (!fs.existsSync(f)) {
    const html = await get(CATALOG_URLS[name]);
    fs.writeFileSync(f, JSON.stringify(parseCatalog(html), null, 1));
    requests++;
    await sleep(300);
  }
  catalog.push(
    ...JSON.parse(fs.readFileSync(f, 'utf8')).map((c) => ({ ...c, id: c.id ?? c.href.match(/shiwenv_([a-z0-9]+)\.aspx/)?.[1] })),
  );
}

/** 清单标题与该站目录标题不一致的，按目录写法找 */
const TITLE_ALIAS = {
  mulanci: '木兰诗',
  wangdongtinghuzengzhangchengxiang: '望洞庭湖上张丞相',
  minnong2: '悯农二首其二',
  'minnong-2': '悯农二首其二',
  minnong1: '悯农二首其一',
  boyaguqin: '伯牙绝弦',
  xueyi: '学弈',
  'lunyu12-cz': '论语十二章',
  yujiaao: '渔家傲',
  manjianghong: '满江红小住京华',
  'manjianghong-xiaozhujinghua': '满江红小住京华',
  huanggangzhulouji: '黄州新建小竹楼记',
};

async function take(it, c, viaCatalog) {
  const detail = await get(c.href);
  requests++;
  await sleep(300);
  const { lines, variants } = parseText(detail);
  if (!lines.length) return false;
  const hint = ID_HINT[it.id];
  if (hint && !norm(c.title).includes(norm(hint)) && !lines.join('').includes(hint)) return false;
  usedCandidates.add(c.id);
  const rec = {
    id: it.id, title: it.title, author: it.author, fetchedTitle: c.title, candidateId: c.id,
    url: c.href, lines, variants, chars: lines.join('').length,
  };
  if (viaCatalog && c.grade) rec.grade = c.grade.replace(/[（(].*$/, '');
  found.set(it.id, rec);
  fs.writeFileSync(path.join(OUT, `${it.id}.json`), JSON.stringify(rec, null, 2));
  console.log(`✓ ${it.title} ← ${c.title}${rec.grade ? `（${rec.grade}）` : ''}（${lines.length} 段 / ${rec.chars} 字）`);
  return true;
}

for (const it of entries) {
  if (found.has(it.id)) continue;
  const want = norm(TITLE_ALIAS[it.id] ?? it.title);
  const cands = catalog
    .filter((c) => { const t = norm(c.title); return t === want || t.startsWith(want) || t.includes(want); })
    .sort((a, b) => (norm(b.title) === want) - (norm(a.title) === want) || (norm(b.author) === norm(it.author)) - (norm(a.author) === norm(it.author)));
  for (const c of cands) {
    if (usedCandidates.has(c.id)) continue;
    if (await take(it, c, true)) break;
  }
}
console.log(`目录命中后仍缺 ${entries.filter((it) => !found.has(it.id)).length} 篇，转作者页`);
for (const [author, items] of byAuthor) {
  const pending = items.filter((it) => !found.has(it.id));
  if (!pending.length) continue;
  const seen = new Set();
  for (let p = 1; p <= maxPages; p++) {
    // 翻页参数是 page，不是 p；用 p 会一直返回第一页（实测 p=40 与 p=1 内容相同）
    const url = `https://www.gushiwen.cn/shiwens/default.aspx?page=${p}&tstr=&astr=${encodeURIComponent(author)}&cstr=&xstr=`;
    const html = await get(url);
    requests++;
    await sleep(300);
    if (!html) break;
    const list = parseList(html);
    if (!list.length || list.every((e) => seen.has(e.id))) break;
    for (const e of list) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      const t = norm(e.title);
      for (const it of pending) {
        if (found.has(it.id) || usedCandidates.has(e.id)) continue;
        // 作者页也要认别名：课标篇目常以另一题名行世（黄冈竹楼记＝黄州新建小竹楼记）
        const wants = [norm(it.title), norm(TITLE_ALIAS[it.id] ?? it.title)];
        if (!wants.some((w) => t === w || t.startsWith(w) || t.includes(w))) continue;
        const hint = ID_HINT[it.id];
        const detail = await get(e.href);
        requests++;
        await sleep(300);
        const { lines, variants } = parseText(detail);
        if (!lines.length) continue;
        if (hint && !t.includes(norm(hint)) && !lines.join('').includes(hint)) continue;
        usedCandidates.add(e.id);
        found.set(it.id, { id: it.id, title: it.title, author: it.author, fetchedTitle: e.title, candidateId: e.id, url: e.href, lines, variants, chars: lines.join('').length });
        fs.writeFileSync(path.join(OUT, `${it.id}.json`), JSON.stringify(found.get(it.id), null, 2));
        console.log(`✓ ${it.title} ← ${e.title}（${lines.length} 段 / ${lines.join('').length} 字）`);
      }
    }
    if (pending.every((it) => found.has(it.id))) break;
    if (!/<a class="amore" href="[^"]+">下一页<\/a>/.test(html)) break;
  }
}

const missing = entries.filter((it) => !found.has(it.id));
console.log(`\n【${stage}】清单 ${entries.length} 篇，取到 ${found.size} 篇，请求 ${requests} 次`);
if (missing.length) console.log(`未取到 ${missing.length}：${missing.map((x) => `${x.title}(${x.author})`).join('、')}`);
console.log(`缓存：${path.relative(root, OUT)}`);