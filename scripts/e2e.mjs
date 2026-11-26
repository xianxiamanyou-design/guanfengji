#!/usr/bin/env node
/**
 * 真浏览器验收入口：npm run e2e
 * 需要本机安装 Google Chrome。脚本会先 build，再起一个临时 preview，逐页点一遍并把截图存到 docs/verify/<日期>/。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { checkWorkshop } from './workshop-e2e.mjs';

const PORT = 4401;
const BASE = `http://localhost:${PORT}`;
const OUT = path.join('docs', 'verify', new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date()));
// 本机默认用 Google Chrome；别的环境可用 E2E_CHROME 指定浏览器，E2E_CHROME_ARGS 追加启动参数（空格分隔）
const CHROME = process.env.E2E_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!fs.existsSync(CHROME)) {
  console.error('✗ 找不到 Google Chrome，无法做浏览器验收。');
  process.exit(1);
}
fs.mkdirSync(OUT, { recursive: true });

console.log('→ 构建');
execSync('npm run build', { stdio: 'inherit' });
const preview = spawn('node_modules/.bin/astro', ['preview', '--port', String(PORT)], { stdio: 'ignore' });
const waitServer = async () => {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE + '/');
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('preview 没有起来');
};
await waitServer();

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: (process.env.E2E_CHROME_ARGS || '').split(' ').filter(Boolean) });
let failures = 0;
const runBlock = async (name, fn, { allowNotFound = false } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'zh-CN' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !(allowNotFound && /404 \(Not Found\)/.test(m.text()))) errors.push('console: ' + m.text());
  });
  page.on('dialog', (d) => d.accept());
  try {
    await fn(page, ctx, errors);
    assert.deepEqual(errors, [], '控制台错误:\n' + errors.join('\n'));
    console.log('✓', name);
  } catch (e) {
    failures++;
    console.error('✗', name, '\n ', e.message);
  } finally {
    await ctx.close();
  }
};
const shot = (page, name, opts = {}) =>
  page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 72, fullPage: false, ...opts });
const noOverflow = async (page, label) => {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(r.sw <= r.cw + 1, `${label} 横向溢出: ${r.sw} > ${r.cw}`);
};

// 1. 阅读、检索、标注、写作、收藏
await runBlock('阅读 / 检索 / 标注 / 写作 / 诗集', async (page) => {
  // 原首页的检索、每日一诗、词条，现在在书斋页
  await page.goto(BASE + '/library.html', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('h1').count(), 1);
  assert.ok(await page.locator('#q').count(), '书斋页缺检索框');
  await shot(page, '01-library');
  await noOverflow(page, '书斋');

  await page.goto(BASE + '/syllabus.html', { waitUntil: 'networkidle' });
  const syllabus = await page.locator('main').innerText();
  assert.match(syllabus, /共 85 篇/);
  // 讲解篇数每批都会长，写死数字会让验收脚本每批都得改
  assert.ok(Number(syllabus.match(/已补注释 (\d+) 篇/)?.[1] ?? 0) >= 40, '高中已补注释篇数异常');
  assert.deepEqual(await page.locator('main h2').allInnerTexts(), ['高中', '初中', '小学', '教材与课标不一致的篇目']);
  assert.deepEqual((await page.locator('main h3').allInnerTexts()).slice(0, 6), ['高一上', '高一下', '高二上', '高二下', '高三上', '高三下']);
  assert.ok((await page.locator('#初中 .poems a.title').count()) > 0);
  assert.ok((await page.locator('#小学 .poems a.title').count()) > 0);
  assert.ok((await page.locator('main .poems a.title[href$=".html"]').count()) > 80);
  // 一篇正文被两个学段收录的，两边都要列出来，否则它在另一个学段里是隐形的
  for (const [stage, title] of [['小学', '山居秋暝'], ['高中', '山居秋暝'], ['初中', '朝天子·咏喇叭'], ['高中', '朝天子·咏喇叭'], ['初中', '《论语》十二章'], ['高中', '《论语》十二章']]) {
    assert.ok((await page.locator(`#${stage} .poems a.title`, { hasText: title }).count()) > 0, `${stage}缺${title}`);
  }
  await shot(page, '02-syllabus');

  await page.goto(BASE + '/search.html', { waitUntil: 'networkidle' });
  await page.fill('#q', '黄河');
  await page.waitForTimeout(250);
  assert.match(await page.locator('#count').innerText(), /诗 \d+ 首 · 词条 \d+ 个/);
  assert.ok((await page.locator('#results a[href^="/poems/"]').count()) > 0);
  await shot(page, '03-search-huanghe');

  await page.goto(BASE + '/poems/jinse.html', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.pill[data-status="draft"]').count(), 0);
  assert.match(await page.locator('#evidence').innerText(), /AI 初稿/);
  const firstMark = page.locator('.mark').first();
  await firstMark.hover();
  await page.waitForTimeout(180);
  assert.equal(await page.locator('#markNote').isVisible(), true);
  await firstMark.click();
  await page.waitForTimeout(150);
  assert.equal(await firstMark.evaluate((el) => el.classList.contains('picked')), true);
  assert.equal(await page.locator('#drawer').isVisible(), false);
  await firstMark.click();
  await page.waitForTimeout(180);
  assert.equal(await page.locator('#drawer').isVisible(), true);
  assert.ok((await page.locator('#drawerBody').innerText()).length > 4);
  await shot(page, '04-poem-drawer');
  await page.locator('#drawerClose').click();

  await page.goto(BASE + '/write.html', { waitUntil: 'networkidle' });
  await page.fill('#dTitle', '验收测试');
  await page.fill('#dBody', '床前明月光，疑是地上霜。\n举头望明月，低头思故乡。');
  await page.waitForTimeout(700);
  assert.ok(!(await page.locator('#statLines').innerText()).startsWith('0'));
  await page.click('#tabBtnRhyme');
  await page.fill('#rhymeInput', '光');
  await page.waitForTimeout(800);
  assert.ok((await page.locator('#rhymeOut').innerText()).length > 0);
  await shot(page, '05-write-rhyme');
  await page.click('#saveDraft');
  await page.waitForTimeout(300);
  assert.match(await page.locator('#draftStatus').innerText(), /已保存/);

  await page.goto(BASE + '/collection.html', { waitUntil: 'networkidle' });
  assert.ok((await page.locator('main').innerText()).includes('验收测试'));
  await shot(page, '06-collection');

  await page.setViewportSize({ width: 375, height: 812 });
  for (const [p, label] of [['/', '首页'], ['/library.html', '书斋'], ['/syllabus.html', '教材顺序'], ['/poems/pipaxing.html', '琵琶行'], ['/write.html', '写诗']]) {
    await page.goto(BASE + p, { waitUntil: 'networkidle' });
    await noOverflow(page, label + '（375px）');
  }
  await page.goto(BASE + '/syllabus.html', { waitUntil: 'networkidle' });
  await shot(page, '07-mobile-syllabus');
});

// 1b. 课本节选范围补齐 + 教材收录差异标识
await runBlock('课本节选范围 / 教材收录标识', async (page) => {
  const text = () => page.evaluate(() => document.body.innerText);

  await page.goto(BASE + '/poems/lisao.html', { waitUntil: 'networkidle' });
  let t = await text();
  assert.ok(t.includes('帝高阳之苗裔兮，朕皇考曰伯庸'), '离骚须从开篇起');
  assert.ok(t.includes('版本与节选范围'), '离骚须写明新旧教材节选范围之别');
  assert.ok(t.includes('教材另课收录'), '离骚须标教材另课收录');
  await shot(page, '08-lisao-full');

  await page.goto(BASE + '/poems/pipaxing.html', { waitUntil: 'networkidle' });
  t = await text();
  assert.ok(t.includes('元和十年，予左迁九江郡司马'), '琵琶行须收诗前小序');
  assert.ok(t.includes('命曰《琵琶行》'), '琵琶行小序须完整');

  await page.goto(BASE + '/poems/guancanghai.html', { waitUntil: 'networkidle' });
  assert.ok((await text()).includes('幸甚至哉，歌以咏志'), '观沧海须收合乐套语');

  await page.goto(BASE + '/poems/huanxisha-qishui.html', { waitUntil: 'networkidle' });
  assert.ok((await text()).includes('游蕲水清泉寺，寺临兰溪，溪水西流'), '浣溪沙须收词前小序');

  await page.goto(BASE + '/poems/tengwanggexu.html', { waitUntil: 'networkidle' });
  t = await text();
  assert.ok(t.includes('课标必背 · 教材未单列'), '滕王阁序须标课标必背而教材未单列');
  assert.ok(t.includes('统编高中语文教材未把它单列为课文'), '须给出可读的原因说明');
  await shot(page, '09-textbook-badge');

  await page.goto(BASE + '/poems/xiangjianhuan.html', { waitUntil: 'networkidle' });
  t = await text();
  assert.ok(t.includes('教材所收为同名另一篇'), '相见欢须标同名另一篇');
  assert.ok(t.includes('朱敦儒'), '须点明教材所收是朱敦儒那首');

  await page.goto(BASE + '/poems/jingyesi.html', { waitUntil: 'networkidle' });
  assert.ok(!(await page.$('.pill.textbook')), '教材与课标一致的篇目不加标识');

  await page.goto(BASE + '/syllabus.html', { waitUntil: 'networkidle' });
  assert.ok(await page.$('#textbook-diff'), '教材顺序页须有差异汇总节');
  const groups = await page.$$eval('#textbook-diff .term', (ns) => ns.length);
  assert.strictEqual(groups, 5, '差异汇总须分五类');
  const n = await page.$$eval('#textbook-diff .poems li', (ns) => ns.length);
  assert.strictEqual(n, 27, '差异汇总共 27 篇');
  await page.evaluate(() => document.querySelector('#textbook-diff').scrollIntoView());
  await shot(page, '10-textbook-diff');

  await page.setViewportSize({ width: 375, height: 812 });
  for (const p of ['/poems/lisao.html', '/poems/tengwanggexu.html', '/syllabus.html']) {
    await page.goto(BASE + p, { waitUntil: 'networkidle' });
    await noOverflow(page, p + '（375px）');
  }
});

// 2. 设置、深链、校对、离线、键盘
await runBlock('设置 / 深链 / 校对持久化 / 离线 / 键盘', async (page, ctx) => {
  await page.goto(BASE + '/settings.html', { waitUntil: 'networkidle' });
  const sizeOf = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('main p')).fontSize));
  const before = await sizeOf();
  await page.selectOption('#fontScale', '1.28');
  await page.waitForTimeout(200);
  await page.reload({ waitUntil: 'networkidle' });
  assert.ok((await sizeOf()) > before);
  await page.selectOption('#fontScale', '1');

  await page.fill('[data-nav-input="browse"]', '随便看看');
  await page.click('#saveNav');
  await page.waitForTimeout(200);
  assert.ok((await page.locator('.masthead nav').innerText()).includes('随便看看'));
  await page.click('#resetNav');
  await page.waitForTimeout(300);
  assert.ok(!(await page.locator('.masthead nav').innerText()).includes('随便看看'));

  // 背景逐图署名跟着当前背景走，出处链接可核对
  assert.equal(await page.locator('.bg-credits li').count(), 3);
  assert.match(await page.locator('#bgCreditText').innerText(), /范宽/);
  await page.click('[data-bg-pick="qingyuan"]');
  await page.waitForTimeout(250);
  assert.match(await page.locator('#bgLayer').evaluate((el) => getComputedStyle(el).backgroundImage), /qingyuan\.jpg/);
  assert.match(await page.locator('#bgCreditText').innerText(), /夏圭/);
  assert.match(await page.locator('#bgCreditLink').getAttribute('href'), /Xia_Gui/);
  await page.click('[data-bg-pick="plain"]');
  await page.waitForTimeout(200);
  assert.match(await page.locator('#bgCreditText').innerText(), /素宣/);
  assert.equal(await page.locator('#bgCreditLink').isVisible(), false);
  await shot(page, '08-settings-bg-credit');
  // 旧版本机存过的 fuchun 档位已改名，必须回落默认而不是留一张空白背景
  await page.evaluate(() => localStorage.setItem('gfj.bg', 'fuchun'));
  await page.reload({ waitUntil: 'networkidle' });
  assert.match(await page.locator('#bgLayer').evaluate((el) => getComputedStyle(el).backgroundImage), /xishan\.jpg/);
  assert.match(await page.locator('#bgCreditText').innerText(), /范宽/);

  await page.goto(BASE + '/write.html?imagery=yue&from=jingyesi', { waitUntil: 'networkidle' });
  assert.ok((await page.locator('#preselectBox').innerText()).includes('月'));

  await page.goto(BASE + '/proofread.html', { waitUntil: 'networkidle' });
  const box = page.locator('#list input[type=checkbox]').first();
  if (await box.count()) {
    await box.check();
    await page.waitForTimeout(250);
    await page.reload({ waitUntil: 'networkidle' });
    const again = page.locator('#list input[type=checkbox]').first();
    assert.equal(await again.isChecked(), true);
    await again.uncheck();
  }

  await page.goto(BASE + '/library.html', { waitUntil: 'networkidle' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(500);
  await page.goto(BASE + '/syllabus.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  const offline = await page.locator('body').innerText();
  assert.ok(offline.includes('教材') || offline.includes('观风集'));
  await page.goto(BASE + '/poems/jinse.html', { waitUntil: 'domcontentloaded' }).catch(() => {});
  assert.ok((await page.locator('body').innerText()).length > 0);
  await ctx.setOffline(false);

  await page.goto(BASE + '/library.html', { waitUntil: 'networkidle' });
  await page.keyboard.press('Tab');
  assert.ok((await page.evaluate(() => document.activeElement?.textContent ?? '')).includes('跳到主要内容'));
});

// 3. 404、随机、诗笺、继续写、删除
await runBlock(
  '404 / 随机一首 / 诗笺 / 继续写 / 两击删除',
  async (page) => {
    const r = await page.goto(BASE + '/no-such-page', { waitUntil: 'networkidle' });
    assert.equal(r.status(), 404);
    assert.ok((await page.locator('body').innerText()).includes('观风集'));
    await shot(page, '09-404');

    await page.goto(BASE + '/library.html', { waitUntil: 'networkidle' });
    await page.click('#randomBtn');
    await page.waitForURL(/\/poems\//, { timeout: 5000 });

    await page.goto(BASE + '/write.html', { waitUntil: 'networkidle' });
    await page.fill('#dBody', '床前明月光，疑是地上霜。\n举头望明月，低头思故乡。');
    await page.waitForTimeout(300);
    await page.click('#shareCard');
    await page.waitForTimeout(600);
    assert.equal(await page.locator('#cardDialog').evaluate((el) => el.open), true);
    assert.ok((await page.evaluate(() => document.querySelector('#cardCanvas').toDataURL('image/png').length)) > 20000);
    await shot(page, '10-poem-card');
    await page.click('#cardClose');

    await page.fill('#dTitle', '续写测试');
    await page.click('#saveDraft');
    await page.waitForTimeout(250);
    await page.goto(BASE + '/collection.html', { waitUntil: 'networkidle' });
    const item = page.locator('#drafts li').filter({ hasText: '续写测试' }).first();
    assert.ok(await item.count());
    await item.getByRole('button', { name: '继续写' }).click();
    await page.waitForURL(/\/write/, { timeout: 5000 });
    assert.equal(await page.inputValue('#dTitle'), '续写测试');
    assert.match(await page.inputValue('#dBody'), /床前明月光/);

    await page.goto(BASE + '/collection.html', { waitUntil: 'networkidle' });
    const item2 = page.locator('#drafts li').filter({ hasText: '续写测试' }).first();
    const del = item2.getByRole('button', { name: '删除' });
    await del.click();
    await page.waitForTimeout(100);
    await del.click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#drafts li').filter({ hasText: '续写测试' }).count(), 0);
  },
  { allowNotFound: true },
);

// 4. 界面改进：分类主题 8 大类折叠 + 作者 6 时期折叠与快筛 + 朝代时间序 + 意象典故分家 + write.ts 深链覆盖 bug 修复 + 375px 无溢出
await runBlock('分类主题折叠 / 作者分组快筛 / 意象典故分家 / 写诗双深链不互相覆盖 / 375px', async (page) => {
  await page.goto(BASE + '/browse.html', { waitUntil: 'networkidle' });
  const groupCount = await page.locator('details.theme-group[data-theme-group]').count();
  assert.equal(groupCount, 8, `应为 8 个主题大类，实际 ${groupCount}`);
  const authorGroupCount = await page.locator('details.author-group').count();
  assert.equal(authorGroupCount, 6, `应为 6 个作者时期分组，实际 ${authorGroupCount}`);
  assert.equal(await page.locator('details.theme-group[open]').count(), 0, '主题与作者分组默认应全部折叠');
  const firstDynasty = await page.locator('#dynasty a.chip').first().innerText();
  assert.equal(firstDynasty.trim(), '先秦', `朝代首项应为先秦，实际 ${firstDynasty}`);
  await shot(page, '11-browse-theme-groups');

  await page.fill('#authorFilter', '李白');
  await page.waitForTimeout(150);
  assert.equal(await page.locator('details.author-group[open]').count(), 1, '快筛作者应自动展开匹配分组');
  assert.equal(await page.locator('#author a.chip:not([hidden])').count(), 1, '快筛李白应只显示 1 位作者');

  await page.goto(BASE + '/browse.html?theme=' + encodeURIComponent('怀古'), { waitUntil: 'networkidle' });
  assert.equal(await page.locator('details.theme-group[data-theme-group].has-active[open]').count(), 1, '带 theme 参数应自动展开对应分组');
  assert.ok(await page.locator('a.chip.on[data-key="theme"][data-value="怀古"]').count());

  await page.goto(BASE + '/poems/jiangjinjiu.html', { waitUntil: 'networkidle' });
  const citedGroups = await page.locator('.cited-group').count();
  assert.ok(citedGroups >= 1, '将进酒应有分块的被引用区');

  await page.goto(BASE + '/write.html?imagery=yue&allusion=huangjintai', { waitUntil: 'networkidle' });
  const preText = await page.locator('#preselectBox').innerText();
  assert.ok(preText.includes('已带入意象') && preText.includes('已带入典故'), '双深链提示应同时存在');
  const firstIm = await page.locator('#recImagery li').first().innerText();
  const firstAl = await page.locator('#recAllusion li').first().innerText();
  assert.ok(firstIm.includes('从词条页带入'), '意象栏首条应置顶并标带入');
  assert.ok(firstAl.includes('从词条页带入'), '典故栏首条应置顶并标带入');
  assert.equal(await page.inputValue('#lexSearch'), '', '双深链不应互相覆写搜词表框');

  await page.fill('#dBody', '举头望明月，报君黄金台。');
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#usedLex .used-lex-group.is-imagery').count(), 1, '本篇用到应单独渲染意象组');
  assert.equal(await page.locator('#usedLex .used-lex-group.is-allusion').count(), 1, '本篇用到应单独渲染典故组');
  await shot(page, '12-write-split-lex');

  await page.setViewportSize({ width: 375, height: 812 });
  for (const url of ['/browse.html', '/write.html?imagery=yue&allusion=huangjintai', '/poems/jiangjinjiu.html']) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(overflow, false, `375px 下 ${url} 不应横向溢出`);
  }
  await shot(page, '13-browse-375');
});

// 5. 9 万首经典语料库按需解压检索 + 324 篇教材全覆盖零「讲解待补」
await runBlock('9 万首经典语料库检索 / 324 篇教材全覆盖', async (page) => {
  await page.goto(BASE + '/syllabus.html', { waitUntil: 'networkidle' });
  const syllabusText = await page.locator('main').innerText();
  assert.equal(syllabusText.includes('讲解待补'), false, '324 篇全齐后教材页不应再出现「讲解待补」标签');

  await page.goto(BASE + '/search.html?q=' + encodeURIComponent('明月几时有') + '&corpus=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(
    () => document.querySelectorAll('#corpusResults .corpus-item').length > 0,
    null,
    { timeout: 15000 },
  );
  const countText = await page.locator('#count').innerText();
  assert.ok(countText.includes('经典语料库'), `应显示经典语料库命中数，实际：${countText}`);
  const firstCorpus = page.locator('#corpusResults details.corpus-item').first();
  await firstCorpus.locator('summary').click();
  assert.equal(await firstCorpus.evaluate((el) => el.open), true, '点击经典语料条目应就地展开全文');
  await shot(page, '14-search-corpus-90k');
});

// 6. 首页四境：圈点、注释签、换境、静帧、春江一夜
await runBlock('首页四境 / 圈点 / 换境 / 春江一夜', async (page) => {
  await page.goto(BASE + '/?scene=fengqiao', { waitUntil: 'load' });
  assert.equal(await page.locator('h1').count(), 1);
  assert.match(await page.locator('#hv-poster').getAttribute('src'), /posters\/fengqiao\.jpg$/);
  await page.waitForFunction(() => document.body.classList.contains('live') || document.body.classList.contains('no-webgl'), null, { timeout: 90000 });
  assert.equal(await page.locator('.realm').count(), 4);
  assert.ok((await page.locator('.hv-poem.on .word').count()) >= 5, '可点的字太少');
  await page.waitForTimeout(5800);
  await page.locator('.hv-poem.on .word[data-k="钟声"]').click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#hv-note').isVisible(), true);
  assert.match(await page.locator('#hv-note .nt-t').innerText(), /欧阳修/);
  assert.match(await page.locator('#hv-read').getAttribute('href'), /^\/poems\/fengqiaoyebo\.html$/);
  await shot(page, '20-home-fengqiao');
  await page.locator('#hv-note .nt-x').click();
  await page.locator('.realm[data-id="jiangxue"]').click();
  await page.waitForTimeout(5800);
  assert.equal(await page.evaluate(() => document.body.dataset.realm), 'jiangxue');
  assert.ok((await page.locator('.hv-poem.on').innerText()).includes('孤'));
  await page.locator('.hv-poem.on .word[data-k="孤舟"]').click();
  await page.waitForTimeout(400);
  assert.match(await page.locator('#hv-note .nt-a').getAttribute('href'), /^\/imagery\/guzhou\.html$/);
  await shot(page, '21-home-jiangxue');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(5800);
  assert.equal(await page.evaluate(() => document.body.dataset.realm), 'saishang');
  for (const id of ['jiangxue', 'saishang', 'fengqiao', 'chunjiang']) {
    const r = await page.request.get(BASE + `/home/posters/${id}.jpg`);
    assert.equal(r.status(), 200, `缺静帧 ${id}`);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(800);
  await noOverflow(page, '首页（375px）');
  await shot(page, '22-home-mobile');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(BASE + '/chunjiang/index.html', { waitUntil: 'load' });
  assert.equal(await page.locator('h1').count(), 1);
  await page.waitForFunction(() => !document.getElementById('enter').disabled, null, { timeout: 90000 });
  await shot(page, '23-chunjiang-intro');
});

await checkWorkshop({ BASE, runBlock, shot, noOverflow });

await browser.close();
preview.kill('SIGTERM');
console.log(`\n截图：${OUT}`);
if (failures) {
  console.error(`✗ ${failures} 组浏览器检查失败`);
  process.exit(1);
}
console.log('✓ 浏览器验收全部通过');
