#!/usr/bin/env node
/**
 * 把 .cache/guwen/<学段>/ 里取到的公版原文装配成 data/<学段>补充原文.json。
 *   node scripts/build-manual-texts.mjs 初中|小学 [--force]
 *
 * 只收「数据集没有原文」或「数据集底本有缺陷」的篇目；其余仍走数据集，由双源闸门核对。
 * 已存在的键一律不覆盖（除非 --force），手工裁切与备注不会被重跑冲掉。
 * 原文来自古诗文网教材目录与作者页，只取正文，不取其注释、译文、赏析。
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const stage = process.argv[2];
const force = process.argv.includes('--force');
if (!['初中', '小学', '高中'].includes(stage)) {
  console.error('用法：node scripts/build-manual-texts.mjs 初中|小学 [--force]');
  process.exit(1);
}

const all = JSON.parse(fs.readFileSync(path.join(root, 'data/教材必背清单.json'), 'utf8')).篇目;
const entries = all.filter((x) => x.stage === stage);
if (stage === '小学') {
  const wy = path.join(root, 'data/小学文言清单.json');
  if (fs.existsSync(wy)) entries.push(...JSON.parse(fs.readFileSync(wy, 'utf8')).篇目.map((x) => ({ ...x, stage: '小学' })));
}
const dataset = JSON.parse(fs.readFileSync(path.join(root, '.cache/k12-poems.json'), 'utf8')).poems;
const norm = (s) => String(s).replace(/[《》〈〉·・\s]/g, '');
const authorKey = (s) => String(s).replace(/[〔〕\s]/g, '');
/** 与 import-stage.mjs 同一套消歧口径：同题不同篇按副题挑，
 *  否则《山坡羊·骊山怀古》会被数据集里的《潼关怀古》当成「已覆盖」而漏掉第二源。 */
const ID_HINT = { 'bosuanzi-yongmei': '咏梅', 'bosuanzi-huangzhou': '黄州', shanpoyang: '潼关', lishanhuaigu: '骊山' };
const hasDataset = (it) => {
  const hint = ID_HINT[it.id];
  const ok = (x) => !hint || norm(x.subtitle ?? '').includes(norm(hint));
  return (
    dataset.some((x) => norm(x.title) === norm(it.title) && authorKey(x.author) === authorKey(it.author) && ok(x)) ||
    dataset.some((x) => norm(x.title) === norm(it.title) && x.stage === it.stage && ok(x))
  );
};

/** 数据集底本实测有缺陷的，必须用第二源覆盖：
 *  mengzi3《孟子》三则只有名句摘录且带 OCR 错字（景春 景春曰 / 茍得 / 徵于色），改用《孟子》古籍三章合编。 */
const OVERRIDE = new Set(['mengzi3']);

/** 教材只收其中一部分的，按教材范围裁切；guard 不成立就原样保留，避免重复裁切。 */
const CUTS = {
  shiyiyuesirifengyudazuo: {
    subtitle: '其二',
    note: '教材只收其二（僵卧孤村不自哀），其一（风卷江湖雨暗村）不录。',
    apply: (lines) => (lines.length === 4 && lines[0].startsWith('风卷江湖') ? lines.slice(2) : lines),
  },
  chensheshijia: {
    note: '教材节选：自「陈胜者，阳城人也」至「杀之以应陈涉」，后文葛婴、周文、武臣诸事及褚先生曰、过秦论、索隐述赞不录。',
    apply: (lines) => {
      if (lines.length < 4) return lines;
      const head = lines.slice(0, 3);
      const mark = '杀之以应陈涉。';
      const i = head[2].indexOf(mark);
      if (i >= 0) head[2] = head[2].slice(0, i + mark.length);
      return head;
    },
  },
  jingweitianhai: {
    note: '教材节选：自「炎帝之少女」至「以堙于东海」。底本同页还收了《山海经·北山经》发鸠之山的地理描述与《述异志》另一则精卫故事，均不在教材范围，不录。',
    apply: (lines) => {
      const l = lines.find((x) => x.includes('炎帝之少女'));
      const mark = '以堙于东海。';
      if (!l) return lines;
      const s = l.indexOf('炎帝之少女');
      const e = l.indexOf(mark);
      if (e < s) return lines;
      return [l.slice(s, e + mark.length)];
    },
  },
};

/** 清单只给年级、目录也没给册次的，按统编教材册次补（初中按年级分组，册次用于排序与标签） */
const GRADE = {
  'lunyu12-cz': '七年级上', yongxue: '七年级上', chentaiqiyuyouqixing: '七年级上', jiezishu: '七年级上',
  lang: '七年级上', chuanjingdeyiren: '七年级上', qirenyoutian: '七年级上', emeishanyuege: '七年级上',
  jiangnanfengligunian: '七年级上', xingjunjiuri: '七年级上', yeshangshouxiangchengwendi: '七年级上',
  qiuci: '七年级上', shiyiyuesirifengyudazuo: '七年级上', tongguan: '七年级上',
  sunquananquanxue: '七年级下', mulanci: '七年级下', maiyouweng: '七年级下', huoban: '七年级下',
  jiasheng: '七年级下', guosongyuan: '七年级下', yueke: '七年级下',
  zhouyafujunxiliu: '八年级上', dedaoduozhu: '八年级上', yugongyishan: '八年级上',
  dujingmensongbie: '八年级上', tingzhongyouqishu: '八年级上', guisuishou: '八年级上',
  zengcongdi: '八年级上', liangfuxing: '八年级上', caisangzi: '八年级上', rumengling: '八年级上',
  hezhouji: '八年级下', zhuangzihuizi: '八年级下', wangdongtinghuzengzhangchengxiang: '八年级下',
  songyouren: '八年级下', tiboshansihouzhenyuan: '八年级下',
  'bosuanzi-huangzhou': '八年级下', 'bosuanzi-yongmei': '八年级下',
  yueyeyisheidi: '九年级上', changshaguojiayizhai: '九年级上', zuoqianzhilanguanshizhisunxiang: '九年级上',
  shangshanxiaoxing: '九年级上', xianyangchengdonglou: '九年级上', xingxiangzi: '九年级上',
  'chounuer-shuboshandaozhongbi': '九年级上',
  tangju: '九年级下', chensheshijia: '九年级下', nananjun: '九年级下', bieyunjian: '九年级下',
  mengzi3: '九年级下', lishanhuaigu: '九年级下',
};

const storedIds = new Set(fs.readdirSync(path.join(root, 'content/poems')).map((f) => f.replace(/\.md$/, '')));
const poetNames = new Map(
  fs.readdirSync(path.join(root, 'content/poets')).map((f) => {
    const m = fs.readFileSync(path.join(root, 'content/poets', f), 'utf8').match(/^name:\s*(.*)$/m);
    return [f.replace(/\.md$/, ''), m ? m[1].replace(/["']/g, '').trim() : '佚名'];
  }),
);
/** 同题必须同作者才算已收：站内王观《卜算子》不能挡住陆游、苏轼两首《卜算子》的第二源 */
const storedTitles = new Set(
  fs.readdirSync(path.join(root, 'content/poems')).map((f) => {
    const raw = fs.readFileSync(path.join(root, 'content/poems', f), 'utf8');
    const t = raw.match(/^title:\s*(.*)$/m)?.[1] ?? '';
    const a = raw.match(/^author:\s*(.*)$/m)?.[1]?.trim() ?? '';
    return `${norm(t.replace(/["']/g, ''))}|${authorKey(poetNames.get(a) ?? '佚名')}`;
  }),
);
const ID_ALIAS = { minnong2: 'minnong-2' };
/** 底本把校勘夹注排进了正文（「更着风和雨。(着同：著)」），移出正文、记进备注 */
const COLLATION = /[（(]([^）)]{0,40}(?:一作|同：|通：|一本|又作|原作)[^）)]{0,40})[）)]/g;
const outFile = path.join(root, `data/${stage}补充原文.json`);
const out = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};

const cacheDir = path.join(root, '.cache/guwen', stage);
const written = [];
const kept = [];
const noCache = [];
const noGrade = [];
for (const it of entries) {
  if (it.aliasOf?.length) continue;
  if (storedIds.has(it.id) || storedIds.has(ID_ALIAS[it.id]) || storedTitles.has(`${norm(it.title)}|${authorKey(it.author)}`)) continue;
  if (!OVERRIDE.has(it.id) && hasDataset(it)) continue;
  if (out[it.id] && !force) { kept.push(it.id); continue; }
  const f = path.join(cacheDir, `${it.id}.json`);
  if (!fs.existsSync(f)) { noCache.push(`${it.title}(${it.id})`); continue; }
  const c = JSON.parse(fs.readFileSync(f, 'utf8'));
  const cut = CUTS[it.id];
  const collated = [];
  const lines = (cut ? cut.apply(c.lines) : c.lines).map((l) => l.replace(COLLATION, (_, inner) => (collated.push(inner), '')));
  const rawGrade = typeof it.grade === 'string' ? it.grade : c.grade ?? GRADE[it.id] ?? '';
  const grade = rawGrade.replace(/册$/, '');
  if (!grade) noGrade.push(`${it.title}(${it.id})`);
  const notes = [];
  if (it.note) notes.push(it.note);
  if (c.note) notes.push(c.note);
  if (cut?.note) notes.push(cut.note);
  const variants = [...(c.variants ?? []), ...collated];
  if (variants.length) notes.push(`底本夹注：${variants.join('；')}。`);
  // 清单只给词牌/曲牌名的（卜算子、山坡羊），副题直接取来源标题，不用首句凑
  const fromSource = c.fetchedTitle?.startsWith(`${it.title}·`) ? c.fetchedTitle.slice(it.title.length + 1) : '';
  const subtitle = cut?.subtitle ?? fromSource;
  out[it.id] = {
    id: it.id,
    lines,
    ...(grade ? { grade } : {}),
    ...(subtitle ? { subtitle } : {}),
    sourceLabel: c.urls?.length > 1 ? `古诗文网公版原文（${c.urls.length} 处合编）` : `古诗文网《${c.fetchedTitle}》（公版原文）`,
    sourceUrl: c.url,
    ...(c.urls?.length > 1
      ? { sources: c.urls.map((u, i) => ({ label: c.sourceLabels?.[i] ?? `古诗文网《${c.fetchedTitle}》（公版原文）`, url: u })) }
      : {}),
    note: notes.join(''),
  };
  written.push(`${it.title}→${lines.length}段/${lines.join('').length}字${grade ? `（${grade}）` : ''}`);
}

fs.writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n');
console.log(`【${stage}】写入 ${written.length} 条，保留已有 ${kept.length} 条 → ${path.relative(root, outFile)}`);
if (written.length) console.log(written.join('\n'));
if (noCache.length) console.log(`! 缓存里没有原文 ${noCache.length}：${noCache.join('、')}`);
if (noGrade.length) console.log(`! 缺册次 ${noGrade.length}：${noGrade.join('、')}`);