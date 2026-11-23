import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export async function checkWorkshop({ BASE, runBlock, shot, noOverflow }) {
  await runBlock('送别引导 / 初稿修改 / 刷新恢复 / 诗集导出', async (page) => {
    await page.goto(BASE + '/library.html', { waitUntil: 'networkidle' });
    await shot(page, '11-workshop-home');
    await page.locator('.practice-entry').click();
    await page.waitForURL(/scene=farewell/);
    await page.locator('#journeyForm button[type=submit]').click();
    assert.ok(await page.locator('#journeyStep2').isHidden(), '必须先记录自己的细节');
    const detail = '站台上，他把借来的书又塞回我手里。';
    await page.fill('#journeyPerson', '去外地工作的朋友');
    await page.fill('#journeyDetail', detail);
    await page.fill('#journeyIntention', '不舍，也祝他一路顺利');
    await page.selectOption('#journeyTone', '开阔');
    await page.locator('#journeyForm button[type=submit]').click();
    await page.locator('input[value=distance]').check();
    assert.equal(await page.locator('.route-option a[href$="#evidence"]').count(), 3);
    await page.evaluate(() => document.querySelector('#writingJourney').scrollIntoView({ block: 'start' }));
    await shot(page, '12-workshop-routes');
    await page.click('#journeyStart');
    await page.click('#journeyContinue');
    assert.equal(await page.inputValue('#dBody'), '', '引导不能替用户生成正文');
    assert.equal(await page.locator('#tabBtnRevision').getAttribute('aria-selected'), 'true');
    const first = '站外灯犹暖，长途月共明。';
    const revised = '站外灯犹暖，天涯月共明。';
    await page.fill('#dTitle', '站台送友');
    await page.fill('#dBody', first);
    await page.click('#captureFirst');
    // 不等待防抖计时：离开页面也必须保住刚留下的初稿与生活细节。
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.inputValue('#dBody'), first);
    assert.equal(await page.inputValue('#journeyDetail'), detail);
    assert.ok(await page.locator('#captureFirst').isDisabled());
    await page.click('#tabBtnRevision');
    assert.equal(await page.locator('#versionBefore').innerText(), first);
    await page.fill('#dBody', revised);
    await page.click('#recordRevision');
    assert.match(await page.locator('#versionStatus').innerText(), /为什么改/);
    await page.fill('#revisionReason', '从路途转向相隔，让共月的心意更明确');
    await page.click('#recordRevision');
    assert.equal(await page.locator('#versionSelect option').count(), 2);
    assert.equal(await page.locator('#versionAfter').innerText(), revised);
    assert.ok(await page.locator('#revisionReason').evaluate((node) => node.getBoundingClientRect().height < 180), '修改理由应是短输入框，不能继承正文的高度');
    await page.evaluate(() => document.querySelector('.desk').scrollIntoView({ block: 'start' }));
    await shot(page, '13-workshop-revision');
    await page.click('#restoreVersion');
    assert.equal(await page.inputValue('#dBody'), first);
    assert.equal(await page.locator('#versionSelect option').count(), 2, '恢复前已有留存的正文不重复新增');
    await page.fill('#dBody', revised);
    await page.click('#saveDraft');
    await page.goto(BASE + '/collection.html', { waitUntil: 'networkidle' });
    const item = page.locator('#drafts > li').filter({ hasText: '站台送友' });
    assert.equal(await item.count(), 1);
    await item.locator('summary').click();
    assert.match(await item.innerText(), /从路途转向相隔/);
    assert.ok((await item.innerText()).includes(detail));
    await shot(page, '14-workshop-collection');
    const downloadEvent = page.waitForEvent('download');
    await item.getByRole('button', { name: '导出', exact: true }).click();
    const download = await downloadEvent;
    fs.mkdirSync('.cache/workshop-tests', { recursive: true });
    const output = path.resolve('.cache/workshop-tests/single.md');
    await download.saveAs(output);
    const exported = fs.readFileSync(output, 'utf8');
    for (const text of [detail, first, revised, '从路途转向相隔']) assert.ok(exported.includes(text));
    await item.getByRole('button', { name: '继续写', exact: true }).click();
    await page.waitForURL(/\/write/);
    assert.equal(await page.inputValue('#dBody'), revised);
    await page.fill('#dBody', '站外灯犹暖，山河月共明。');
    await page.click('#saveDraft');
    await page.goto(BASE + '/collection.html', { waitUntil: 'networkidle' });
    assert.equal(await page.locator('#drafts > li').count(), 1, '续写更新原作品，不重复存篇');
    assert.match(await page.locator('#drafts').innerText(), /山河月共明/);
  });

  await runBlock('旧稿兼容 / 无匹配推荐 / 搜索 / 深链并存', async (page) => {
    await page.goto(BASE + '/write.html', { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      localStorage.setItem('gfj.drafts', JSON.stringify(Array.from({ length: 60 }, (_, i) => ({
        title: `旧稿${i}`, text: `旧日山中月，第${i}稿。`, at: 1000 + i,
        context: i === 0 ? { scene: 'farewell', detail: '<img src=x onerror=alert(1)>' } : undefined,
      }))));
    });
    await page.goto(BASE + '/collection.html', { waitUntil: 'networkidle' });
    await page.locator('#drafts > li').first().locator('summary').click();
    assert.equal(await page.locator('#drafts img').count(), 0, '用户文字只能作为文本显示');
    assert.ok((await page.locator('#drafts').innerText()).includes('<img src=x onerror=alert(1)>'));
    await page.locator('#drafts > li').first().getByRole('button', { name: '继续写' }).click();
    await page.waitForURL(/\/write/);
    await page.fill('#dBody', '旧日山中月，今朝照故人。');
    await page.click('#saveDraft');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gfj.drafts')));
    assert.equal(saved.length, 60, '旧稿续写不能新增或删除其他作品');
    assert.equal(saved[0].text, '旧日山中月，今朝照故人。');
    assert.equal(saved[0].versions[0].text, '旧日山中月，第0稿。', '开始修改旧稿前也要保留原正文');
    await page.click('#newDraft'); await page.click('#newDraft');
    await page.fill('#dBody', '鱻龘靐');
    await page.waitForTimeout(300);
    await page.click('#tabBtnLex');
    assert.equal(await page.locator('#recImagery a, #recAllusion a').count(), 0, '零分条目不能冒充推荐');
    await page.fill('#lexSearch', '月');
    assert.ok(await page.locator('#recImagery a').count());
    await page.goto(BASE + '/write.html?imagery=liu&allusion=zheliu', { waitUntil: 'networkidle' });
    assert.equal(await page.locator('#recImagery a').first().innerText(), '柳');
    assert.equal(await page.locator('#recAllusion a').first().innerText(), '折柳');
    // 新作品超过旧版的60篇上限时，不能静默丢弃旧作。
    await page.fill('#dTitle', '第六十一篇');
    await page.fill('#dBody', '新月照归人。');
    await page.click('#saveDraft');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('gfj.drafts')).length), 61);
  });

  await runBlock('手机送别流程 / 键盘标签 / 保存失败提示', async (page) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(BASE + '/write.html?scene=farewell', { waitUntil: 'networkidle' });
    await noOverflow(page, '送别引导（375px）');
    await page.fill('#journeyDetail', '分别时那本旧书');
    await page.locator('#journeyForm button[type=submit]').click();
    await noOverflow(page, '选择写法（375px）');
    await page.locator('input[value=gesture]').check();
    await page.click('#journeyStart');
    await page.click('#journeyContinue');
    await page.fill('#dBody', '月下留君影，灯前有旧书。');
    await page.click('#tabBtnSentence');
    await page.locator('#tabBtnSentence').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#tabBtnRevision').getAttribute('aria-selected'), 'true');
    await page.waitForTimeout(250);
    await noOverflow(page, '推敲工作台（375px）');
    await page.evaluate(() => document.querySelector('#assistant').scrollIntoView({ block: 'start' }));
    await shot(page, '15-workshop-mobile');
    await page.evaluate(() => {
      Storage.prototype.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
    });
    await page.fill('#dBody', '月下留君影，灯前读旧书。');
    await page.waitForTimeout(750);
    assert.match(await page.locator('#draftStatus').innerText(), /自动保存失败/);
    await page.click('#saveDraft');
    assert.match(await page.locator('#draftStatus').innerText(), /保存失败/);
  });
}
