#!/usr/bin/env node
/**
 * 韵律产物自检。跑在 public/prosody/ 上，不依赖缓存。
 * 目的：数据换源或转换出错时，这里先大声报错，而不是等到界面上「查不到字」才发现。
 * 用法：npm run prosody:test
 */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(process.cwd(), 'public', 'prosody');
let fails = 0;
const ok = (msg) => console.log(`✓ ${msg}`);
const bad = (msg) => {
  fails++;
  console.log(`✗ ${msg}`);
};

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

for (const key of ['pingshui', 'cilin', 'xinyun']) {
  const indexPath = path.join(OUT, `${key}.json`);
  if (!fs.existsSync(indexPath)) {
    bad(`缺少 ${key}.json，先跑 npm run prosody:build`);
    continue;
  }
  const index = readJson(indexPath);
  const size = fs.statSync(indexPath).size;
  if (size > 200 * 1024) bad(`${key}.json 索引过大（${size} 字节），首屏会变慢`);
  else ok(`${key}.json 索引 ${(size / 1024).toFixed(0)} KB，${index.units.length} 部`);

  let mismatch = 0;
  let bigShard = 0;
  for (const u of index.units) {
    const p = path.join(OUT, key, `${u.id}.json`);
    if (!fs.existsSync(p)) {
      bad(`${key}/${u.id}.json 缺失`);
      continue;
    }
    const shard = readJson(p);
    const joined = shard.items.map((x) => x.c).join('');
    if (joined !== u.chars) mismatch++;
    const sz = fs.statSync(p).size;
    if (sz > 120 * 1024) bigShard++;
    for (const it of shard.items) {
      if (it.g && it.g.length > 60) bad(`${key}/${u.id}「${it.c}」字义超过 60 字`);
    }
  }
  if (mismatch) bad(`${key}：${mismatch} 个分片的字表与索引不一致`);
  else ok(`${key}：全部 ${index.units.length} 个分片与索引字表一致`);
  if (bigShard) bad(`${key}：${bigShard} 个分片超过 120KB`);
}

/** 平水韵上游只有 105 部（缺上声·三讲），这个数字变化就说明数据源换了 */
{
  const idx = readJson(path.join(OUT, 'pingshui.json'));
  if (idx.units.length !== 105) {
    bad(`平水韵部数变为 ${idx.units.length}（已知上游为 105，缺上声·三讲）；请复核数据源并更新本条断言`);
  } else {
    ok('平水韵 105 部（上游确缺上声·三讲，未自行补造）');
  }
}

/** 已知字的归属，人工核对过的期望值 */
const CASES = [
  { book: 'pingshui', char: '东', label: '上平声·一东', tone: '平' },
  { book: 'pingshui', char: '风', label: '上平声·一东', tone: '平' },
  { book: 'pingshui', char: '光', label: '下平声·七阳', tone: '平' },
  { book: 'pingshui', char: '白', label: '入声·十一陌', tone: '入' },
  { book: 'pingshui', char: '月', label: '入声·六月', tone: '入' },
];

function locate(book, char) {
  const index = readJson(path.join(OUT, `${book}.json`));
  return index.units.filter((u) => u.chars.includes(char)).map((u) => ({ id: u.id, label: u.label, tone: u.tone }));
}

for (const c of CASES) {
  const hits = locate(c.book, c.char);
  if (!hits.length) {
    bad(`${c.book} 里找不到「${c.char}」`);
    continue;
  }
  const hit = hits.find((h) => h.label === c.label);
  if (!hit) bad(`「${c.char}」期望在 ${c.label}，实际在 ${hits.map((h) => h.label).join('、')}`);
  else if (hit.tone !== c.tone) bad(`「${c.char}」声调期望 ${c.tone}，实际 ${hit.tone}`);
  else ok(`「${c.char}」→ ${c.label}（${c.tone}）`);
}

/** 繁体不该出现：上游是简体，若换源后变繁体，这里立刻暴露 */
for (const t of ['風', '東', '來', '雲', '華']) {
  if (locate('pingshui', t).length) bad(`平水韵里出现繁体「${t}」，说明上游数据变了，需要做繁简归一化`);
}
if (!fails) ok('繁体字符检查通过（上游确为简体）');

/** 多音字应落在多个韵部 */
const kan = locate('pingshui', '看');
if (kan.length < 2) bad(`多音字「看」只落在 ${kan.length} 个韵部，多音处理可能失效`);
else ok(`多音字「看」落在 ${kan.length} 个韵部：${kan.map((k) => k.label).join('、')}`);

console.log(fails ? `\n✗ ${fails} 项未通过` : '\n✓ 韵律数据自检全部通过');
process.exit(fails ? 1 : 0);
