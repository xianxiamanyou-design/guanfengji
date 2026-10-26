#!/usr/bin/env node
/**
 * 构建产物体检：内链 / 锚点 / 静态资源 / 页面标题与 h1 / 重复 id / 图片 alt / manifest 图标。
 * 先 npm run build，再跑本脚本。
 */
import fs from 'node:fs';
import path from 'node:path';

const root = 'dist';
const issues = [];
const fail = (where, msg) => issues.push(`${where} ${msg}`);

if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error('✗ 没有找到 dist/index.html，请先运行 npm run build');
  process.exit(1);
}

const allFiles = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    e.isDirectory() ? walk(p) : allFiles.push(p);
  }
})(root);
const htmls = allFiles.filter((f) => f.endsWith('.html'));
const cssFiles = allFiles.filter((f) => f.endsWith('.css'));
const isFile = (p) => fs.existsSync(p) && fs.statSync(p).isFile();
const pageFor = (urlPath) => {
  const clean = decodeURIComponent(urlPath.split('#')[0].split('?')[0]);
  if (clean.endsWith('/')) return path.join(root, clean, 'index.html');
  if (path.extname(clean)) return path.join(root, clean);
  const asHtml = path.join(root, clean + '.html');
  if (isFile(asHtml)) return asHtml;
  return path.join(root, clean, 'index.html');
};
const idCache = new Map();
const idsOf = (f) => {
  if (idCache.has(f)) return idCache.get(f);
  const set = new Set([...fs.readFileSync(f, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  idCache.set(f, set);
  return set;
};

let refs = 0;
for (const f of htmls) {
  const s = fs.readFileSync(f, 'utf8');
  const base = '/' + path.relative(root, f).replace(/index\.html$/, '');
  const check = (raw) => {
    if (/^(https?:|mailto:|tel:|data:|javascript:)/.test(raw)) return;
    refs++;
    if (raw.startsWith('#')) {
      const id = decodeURIComponent(raw.slice(1));
      if (id && !idsOf(f).has(id)) fail(f, `页内锚点不存在：${raw}`);
      return;
    }
    const u = new URL(raw, 'http://x' + base);
    const target = pageFor(u.pathname);
    if (!isFile(target)) return fail(f, `死链：${raw} → ${target}`);
    if (u.hash && target.endsWith('.html')) {
      const id = decodeURIComponent(u.hash.slice(1));
      if (id && !idsOf(target).has(id)) fail(f, `锚点不存在：${raw}`);
    }
  };
  for (const m of s.matchAll(/(?:href|src)="([^"]+)"/g)) check(m[1]);
}

// CSS 里引用的本地字体 / 图片
for (const f of cssFiles) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/url\((['"]?)([^)'"]+)\1\)/g)) {
    const raw = m[2];
    if (/^(https?:|data:|#)/.test(raw)) continue;
    const target = raw.startsWith('/') ? path.join(root, raw) : path.resolve(path.dirname(f), raw);
    if (!isFile(target)) fail(f, `CSS 资源不存在：${raw}`);
  }
}

// 页面级结构与可访问性
for (const f of htmls) {
  const s = fs.readFileSync(f, 'utf8');
  if (!/<title>[^<]+<\/title>/.test(s)) fail(f, '缺 title');
  if (!/<meta name="description" content="[^"]+"/.test(s)) fail(f, '缺 meta description');
  const h1 = [...s.matchAll(/<h1[ >]/g)].length;
  if (h1 !== 1) fail(f, `h1 数量为 ${h1}`);
  const ids = [...s.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  if (dup.length) fail(f, `重复 id：${dup.join(', ')}`);
  for (const img of s.matchAll(/<img\b[^>]*>/g)) {
    if (!/\balt="/.test(img[0])) fail(f, `图片缺 alt：${img[0].slice(0, 80)}`);
  }
  if (!/<html[^>]+lang="(?:zh-Hans|zh-CN)"/.test(s)) fail(f, 'html lang 不是中文');
}

// manifest 图标
const manifestPath = path.join(root, 'manifest.webmanifest');
if (!isFile(manifestPath)) fail('manifest', '缺 manifest.webmanifest');
else {
  try {
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    for (const icon of m.icons ?? []) {
      const p = path.join(root, icon.src);
      if (!isFile(p)) fail('manifest', `图标不存在：${icon.src}`);
      else if (/\.png$/.test(icon.src)) {
        const b = fs.readFileSync(p);
        const w = b.readUInt32BE(16);
        const h = b.readUInt32BE(20);
        if (`${w}x${h}` !== icon.sizes) fail('manifest', `${icon.src} 实际 ${w}x${h}，声明 ${icon.sizes}`);
      }
    }
  } catch (e) {
    fail('manifest', `无法解析：${e.message}`);
  }
}

console.log(`检查 ${htmls.length} 个页面、${refs} 个站内引用、${cssFiles.length} 个 CSS、manifest 图标`);
if (issues.length) {
  for (const i of issues.slice(0, 60)) console.log('✗', i);
  console.log(`\n✗ ${issues.length} 个问题`);
  process.exit(1);
}
console.log('✓ 站点检查通过（死链 0、锚点 0、结构 0 问题）');
