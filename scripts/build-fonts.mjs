/**
 * 自托管字体子集构建。
 *
 * 为什么不用整包：霞鹜文楷全字库 woff2 有 7.2MB，Noto Serif SC 简体子集 1.4MB，
 * 直接自托管会让首屏背上十几 MB；走 jsDelivr 则在大陆常熔断。
 *
 * 分组策略：cn-font-split 把每个传入的 subset 当作一个原子分片（chunkSize 只在
 * 自动子集模式下生效），所以这里自己按字频排序后切成小组——常用字聚在前几片，
 * 一个页面通常只触发两三片，生僻字才额外拉片。
 *
 * 韵书字表（写诗页的押韵候选）不进网页字体：那 4800 多字会让写诗页多背 1.4MB，
 * 候选字网格改用系统衬线体呈现。
 *
 * 内容批次新增篇目后必须重跑本脚本，否则新字会掉到系统字体。
 * 源字体包放在 gitignored 的 .cache/fonts/，用 npm pack 取，不依赖境外 CDN。
 */
import { readdirSync, readFileSync, existsSync, statSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fontSplit } from 'cn-font-split';

const ROOT = process.cwd();
const CACHE = join(ROOT, '.cache/fonts');
/** 每片字数。霞鹜文楷约 350B/字，250 字≈85KB，够小又不至于让 CSS 的 unicode-range 膨胀 */
const CHARS_PER_CHUNK = 250;

function walk(dir, exts, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, exts, out);
    else if (exts.includes(extname(p))) out.push(p);
  }
  return out;
}

const readAll = (files) => files.map((f) => readFileSync(f, 'utf8'));

// 正文、界面、事实数据。含上游数据集全文，覆盖尚未入库的篇目。
const bodyFiles = [
  ...walk(join(ROOT, 'content'), ['.md']),
  ...walk(join(ROOT, 'src'), ['.astro', '.ts', '.js', '.css']),
  ...walk(join(ROOT, 'data'), ['.json']),
  // 首页四境与《春江花月夜》一夜：文字写在静态脚本里，也要进字体子集
  ...walk(join(ROOT, 'public/home'), ['.js', '.css']),
  ...walk(join(ROOT, 'public/chunjiang'), ['.js', '.html', '.css']),
];
const bodyTexts = readAll(bodyFiles);
for (const f of ['.cache/k12-poems.json', '.cache/shijing.json']) {
  const p = join(ROOT, f);
  if (existsSync(p)) bodyTexts.push(readFileSync(p, 'utf8'));
}

const freq = new Map();
const bump = (c) => freq.set(c, (freq.get(c) ?? 0) + 1);
for (const t of bodyTexts) for (const ch of t) bump(ch.codePointAt(0));
// ASCII 可打印字符与中文标点，保证界面符号不缺字；给高权重让它们落在第一片
for (let c = 0x20; c <= 0x7e; c++) freq.set(c, 1e9);
for (const ch of '　、。〃〈〉《》「」『』【】〔〕〖〗〝〞〟・ー※‖…—–‘’“”′″℃％＋－／＝±×÷·') freq.set(ch.codePointAt(0), 1e9);

const ordered = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([c]) => c);
const subsets = [];
for (let i = 0; i < ordered.length; i += CHARS_PER_CHUNK) subsets.push(ordered.slice(i, i + CHARS_PER_CHUNK));

console.log(`字符集 ${ordered.length} 个码位（来自 ${bodyFiles.length} 个源文件），切成 ${subsets.length} 片`);

const FONTS = [
  {
    src: 'package/files/lxgw-wenkai-latin-500-normal.woff2',
    out: 'public/fonts/lxgw-wenkai',
    family: 'LXGW WenKai',
    weight: '400',
  },
  {
    src: 'package/files/noto-serif-sc-chinese-simplified-400-normal.woff2',
    out: 'public/fonts/noto-serif-sc-400',
    family: 'Noto Serif SC',
    weight: '400',
  },
  {
    src: 'package/files/noto-serif-sc-chinese-simplified-700-normal.woff2',
    out: 'public/fonts/noto-serif-sc-700',
    family: 'Noto Serif SC',
    weight: '700',
  },
];

mkdirSync(CACHE, { recursive: true });
let total = 0;
let cssTotal = 0;
for (const f of FONTS) {
  const input = join(CACHE, f.src);
  if (!existsSync(input)) {
    console.error(`✗ 缺源字体 ${f.src}\n  先跑：npm run fonts:fetch`);
    process.exit(1);
  }
  const outDir = join(ROOT, f.out);
  rmSync(outDir, { recursive: true, force: true });
  await fontSplit({
    input,
    outDir,
    subsets,
    css: {
      fontFamily: f.family,
      fontWeight: f.weight,
      fontStyle: 'normal',
      fontDisplay: 'swap',
      compress: true,
      commentBase: false,
      commentNameTable: false,
      commentUnicodes: false,
    },
    targetType: 'woff2',
    languageAreas: false,
    reduceMins: false,
    autoSubset: false,
    subsetRemainChars: false,
    testHtml: false,
    reporter: false,
    silent: true,
  });
  rmSync(join(outDir, 'index.proto'), { force: true });
  const files = readdirSync(outDir).filter((n) => n.endsWith('.woff2'));
  const bytes = files.reduce((s, n) => s + statSync(join(outDir, n)).size, 0);
  const cssBytes = statSync(join(outDir, 'result.css')).size;
  const max = Math.max(...files.map((n) => statSync(join(outDir, n)).size));
  total += bytes;
  cssTotal += cssBytes;
  console.log(`✓ ${f.out}：${files.length} 片，共 ${(bytes / 1024).toFixed(0)} KB，最大片 ${(max / 1024).toFixed(0)} KB，CSS ${(cssBytes / 1024).toFixed(0)} KB`);
}
console.log(`\n字体合计 ${(total / 1048576).toFixed(2)} MB，CSS 合计 ${(cssTotal / 1024).toFixed(0)} KB（原整包 10.1 MB）`);

// OFL 要求随字体分发许可与版权声明
writeFileSync(
  join(ROOT, 'public/fonts/LICENSE.md'),
  `# 本站自托管字体的许可

字体由 \`scripts/build-fonts.mjs\` 从下列开源字体裁剪为子集，仅保留站内用到的字符。
裁剪不改变原字体的许可条款。

## LXGW WenKai（霞鹜文楷）
Copyright 2021-2023 LXGW (https://github.com/lxgw/LxgwWenKai)
Copyright 2020 The Klee Project Authors (https://github.com/fontworks-fonts/Klee)
Licensed under the SIL Open Font License, Version 1.1.

## Noto Serif SC（思源宋体）
Copyright 2017-2024 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'.
Copyright 2014-2021 Google LLC.
Licensed under the SIL Open Font License, Version 1.1.

许可全文：https://scripts.sil.org/OFL
`,
);