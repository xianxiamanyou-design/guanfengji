#!/usr/bin/env node
/**
 * 构建 9 万首经典语料静态压缩分片（public/corpus/）
 * 范围：全唐诗 + 宋词 + 元曲 + 诗经 + 楚辞 + 蒙学（全宋诗 25.5 万首留赛后，以严守平台 50MiB 产物上限）。
 * 格式：紧凑 JSON 数组 [title, author, collection, lines[]] → gzip level 9 (.json.gz)
 * 浏览器端通过原生 DecompressionStream('gzip') 按需流式解压检索。
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = process.cwd();
const cacheBase = path.join(root, '.cache/chinese-poetry');
const outDir = path.join(root, 'public/corpus');

if (!fs.existsSync(cacheBase)) {
  console.error('缺少 .cache/chinese-poetry 缓存，请先克隆 chinese-poetry。');
  process.exit(1);
}

// 1. 加载 OpenCC TSCharacters 繁转简映射（用于全唐诗等繁体语料）
const t2s = new Map();
const dictFile = path.join(root, '.cache/TSCharacters.txt');
if (fs.existsSync(dictFile)) {
  for (const line of fs.readFileSync(dictFile, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [trad, simpList] = line.split('\t');
    if (trad && simpList) {
      const firstSimp = simpList.trim().split(/\s+/)[0];
      if (firstSimp && firstSimp !== trad) t2s.set(trad, firstSimp);
    }
  }
}

function toSimp(str) {
  if (!str) return '';
  let out = '';
  for (const ch of String(str)) {
    out += t2s.get(ch) ?? ch;
  }
  return out;
}

function cleanLines(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((x) => toSimp(String(x).trim()))
    .filter((x) => x.length > 0);
}

fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) {
  if (f.endsWith('.gz') || f.endsWith('.json')) fs.unlinkSync(path.join(outDir, f));
}

// 2. 读取各子集
// [title, author, tag, lines[]]
const tang = [];
const tangDir = path.join(cacheBase, '全唐诗');
const tangFiles = fs
  .readdirSync(tangDir)
  .filter((f) => /^poet\.tang\.\d+\.json$/.test(f))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

for (const f of tangFiles) {
  const list = JSON.parse(fs.readFileSync(path.join(tangDir, f), 'utf8'));
  for (const item of list) {
    const lines = cleanLines(item.paragraphs);
    if (!lines.length) continue;
    tang.push([toSimp(item.title || '无题'), toSimp(item.author || '佚名'), '唐诗', lines]);
  }
}

const songci = [];
const ciDir = path.join(cacheBase, '宋词');
const ciFiles = fs
  .readdirSync(ciDir)
  .filter((f) => /^ci\.song\.\d+\.json$/.test(f))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

for (const f of ciFiles) {
  const list = JSON.parse(fs.readFileSync(path.join(ciDir, f), 'utf8'));
  for (const item of list) {
    const lines = cleanLines(item.paragraphs);
    if (!lines.length) continue;
    songci.push([toSimp(item.rhythmic || item.title || '宋词'), toSimp(item.author || '佚名'), '宋词', lines]);
  }
}

const yuanqu = [];
const yqFile = path.join(cacheBase, '元曲/yuanqu.json');
if (fs.existsSync(yqFile)) {
  const list = JSON.parse(fs.readFileSync(yqFile, 'utf8'));
  for (const item of list) {
    const lines = cleanLines(item.paragraphs);
    if (!lines.length) continue;
    yuanqu.push([toSimp(item.title || '元曲'), toSimp(item.author || '佚名'), '元曲', lines]);
  }
}

const classic = [];
// 诗经
const sjFile = path.join(cacheBase, '诗经/shijing.json');
if (fs.existsSync(sjFile)) {
  const list = JSON.parse(fs.readFileSync(sjFile, 'utf8'));
  for (const item of list) {
    const lines = cleanLines(item.content);
    if (!lines.length) continue;
    const prefix = [item.chapter, item.section].filter(Boolean).join('·');
    const title = prefix ? `${prefix}·${item.title}` : item.title;
    classic.push([toSimp(title), '诗经', '诗经', lines]);
  }
}
// 楚辞
const ccFile = path.join(cacheBase, '楚辞/chuci.json');
if (fs.existsSync(ccFile)) {
  const list = JSON.parse(fs.readFileSync(ccFile, 'utf8'));
  for (const item of list) {
    const lines = cleanLines(item.content);
    if (!lines.length) continue;
    const title = item.section && item.section !== item.title ? `${item.section}·${item.title}` : item.title;
    classic.push([toSimp(title), toSimp(item.author || '屈原'), '楚辞', lines]);
  }
}
// 蒙学
const mxDir = path.join(cacheBase, '蒙学');
if (fs.existsSync(mxDir)) {
  for (const f of fs.readdirSync(mxDir).filter((x) => x.endsWith('.json')).sort()) {
    const raw = JSON.parse(fs.readFileSync(path.join(mxDir, f), 'utf8'));
    const bookTitle = toSimp(raw.title || f.replace(/\.json$/, ''));
    const bookAuthor = toSimp(raw.author || '佚名');
    if (Array.isArray(raw.content)) {
      for (const sec of raw.content) {
        if (Array.isArray(sec.content)) {
          // 可能是直接行数组，也可能是子章节数组
          if (typeof sec.content[0] === 'string') {
            const lines = cleanLines(sec.content);
            if (lines.length) {
              const t = sec.chapter ? `${bookTitle}·${toSimp(sec.chapter)}` : bookTitle;
              classic.push([t, toSimp(sec.author || bookAuthor), '蒙学', lines]);
            }
          } else {
            for (const sub of sec.content) {
              const lines = cleanLines(sub.paragraphs || sub.content);
              if (lines.length) {
                const t = toSimp(sub.chapter || sub.title || bookTitle);
                classic.push([t, toSimp(sub.author || bookAuthor), '蒙学', lines]);
              }
            }
          }
        } else if (Array.isArray(sec.paragraphs)) {
          const lines = cleanLines(sec.paragraphs);
          if (lines.length) {
            const t = toSimp(sec.title || sec.chapter || bookTitle);
            classic.push([t, toSimp(sec.author || bookAuthor), '蒙学', lines]);
          }
        }
      }
    } else if (Array.isArray(raw.paragraphs)) {
      const lines = cleanLines(raw.paragraphs);
      if (lines.length) classic.push([bookTitle, bookAuthor, '蒙学', lines]);
    }
  }
}

// 3. 切片并 gzip 压缩
function writeShards(prefix, label, items, perShard) {
  const shards = [];
  for (let i = 0; i < items.length; i += perShard) {
    const slice = items.slice(i, i + perShard);
    const idx = Math.floor(i / perShard);
    const file = perShard >= items.length ? `${prefix}.json.gz` : `${prefix}-${idx}.json.gz`;
    const jsonBuf = Buffer.from(JSON.stringify(slice), 'utf8');
    const gzBuf = zlib.gzipSync(jsonBuf, { level: 9 });
    fs.writeFileSync(path.join(outDir, file), gzBuf);
    shards.push({
      id: file.replace(/\.json\.gz$/, ''),
      file: `/corpus/${file}`,
      label: perShard >= items.length ? label : `${label}（${idx + 1}）`,
      category: label,
      count: slice.length,
      rawBytes: jsonBuf.length,
      gzBytes: gzBuf.length,
    });
  }
  return shards;
}

const allShards = [
  ...writeShards('classic', '诗经·楚辞·蒙学', classic, 5000),
  ...writeShards('songci', '全宋词', songci, 11000),
  ...writeShards('yuanqu', '全元曲', yuanqu, 15000),
  ...writeShards('tang', '全唐诗', tang, 10000),
];

const totalCount = allShards.reduce((s, x) => s + x.count, 0);
const totalRaw = allShards.reduce((s, x) => s + x.rawBytes, 0);
const totalGz = allShards.reduce((s, x) => s + x.gzBytes, 0);

const manifest = {
  version: 1,
  totalCount,
  totalRawBytes: totalRaw,
  totalGzBytes: totalGz,
  categories: [
    { key: '诗经·楚辞·蒙学', count: classic.length },
    { key: '全唐诗', count: tang.length },
    { key: '全宋词', count: songci.length },
    { key: '全元曲', count: yuanqu.length },
  ],
  shards: allShards,
};

fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

const sourcesMd = `# 观风集 · 9 万首经典语料库说明（public/corpus/）

- **数据来源**：[\`chinese-poetry/chinese-poetry\`](https://github.com/chinese-poetry/chinese-poetry)（MIT 许可证，公有领域古籍原文）
- **繁简转换**：全唐诗分片在构建期经 OpenCC \`TSCharacters.txt\`（Apache-2.0）统一转为规范简体，便于与站内简体检索、飞花令直通匹配。
- **收录范围（共 ${totalCount.toLocaleString()} 首/篇）**：
  - 全唐诗：${tang.length.toLocaleString()} 首（6 个压缩分片）
  - 全宋词：${songci.length.toLocaleString()} 首（2 个压缩分片）
  - 全元曲：${yuanqu.length.toLocaleString()} 首（1 个压缩分片）
  - 诗经·楚辞·蒙学：${classic.length.toLocaleString()} 篇（1 个压缩分片）
  - *注：全宋诗（约 25.5 万首）按参赛计划留至赛后接入，以确保静态站点总产物严格控制在托管平台 50MiB 上限以内。*
- **体积与加载**：原始 JSON ${(totalRaw / 1024 / 1024).toFixed(2)} MB，Gzip 压缩后合计 **${(totalGz / 1024 / 1024).toFixed(2)} MB**。浏览器仅在用户开启「经典语料库检索」或进行「飞花令」扩库核验时按需流式解压，不影响首屏加载。
- **复现命令**：\`npm run corpus:build\`
`;

fs.writeFileSync(path.join(outDir, 'SOURCES.md'), sourcesMd, 'utf8');

console.log(`✓ 经典语料构建完成：共 ${totalCount} 首/篇，${allShards.length} 个分片`);
console.log(`  原始体积：${(totalRaw / 1024 / 1024).toFixed(2)} MB → Gzip 后：${(totalGz / 1024 / 1024).toFixed(2)} MB`);
for (const c of manifest.categories) {
  console.log(`  - ${c.key}：${c.count} 首/篇`);
}
