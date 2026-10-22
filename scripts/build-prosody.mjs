#!/usr/bin/env node
/**
 * 把 .cache/prosody/ 的原始数据转成站点可用的两层分片，写进 public/prosody/（提交进仓库）。
 *
 * Tier 1  public/prosody/<book>.json      每套韵书一个：韵部标签 + 该部所有字（供反查「这个字属哪部」）
 * Tier 2  public/prosody/<book>/uNNN.json 每个韵部一片：字 + 平仄 + 截断字义（供列候选）
 *
 * 浏览器一次查询只取「1 个 Tier 1 + 1 个 Tier 2」，不会整包下载。
 * 用法：npm run prosody:build
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CACHE = path.join(ROOT, '.cache', 'prosody');
const OUT = path.join(ROOT, 'public', 'prosody');
const GLOSS_MAX = 60;

const read = (name) => JSON.parse(fs.readFileSync(path.join(CACHE, `${name}.json`), 'utf8'));

/** 韵部里同一字可能重复，去重后保持原序 */
const uniq = (arr) => [...new Set(arr)];

/** 字义只取第一个义项的前 60 字，够判断「换这个字什么意思」 */
function glossOf(explain) {
  const first = explain?.[0]?.explains?.[0];
  if (!first) return '';
  // 上游字义里带「<名>」「<动>」这类词性标记，界面上不需要
  return String(first)
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, GLOSS_MAX);
}

/** 平水韵的声调分部名，以及部名里需要剥掉的前缀 */
const PINGSHUI_SECTIONS = {
  上平声部: { label: '上平声', prefix: '' },
  下平声部: { label: '下平声', prefix: '' },
  上声部: { label: '上声', prefix: '' },
  去声部: { label: '去声', prefix: '' },
  入声部: { label: '入声', prefix: '入声' },
};

function buildBook({ key, name, groups, sourceTone }) {
  const units = [];
  for (const [groupLabel, group] of Object.entries(groups)) {
    const section = PINGSHUI_SECTIONS[groupLabel] ?? { label: groupLabel.replace(/部$/, ''), prefix: '' };
    for (const [unitLabel, chars] of Object.entries(group)) {
      const unit = section.prefix && unitLabel.startsWith(section.prefix) ? unitLabel.slice(section.prefix.length) : unitLabel;
      units.push({
        label: `${section.label}·${unit}`,
        tone: sourceTone(groupLabel, unitLabel),
        chars: uniq(chars),
      });
    }
  }
  return { key, name, units };
}

function main() {
  if (!fs.existsSync(path.join(CACHE, 'Pingshui_Rhyme.json'))) {
    throw new Error('缺少缓存数据，先跑 npm run prosody:fetch');
  }

  const pingshui = read('Pingshui_Rhyme');
  const cilin = read('Cilin_Rhyme');
  const xinyun = read('Xinyun_Rhyme');
  const tune = read('Word_Tune');
  const explain = read('Word_Explain');

  const books = [
    buildBook({
      key: 'pingshui',
      name: '平水韵',
      groups: pingshui,
      sourceTone: (section) => (section.startsWith('上平') || section.startsWith('下平') ? '平' : section.replace('声部', '')),
    }),
    buildBook({
      key: 'cilin',
      name: '词林正韵',
      groups: cilin,
      sourceTone: (_, unit) => (unit === '平声' ? '平' : '仄'),
    }),
    buildBook({
      key: 'xinyun',
      name: '中华新韵',
      groups: xinyun,
      sourceTone: (_, unit) => (unit === '平' ? '平' : '仄'),
    }),
  ];

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  let shardCount = 0;
  let bytes = 0;

  for (const book of books) {
    const dir = path.join(OUT, book.key);
    fs.mkdirSync(dir, { recursive: true });

    const indexUnits = [];
    book.units.forEach((u, i) => {
      const id = `u${String(i + 1).padStart(3, '0')}`;
      indexUnits.push({ id, label: u.label, tone: u.tone, chars: u.chars.join('') });

      const items = u.chars.map((c) => ({
        c,
        t: tune[c] ?? '',
        g: glossOf(explain[c]),
      }));
      const out = { id, label: u.label, tone: u.tone, items };
      const buf = Buffer.from(JSON.stringify(out), 'utf8');
      fs.writeFileSync(path.join(dir, `${id}.json`), buf);
      shardCount++;
      bytes += buf.length;
    });

    const indexBuf = Buffer.from(
      JSON.stringify({ book: book.key, name: book.name, units: indexUnits }),
      'utf8',
    );
    fs.writeFileSync(path.join(OUT, `${book.key}.json`), indexBuf);
    bytes += indexBuf.length;
    console.log(`✓ ${book.name}：${book.units.length} 部，索引 ${(indexBuf.length / 1024).toFixed(0)} KB`);
  }

  /** 每本书的覆盖情况，供 SOURCES.md 和自检引用 */
  const stats = books.map((b) => {
    const all = [...new Set(b.units.flatMap((u) => u.chars))];
    const withTone = all.filter((c) => tune[c]).length;
    const withGloss = all.filter((c) => explain[c]).length;
    return { book: b.name, chars: all.length, withTone, withGloss, units: b.units.length };
  });

  const manifest = JSON.parse(fs.readFileSync(path.join(CACHE, 'manifest.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

  const sources = [
    '# 韵律数据出处',
    '',
    '本目录下的 `pingshui.json` / `cilin.json` / `xinyun.json` 及 `*/uNNN.json` 由 `scripts/build-prosody.mjs` 从下列数据转换而来。',
    '',
    `- 上游仓库：\`${manifest.repo}\`（分支 \`${manifest.branch}\`）`,
    '- 许可证：MIT（仅覆盖仓库代码；词谱数据未采用）',
    '- 采用的原始文件：',
    ...manifest.files.map((f) => `  - \`${f.name}\`　${f.bytes} 字节　sha256 \`${f.sha256}\``),
    '',
    '## 明确未采用',
    '',
    '`Ci_Tunes.json`（19.6MB 词谱）**没有采用**。该数据爬自搜韵，MIT 只覆盖代码、不覆盖其对词谱的汇编整理。本站词牌格律仍是手写的少数几支，且只作参考、不做校验。',
    '',
    '## 已知数据缺口',
    '',
    '- **平水韵缺「上声·三讲」一部**：上游 `Pingshui_Rhyme.json` 的上声部只有 28 部（一董、二肿、四纸…），共 105 部而非通常说的 106 部。本站不自行补造，界面也不宣称「106 部」。',
    '- 中华新韵有约 14% 的字不在《平水韵》同源的平仄表里（新韵收今音新字，属正常），这些字显示「平仄未收录」。',
    '',
    '## 转换说明',
    '',
    '- 韵书原文**本身就是简体**（已核实：平水韵 8232 字与平仄表字符集完全一致，`風/東/來` 等繁体均不出现），因此**没有做繁简转换**。',
    '- 字义取每个字的第一个义项，截断到 60 字，仅供换字时判断方向，不是完整释义。',
    '- 平仄取 `Word_Tune.json`；该表未收录的字在分片里 `t` 为空，界面显示「平仄未收录」，不猜。',
    '- 多音字在同一韵书里可能落在多个韵部，本站不做上下文消歧，界面上按韵部分组并列显示，由使用者判断。',
    '',
    '## 覆盖情况',
    '',
    '| 韵书 | 韵部数 | 去重字数 | 有平仄 | 有字义 |',
    '| --- | --- | --- | --- | --- |',
    ...stats.map((s) => `| ${s.book} | ${s.units} | ${s.chars} | ${s.withTone} | ${s.withGloss} |`),
    '',
    `生成命令：\`npm run prosody:fetch && npm run prosody:build\`（站点版本 ${pkg.version}）`,
    '',
    '## 字体与地名等其他数据',
    '',
    '本目录不含任何诗词原文或赏析；那些内容见仓库 `content/`，许可见根目录 README。',
    '',
  ];
  fs.writeFileSync(path.join(OUT, 'SOURCES.md'), sources.join('\n'), 'utf8');

  console.log(`\n共 ${shardCount} 个韵部分片 + 3 个索引，合计 ${(bytes / 1024).toFixed(0)} KB`);
  console.log('出处与覆盖情况写入 public/prosody/SOURCES.md');
}

try {
  main();
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exit(1);
}
