#!/usr/bin/env node
/**
 * 生成内置背景：从公有领域宋画高清扫描裁切、调淡，输出 1800×948 JPEG。
 * 源图先用 .cache/fetch-paintings.mjs 与 .cache/pick-third.mjs 取到 .cache/paintings/。
 *   node scripts/build-backgrounds.mjs            写 public/backgrounds/
 *   node scripts/build-backgrounds.mjs --preview  只输出叠在宣纸上的观感对照图
 * 绢本原色偏暗，直接铺在宣纸上会压暗整页，故按图给不同提亮与去饱和参数。
 */
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const W = 1800;
const H = 948;
const PAPER = '#f6f1e4';
const preview = process.argv.includes('--preview');

const JOBS = [
  { id: 'xishan', src: '.cache/paintings/xishan-npm.jpg', crop: { left: 92, top: 2750, width: 1743, height: 918 }, bright: 1.45, sat: 0.35 },
  { id: 'zaochun', src: '.cache/paintings/zaochun.jpg', crop: { left: 0, top: 950, width: 1920, height: 1011 }, bright: 1.35, sat: 0.3 },
  { id: 'qingyuan', src: '.cache/paintings/qingyuan-full.jpg', crop: { left: 5760, top: 0, width: 1458, height: 768 }, bright: 1.12, sat: 0.7 },
];

const outDir = preview ? '.cache/paintings/preview' : 'public/backgrounds';
fs.mkdirSync(outDir, { recursive: true });

for (const j of JOBS) {
  if (!fs.existsSync(j.src)) {
    console.error(`✗ 缺源图 ${j.src}，先跑 .cache/fetch-paintings.mjs --download 与 .cache/pick-third.mjs --download`);
    process.exit(1);
  }
  const img = sharp(j.src).extract(j.crop).resize(W, H, { fit: 'cover' }).modulate({ brightness: j.bright, saturation: j.sat });
  const out = path.join(outDir, `${j.id}.jpg`);
  if (preview) {
    // 模拟 .bg-layer 的 opacity: 0.34 叠在宣纸色上
    const layer = await img.clone().ensureAlpha(0.34).png().toBuffer();
    await sharp({ create: { width: 900, height: 474, channels: 3, background: PAPER } })
      .composite([{ input: await sharp(layer).resize(900, 474).png().toBuffer(), blend: 'over' }])
      .jpeg({ quality: 80 })
      .toFile(out);
  } else {
    await img.jpeg({ quality: 72, mozjpeg: true }).toFile(out);
  }
  console.log(`${preview ? '观感' : '✓'} ${out} ${Math.round(fs.statSync(out).size / 1024)}KB`);
}