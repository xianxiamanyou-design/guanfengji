#!/usr/bin/env node
/**
 * 把课标高中篇目批量导入 content/poems 与 content/poets。
 *
 * 原文来源：diuci/k12-chinese-poetry 的公版古籍文本（不使用其注释、译文、赏析）；
 * 该数据集未收的篇目，由本站从公版古籍整理，另行标注「节选 / 待校」。
 * 生成的都是 draft：没有逐字校对、没有注释译文，校对台会列出来。
 *
 * 运行前需有 gitignored 缓存：
 *   .cache/k12-poems.json  ← https://cdn.jsdelivr.net/gh/diuci/k12-chinese-poetry@content-v2/data/poems.json
 *   .cache/shijing.json    ← https://cdn.jsdelivr.net/gh/chinese-poetry/chinese-poetry@master/诗经/shijing.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { dump } from 'js-yaml';

const root = process.cwd();
const list = JSON.parse(fs.readFileSync(path.join(root, 'data/教材必背清单.json'), 'utf8')).篇目.filter((x) => x.stage === '高中');
const dataset = JSON.parse(fs.readFileSync(path.join(root, '.cache/k12-poems.json'), 'utf8')).poems;
const shijing = JSON.parse(fs.readFileSync(path.join(root, '.cache/shijing.json'), 'utf8'));
const extra = JSON.parse(fs.readFileSync(path.join(root, 'data/高中补充原文.json'), 'utf8'));

const norm = (s) => s.replace(/[《》〈〉·・\s]/g, '');
const byTitle = new Map();
for (const x of dataset) {
  const k = norm(x.title);
  if (!byTitle.has(k)) byTitle.set(k, x);
}
const sjByTitle = new Map(shijing.map((x) => [x.title, x]));
sjByTitle.set('芣苢', sjByTitle.get('芣苡'));

const POETS = {
  dufu: ['杜甫', '唐', '712—770', '字子美，祖籍襄阳，生于河南巩县。唐代诗人，安史之乱中辗转西南，诗多写身世与民生，风格沉郁顿挫，后世称「诗圣」。'],
  xinqiji: ['辛弃疾', '宋', '1140—1207', '字幼安，号稼轩，历城人。南宋词人，早年参加抗金义军，一生力主北伐而不得志，词风雄健，与苏轼并称「苏辛」。'],
  luyou: ['陆游', '宋', '1125—1210', '字务观，号放翁，山阴人。南宋诗人，一生以恢复中原为念，存诗近万首，多写家国之思。'],
  zhuangzi: ['庄子', '战国', '约前369—前286', '名周，宋国蒙人。战国思想家，道家代表人物，著《庄子》，多用寓言说理，文风恣肆。'],
  taoqian: ['陶潜', '晋', '约365—427', '字元亮，一说名渊明，浔阳柴桑人。东晋诗人，曾任彭泽令，后归隐田园，诗多写躬耕与自然。'],
  wanganshi: ['王安石', '宋', '1021—1086', '字介甫，号半山，临川人。北宋政治家、文学家，主持熙宁变法，诗文简劲，为「唐宋八大家」之一。'],
  laozi: ['老子', '先秦', '生卒不详', '相传姓李名耳，字聃，春秋时人。道家学派创始人，《老子》一书约成于战国，又称《道德经》。'],
  suzhe: ['苏辙', '宋', '1039—1112', '字子由，号颍滨遗老，眉山人。北宋文学家，苏轼之弟，「唐宋八大家」之一，长于政论与记叙。'],
  linjuemin: ['林觉民', '清', '1887—1911', '字意洞，福建闽县人。同盟会成员，1911 年参加广州起义，牺牲后葬于黄花岗，事前作《与妻书》。'],
  ouyangxiu: ['欧阳修', '宋', '1007—1072', '字永叔，号醉翁、六一居士，吉州永丰人。北宋文学家、史学家，诗文革新领袖，「唐宋八大家」之一。'],
  suxun: ['苏洵', '宋', '1009—1066', '字明允，号老泉，眉山人。北宋文学家，苏轼、苏辙之父，长于策论，「唐宋八大家」之一。'],
  wangxizhi: ['王羲之', '晋', '303—361', '字逸少，琅琊临沂人，居会稽山阴。东晋书法家，官至右军将军，世称「王右军」，有《兰亭集序》传世。'],
  mozi: ['墨子', '战国', '约前468—前376', '名翟，宋国人，一说鲁国人。墨家学派创始人，主张兼爱、非攻、尚贤、节用。'],
  xunzi: ['荀子', '战国', '约前313—前238', '名况，赵国人。战国思想家，儒家代表人物，主张性恶论与礼法并重，著《荀子》。'],
  liqingzhao: ['李清照', '宋', '1084—约1155', '号易安居士，济南人。宋代女词人，南渡后词风由清丽转为沉哀，有《漱玉词》。'],
  hanyu: ['韩愈', '唐', '768—824', '字退之，河南河阳人。唐代文学家，古文运动领袖，「唐宋八大家」之首，倡导文以载道。'],
  zhangxiaoxiang: ['张孝祥', '宋', '1132—1170', '字安国，号于湖居士，历阳乌江人。南宋词人，风格豪迈，有《于湖居士文集》。'],
  jiangkui: ['姜夔', '宋', '约1155—1221', '字尧章，号白石道人，鄱阳人。南宋词人、音乐家，词风清空骚雅，自度曲多附旁谱。'],
  baozhao: ['鲍照', '南朝宋', '约414—466', '字明远，东海人。南朝宋文学家，长于乐府与七言，风格俊逸，对后世歌行影响很大。'],
  yangwanli: ['杨万里', '宋', '1127—1206', '字廷秀，号诚斋，吉州吉水人。南宋诗人，创「诚斋体」，善写日常景物，活泼自然。'],
  zhangruoxu: ['张若虚', '唐', '约660—约720', '扬州人。唐代诗人，与贺知章、张旭、包融并称「吴中四士」，存诗仅数首，《春江花月夜》最著名。'],
  liuyong: ['柳永', '宋', '约987—约1053', '原名三变，字景庄，后改名永，字耆卿，崇安人。北宋词人，长于慢词，多写羁旅与市井情事。'],
  lihe: ['李贺', '唐', '790—816', '字长吉，福昌人。唐代诗人，诗风奇诡瑰丽，多用神话与色彩，年二十七而卒。'],
  tangxianzu: ['汤显祖', '明', '1550—1616', '字义仍，号海若，临川人。明代戏曲家，作「临川四梦」，《牡丹亭》最著名。'],
  wangbo: ['王勃', '唐', '650—676', '字子安，绛州龙门人。唐代文学家，「初唐四杰」之一，长于骈文与五言诗。'],
  zuoqiuming: ['左丘明', '先秦', '生卒不详', '相传为春秋时鲁国史官，撰《左传》《国语》，后世称为「春秋左氏传」的作者。'],
  gaoshi: ['高适', '唐', '约704—765', '字达夫，渤海蓨人。唐代诗人，边塞诗代表，与岑参并称「高岑」，官至散骑常侍。'],
  baijuyi: ['白居易', '唐', '772—846', '字乐天，号香山居士，太原人。唐代诗人，主张「文章合为时而著」，诗风平易，有《白氏长庆集》。'],
  huangtingjian: ['黄庭坚', '宋', '1045—1105', '字鲁直，号山谷道人，洪州分宁人。北宋诗人、书法家，江西诗派开创者，与苏轼并称「苏黄」。'],
  yaonai: ['姚鼐', '清', '1731—1815', '字姬传，号惜抱，安徽桐城人。清代散文家，桐城派代表，编《古文辞类纂》。'],
  caocao: ['曹操', '汉', '155—220', '字孟德，沛国谯人。东汉末年政治家、军事家、诗人，建安文学的代表，诗多四言，气魄雄浑。'],
  quyuan: ['屈原', '战国', '约前340—前278', '名平，字原，楚国贵族。战国诗人，曾任左徒，遭谗被疏，作《离骚》《九歌》等，投汨罗江而死。'],
  liuzongyuan: ['柳宗元', '唐', '773—819', '字子厚，河东人。唐代文学家，「唐宋八大家」之一，参与永贞革新，贬永州、柳州，山水游记与寓言著称。'],
  zhoubangyan: ['周邦彦', '宋', '1056—1121', '字美成，号清真居士，钱塘人。北宋词人，精通音律，长于慢词，被推为「词家之冠」。'],
  bangu: ['班固', '汉', '32—92', '字孟坚，扶风安陵人。东汉史学家、文学家，续父班彪之业撰《汉书》，为纪传体断代史开创者。'],
  wentingyun: ['温庭筠', '唐', '约812—约866', '本名岐，字飞卿，太原祁人。唐代诗人、词人，词风秾艳精工，被列为「花间派」之首。'],
  liyu: ['李煜', '南唐', '937—978', '字重光，号钟隐，南唐后主。亡国后词作多写故国之思，语言自然，意境沉痛。'],
  weizheng: ['魏征', '唐', '580—643', '字玄成，巨鹿人。唐初政治家，以直谏著称，辅佐唐太宗，谥文贞。'],
  lisi: ['李斯', '秦', '约前284—前208', '楚国上蔡人。秦代政治家、文学家，佐秦始皇统一六国，主张郡县制、书同文，后为赵高所害。'],
  liukezhuang: ['刘克庄', '宋', '1187—1269', '字潜夫，号后村，莆田人。南宋诗人、词人，江湖诗派代表，词风豪放。'],
  jiayi: ['贾谊', '西汉', '前200—前168', '洛阳人。西汉政论家、文学家，年少才高，遭贬长沙，作《吊屈原赋》《过秦论》。'],
  lishangyin: ['李商隐', '唐', '约813—约858', '字义山，号玉溪生，怀州河内人。唐代诗人，与杜牧并称「小李杜」，无题诗与咏史诗最著名。'],
  wangshifu: ['王实甫', '元', '生卒不详', '名德信，大都人。元代杂剧作家，代表作《西厢记》，文辞优美，对后世戏曲影响深远。'],
  dumu: ['杜牧', '唐', '803—852', '字牧之，京兆万年人。唐代诗人，与李商隐并称「小李杜」，长于七绝与咏史。'],
  limi: ['李密', '晋', '224—287', '字令伯，犍为武阳人。西晋官员，以孝闻名，《陈情表》为辞谢征召而作。'],
  guiyouguang: ['归有光', '明', '1507—1571', '字熙甫，号震川，昆山人。明代散文家，唐宋派代表，文章清淡真挚，长于家庭琐事。'],
  qinguan: ['秦观', '宋', '1049—1100', '字少游，号淮海居士，高邮人。北宋词人，「苏门四学士」之一，词风婉约清丽。'],
  wangyucheng: ['王禹偁', '宋', '954—1001', '字元之，济州巨野人。北宋文学家，提倡古文，诗风平易，有《小畜集》。'],
  mengzi: ['孟子', '战国', '约前372—前289', '名轲，邹人。战国思想家，儒家代表人物，主张性善、仁政、民贵君轻，弟子辑其言行为《孟子》。'],
  simaqian: ['司马迁', '西汉', '约前145—约前87', '字子长，夏阳人。西汉史学家、文学家，继父任太史令，著《史记》，开创纪传体通史。'],
  yiming: ['佚名', '先秦', '生卒不详', '先秦典籍多经口传、辑录而成，作者姓名不传。本站以「佚名」标记，具体出处见各篇题解。'],
  yuefu: ['佚名（汉乐府）', '汉', '生卒不详', '汉代乐府机关采集、演唱的诗歌，作者多不传。乐府诗以叙事见长，语言质朴，对后世歌行影响深远。'],
};

const FORM = { 文言: '文言', 词: '词', 曲: '曲', 乐府: '乐府', 诗经: '诗经', 骚体: '楚辞', 古诗: '诗', 五言: '诗', 七言: '诗', 七言绝句: '诗', 杂言: '诗' };

/** 统编人教版册次 → 学期。选修册按高三下处理，这是学习顺序而非官方教学进度。 */
const TERM_BY_VOLUME = {
  必修上册: '高一上',
  必修下册: '高一下',
  选择性必修上册: '高二上',
  选择性必修中册: '高二下',
  选择性必修下册: '高三上',
  '选修（2026起默写）': '高三下',
};
const TERM_INDEX = { 高一上: 1, 高一下: 2, 高二上: 3, 高二下: 4, 高三上: 5, 高三下: 6 };
/** 数据集未收的 13 篇，按统编教材实际所在册次补 */
const TERM_BY_TITLE = {
  与妻书: '高一下',
  人皆有不忍人之心: '高二上',
  兼爱: '高二上',
  孔雀东南飞: '高三上',
  庖丁解牛: '高一下',
  插秧歌: '高一上',
  氓: '高三上',
  游园: '高一下',
  烛之武退秦师: '高一下',
  芣苢: '高一上',
  苏武传: '高二下',
  鸿门宴: '高一下',
  齐桓晋文之事: '高一下',
};

const yamlStr = (s) => dump(s, { lineWidth: -1 }).trim();

/** 把数据集里的半角引号换成中文引号，避免正文混排 */
function fixQuotes(s) {
  let dq = 0;
  let sq = 0;
  return s.replace(/"/g, () => (dq++ % 2 === 0 ? '“' : '”')).replace(/'/g, () => (sq++ % 2 === 0 ? '‘' : '’'));
}

/** 数据集里个别扩展区异体字，换回教材通行的写法 */
const TEXT_FIX = { '𫐐': '輮', '𫘝': '駃', '𫘨': '騠' };
const fixChars = (s) => [...s].map((c) => TEXT_FIX[c] ?? c).join('');

function datasetLines(x) {
  return (x.fullLinesPunct ?? x.lines ?? []).map((l) => fixQuotes(fixChars(String(l).trim()))).filter(Boolean);
}

function manualEntry(it) {
  const e = extra[it.title];
  if (!e) return null;
  return { id: e.id, lines: e.lines, subtitle: e.subtitle, note: e.note, sourceLabel: e.sourceLabel, sourceUrl: e.sourceUrl };
}

const existingPoetNames = new Map();
for (const f of fs.readdirSync(path.join(root, 'content/poets'))) {
  const raw = fs.readFileSync(path.join(root, 'content/poets', f), 'utf8');
  const m = raw.match(/^name:\s*(.+)$/m);
  if (m) existingPoetNames.set(m[1].trim(), f.replace(/\.md$/, ''));
}

function poetIdFor(name, form) {
  if (name === '佚名') {
    if (form === '诗经') return 'shijing';
    if (form === '乐府' || form === '诗') return 'yuefu';
    return 'yiming';
  }
  if (existingPoetNames.has(name)) return existingPoetNames.get(name);
  for (const [id, v] of Object.entries(POETS)) if (v[0] === name) return id;
  throw new Error(`没有为作者准备 id：${name}`);
}

const createdPoets = [];
for (const [id, [name, dynasty, lifespan, bio]] of Object.entries(POETS)) {
  
  const file = path.join(root, 'content/poets', `${id}.md`);
  const data = { name, dynasty, lifespan, bio, selectedPoems: [], evidence: [] };
  fs.writeFileSync(file, `---\n${yamlStr(data)}\n---\n`);
  createdPoets.push(id);
}

const existingPoemIds = new Set(fs.readdirSync(path.join(root, 'content/poems')).map((f) => f.replace(/\.md$/, '')));
const createdPoems = [];

for (const it of list) {
  const form = FORM[it.form] ?? '诗';
  const authorId = poetIdFor(it.author, form);
  const manual = manualEntry(it);
  let lines = [];
  let sourceLabel = '';
  let sourceUrl = '';
  let extraNote = '';

  if (manual) {
    lines = manual.lines;
    sourceLabel = manual.sourceLabel ?? '公版古籍整理';
    sourceUrl = manual.sourceUrl ?? 'https://ctext.org/';
    extraNote = manual.note ?? '';
  } else if ((it.title === '氓' || it.title === '芣苢') && sjByTitle.has(it.title)) {
    lines = sjByTitle.get(it.title).content;
    sourceLabel = '《诗经》公版文本（chinese-poetry/shijing.json）';
    sourceUrl = 'https://github.com/chinese-poetry/chinese-poetry';
  } else {
    const x = byTitle.get(norm(it.title));
    if (!x) throw new Error(`找不到原文：${it.title}`);
    lines = datasetLines(x);
    sourceLabel = 'diuci/k12-chinese-poetry（公版古籍文本）';
    sourceUrl = `https://github.com/diuci/k12-chinese-poetry/blob/content-v2/${encodeURI(x._path)}`;
  }
  if (!lines.length) throw new Error(`原文为空：${it.title}`);

  const finalId = manual?.id ?? (it.title === '氓' ? 'mang' : it.title === '芣苢' ? 'fuyi' : byTitle.get(norm(it.title))?.id);
  if (!finalId) throw new Error(`没有 id：${it.title}`);
  if (['jingnv','jiangjinjiu'].includes(finalId)) continue;

  const title = manual?.subtitle ? `${it.title}·${manual.subtitle}` : it.title;
  const body = lines.map((text) => ({ text }));
  const ds = byTitle.get(norm(it.title));
  const term = TERM_BY_TITLE[it.title] ?? TERM_BY_VOLUME[ds?.volume] ?? '高三下';
  const order = TERM_INDEX[term] * 1000 + (it.gaokaoNo ?? 900 + list.indexOf(it) + 1);
  const data = {
    title,
    dynasty: it.dynasty,
    author: authorId,
    form,
    themeTags: [],
    syllabus: {
      stage: '高中',
      term,
      order,
      required: true,
      ...(it.gaokaoNo ? { gaokaoNo: it.gaokaoNo } : {}),
    },
    status: 'draft',
    source: { dataset: sourceLabel, url: sourceUrl },
    body,
    notes: [
      {
        term: '题解',
        text: `统编高中教材篇目${it.gaokaoGroup ? `（${it.gaokaoGroup}）` : ''}，课标要求${it.recite === 'full' ? '全文背诵' : '节选背诵'}。${extraNote}`,
      },
      { term: '校对状态', text: '原文取自公版古籍整理，尚未逐字校勘；注释、译文与赏析待补。本站不搬用现代学者的释义文字。' },
    ],
    evidence: [{ label: sourceLabel, url: sourceUrl, note: '可核对本篇原文；本站只取原文，不用其注释与赏析。' }],
  };

  fs.writeFileSync(path.join(root, 'content/poems', `${finalId}.md`), `---\n${yamlStr(data)}\n---\n`);
  createdPoems.push(finalId);
}

console.log(`新增作者 ${createdPoets.length}：${createdPoets.join(' ')}`);
console.log(`新增篇目 ${createdPoems.length}：${createdPoems.join(' ')}`);
