#!/usr/bin/env node
/**
 * 抓取韵律数据源，落到 .cache/prosody/（不进仓库）。
 *
 * 数据来自 charlesix59/chinese_word_rhyme（MIT 许可的代码壳）：
 *   - 韵书三套：平水韵、词林正韵、中华新韵
 *   - 8232 字平仄表、字义表
 * 明确不取的：Ci_Tunes.json（19.6MB 词谱，爬自搜韵，MIT 不覆盖其汇编）
 *
 * 用法：npm run prosody:fetch
 * 构建永远不依赖本脚本——产物已提交在 public/prosody/。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const REPO = 'charlesix59/chinese_word_rhyme';
const BRANCH = 'main';
const DIR = path.join(process.cwd(), '.cache', 'prosody');

/** 预期字节数，用来确认下载完整（上游若更新，这里会先报错而不是悄悄换数据） */
const FILES = [
  { name: 'Pingshui_Rhyme.json', bytes: 206515 },
  { name: 'Cilin_Rhyme.json', bytes: 96054 },
  { name: 'Xinyun_Rhyme.json', bytes: 100808 },
  { name: 'Word_Tune.json', bytes: 148302 },
  { name: 'Word_Explain.json', bytes: 2440791 },
];

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

async function viaHttps(name) {
  const url = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/data/${name}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function viaGh(name) {
  return execFileSync(
    'gh',
    ['api', `repos/${REPO}/contents/data/${name}`, '-H', 'Accept: application/vnd.github.raw'],
    { maxBuffer: 64 * 1024 * 1024 },
  );
}

async function main() {
  fs.mkdirSync(DIR, { recursive: true });
  const report = [];

  for (const f of FILES) {
    const dest = path.join(DIR, f.name);
    let buf = null;

    if (fs.existsSync(dest) && fs.statSync(dest).size === f.bytes) {
      buf = fs.readFileSync(dest);
      console.log(`= ${f.name} 已在缓存里（${f.bytes} 字节），跳过下载`);
    } else {
      try {
        console.log(`↓ ${f.name} 直连下载…`);
        buf = await viaHttps(f.name);
      } catch (e) {
        console.log(`  直连失败（${e.message}），改用 gh CLI…`);
        buf = viaGh(f.name);
      }
      fs.writeFileSync(dest, buf);
    }

    if (buf.length !== f.bytes) {
      throw new Error(`${f.name} 大小不符：期望 ${f.bytes}，实际 ${buf.length}。上游可能已更新，请核对后同步改这里的数字。`);
    }
    report.push({ name: f.name, bytes: buf.length, sha256: sha256(buf) });
    console.log(`✓ ${f.name}  ${buf.length} 字节  sha256=${sha256(buf).slice(0, 16)}…`);
  }

  const manifest = path.join(DIR, 'manifest.json');
  fs.writeFileSync(manifest, JSON.stringify({ repo: REPO, branch: BRANCH, files: report }, null, 2));
  console.log(`\n清单写入 ${path.relative(process.cwd(), manifest)}`);
}

main().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
