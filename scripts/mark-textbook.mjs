#!/usr/bin/env node
/**
 * 把「课标必背清单」与「统编教材实际收录」的差异写进各篇 syllabus.textbook / textbookNote。
 * 缺省（不写字段）＝教材收录，页面上不加任何标识。
 * 幂等：已有同名字段先删再写。清单口径变化后重跑即可。
 */
import fs from 'node:fs';

const GENERIC = '本篇列入《普通高中语文课程标准》附录的古诗文背诵推荐篇目，但统编高中语文教材未把它单列为课文。本站按课标收录，供背诵与检索；读者所用课本若无此篇，不必按课文要求学习。';

/** 清单 id → { code, note }。code 见 src/content.config.ts 的 syllabus.textbook */
const M = {
  // 一、课标要求背诵而统编高中教材未单列（16 篇）
  mengziyize: { code: '教材未单列', note: GENERIC },
  shangshumihan: { code: '教材未单列', note: GENERIC },
  zhongyong: { code: '教材未单列', note: GENERIC },
  gudaishilun: { code: '教材未单列', note: GENERIC },
  'jishi-jiangfanjueyu': { code: '教材未单列', note: GENERIC },
  baoranan: { code: '教材未单列', note: GENERIC },
  tengwanggexu: { code: '教材未单列', note: GENERIC + '旧人教版教材曾收此篇，统编高中教材未单列。' },
  xiaoyaoyou: { code: '教材未单列', note: GENERIC + '旧人教版教材曾收此篇，统编高中教材只收《北冥有鱼》《五石之瓠》等节选，另成课名。' },
  sumuzhe: { code: '教材未单列', note: GENERIC },
  'pusaman-wentingyun': { code: '教材未单列', note: GENERIC },
  'pusaman-zaoxiang': { code: '教材未单列', note: GENERIC },
  hexinlao: { code: '教材未单列', note: GENERIC },
  'changting-songbei': { code: '教材未单列', note: GENERIC },
  'qingyu-an': { code: '教材未单列', note: GENERIC },
  huanggangzhulouji: { code: '教材未单列', note: GENERIC },
  liyun: {
    code: '教材未单列',
    note: '课标高中附录题作《礼运》，统编高中教材未单列此课。同一篇文字在统编初中教材里已收：八年级下册《〈礼记〉二则》中的《大道之行也》即此段。本站按课标高中口径另立本页，正文与初中所学一致。',
  },
  // 二、教材收了，但课名／册次与课标附录口径不同
  mulanci: { code: '教材另课收录', note: '课标附录题作《木兰辞》，统编教材题作《木兰诗》，收在七年级下册，是同一篇，文字无异。' },
  mengzi3: {
    code: '教材另课收录',
    note: '课标附录合题作《〈孟子〉三则》，统编教材分课收录：《鱼我所欲也》在九年级下册，《富贵不能淫》《生于忧患，死于安乐》在八年级上册《〈孟子〉三则》一课。本页按课标口径合为一页，三则正文与教材一致。',
  },
  jihai: { code: '教材另课收录', note: '统编教材收在五年级上册《古诗三首》一课中，与《示儿》《题临安邸》合为一课，未单列课名。龚自珍《己亥杂诗》共三百一十五首，本篇是「九州生气恃风雷」一首；教材七年级下册另收「浩荡离愁白日斜」一首，本站另立一页。' },
  daxue: { code: '教材另课收录', note: '课标附录题作《大学》，统编教材题作《大学之道》，收在选择性必修上册，节选「大学之道」至「天下平」一段。本页正文即此段，与教材一致。' },
  lisao: { code: '教材另课收录', note: '课标附录题作《离骚》，统编教材题作《离骚（节选）》，收在选择性必修下册。节选范围新旧教材不同，详见页内「版本与节选范围」。' },
  shanjuqiuming: { code: '教材另课收录', note: '统编小学教材收在五年级上册《古诗词三首》一课中，与《枫桥夜泊》《长相思》合为一课。高中课标附录另列为背诵篇目，而高中教材未单列。正文只存一份，两个学段共用。' },
  'chaotianzi-yong-laba': { code: '教材另课收录', note: '统编初中教材收在九年级下册「课外古诗词诵读」中。高中课标附录另列为背诵篇目，而高中教材未单列。正文只存一份，两个学段共用。' },
  // 三、教材所收是同名另一篇
  xiangjianhuan: { code: '教材同名另一篇', note: '课标附录要求背诵的是李煜《相见欢·无言独上西楼》，即本页。统编教材八年级上册「课外古诗词诵读」所收《相见欢》是朱敦儒「金陵城上西楼」一首，与此同名而不同篇，背诵时不要混淆。' },
  'liangzhouci-wangzhihuan': { code: '教材同名另一篇', note: '课标附录要求背诵的是王之涣《凉州词·黄河远上白云间》，即本页。统编教材四年级上册所收《凉州词》是王翰「葡萄美酒夜光杯」一首，同名而不同篇，本站另立一页。' },
  // 四、教材只收了一部分
  laozi8: { code: '教材只收一部分', note: '课标附录题作《〈老子〉八章》，统编选择性必修上册另成《〈老子〉四章》一课，选第十一、二十四、三十三、六十四章，与本页八章只有两章相同。本页依课标存八章，按课本背诵请以课本所选四章为准。详见页内「与教材选篇之别」。' },
  // 五、教材目录中未查到
  xiangsi: { code: '教材未见', note: '本篇按课标附收录入。统编小学教材目录中未查到这一课，可能见于旧版教材或地方教材。读者以所用课本为准，本站如实标明未查到，不假装它是统编课文。' },
};
/** 清单 id 与站内文件 id 不一致的对应 */
const ID_MAP = { 'shanjuqiuming-hs': 'shanjuqiuming' };

/** 课标合编选篇（aliasOf）：正文在别页，只在那一页补一条课标题名注记，不加标识 */
const ALIAS_NOTE = {
  boyaguqin: '课标初中附录另题作《〈吕氏春秋〉一则》，即《吕氏春秋·本味》「伯牙鼓琴」章，与本页是同一篇。统编教材收在六年级上册《文言文二则》。',
  beimingyouyu: '课标初中附录另题作《〈庄子〉一则》，即《庄子·逍遥游》「北冥有鱼」章，与本页是同一篇。统编教材收在八年级下册《〈庄子〉二则》。',
  suoyoujiayao: '课标初中附录另题作《〈礼记〉一则》，即《礼记·学记》「虽有嘉肴」章，与本页是同一篇。统编教材收在八年级下册《〈礼记〉二则》。',
};

const list = JSON.parse(fs.readFileSync('data/教材必背清单.json', 'utf8')).篇目;
const files = fs.readdirSync('content/poems').filter((f) => f.endsWith('.md'));
const byId = new Map(files.map((f) => [f.replace(/\.md$/, ''), f]));

let wrote = 0;
for (const e of list) {
  const m = M[e.id];
  if (!m) continue;
  const file = byId.get(ID_MAP[e.id] ?? e.id);
  if (!file) {
    console.log('⚠ 清单有而站内无此文件：', e.id, e.title);
    continue;
  }
  const p = `content/poems/${file}`;
  let raw = fs.readFileSync(p, 'utf8');
  if (!/^syllabus:\n/m.test(raw)) {
    console.log('⚠ 无 syllabus 段：', e.id);
    continue;
  }
  raw = raw.replace(/^  textbook:.*\n/gm, '').replace(/^  textbookNote:.*\n/gm, '');
  const block = `  textbook: ${m.code}\n  textbookNote: ${JSON.stringify(m.note)}\n`;
  raw = raw.replace(/^syllabus:\n/m, `syllabus:\n${block}`);
  fs.writeFileSync(p, raw);
  wrote++;
}

for (const [id, text] of Object.entries(ALIAS_NOTE)) {
  const p = `content/poems/${id}.md`;
  let raw = fs.readFileSync(p, 'utf8');
  if (raw.includes('term: 课标附录题名')) continue;
  raw = raw.replace(/^notes:\n/m, `notes:\n  - term: 课标附录题名\n    text: ${text}\n`);
  fs.writeFileSync(p, raw);
  wrote++;
}
console.log('✓ 写入', wrote, '篇');