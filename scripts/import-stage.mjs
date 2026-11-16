#!/usr/bin/env node
/**
 * 按学段把课标篇目批量导入 content/poems 与 content/poets。
 *   node scripts/import-stage.mjs 高中|初中|小学 [--dry-run]
 *
 * 原文来源：diuci/k12-chinese-poetry 的公版古籍文本（不使用其注释、译文、赏析）；
 * 数据集未收的篇目读 data/<学段>补充原文.json（小学文言另读 data/小学文言清单.json），
 * 由本站从公版古籍整理，长文标「节选」。生成的都是 draft，校对台会列出来。
 *
 * 幂等：已存在的诗文件一律跳过，作者文件只补缺失的，重跑不会覆盖任何已写内容。
 *
 * 运行前需有 gitignored 缓存：
 *   .cache/k12-poems.json  ← https://cdn.jsdelivr.net/gh/diuci/k12-chinese-poetry@content-v2/data/poems.json
 *   .cache/shijing.json    ← https://github.com/chinese-poetry/chinese-poetry 诗经/shijing.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { dump } from 'js-yaml';

const root = process.cwd();
const stage = process.argv[2];
const dryRun = process.argv.includes('--dry-run');
if (!['高中', '初中', '小学'].includes(stage)) {
  console.error('用法：node scripts/import-stage.mjs 高中|初中|小学 [--dry-run]');
  process.exit(1);
}

const allEntries = JSON.parse(fs.readFileSync(path.join(root, 'data/教材必背清单.json'), 'utf8')).篇目;
const list = allEntries.filter((x) => x.stage === stage);
const dataset = JSON.parse(fs.readFileSync(path.join(root, '.cache/k12-poems.json'), 'utf8')).poems;
const shijing = JSON.parse(fs.readFileSync(path.join(root, '.cache/shijing.json'), 'utf8'));
const extraFile = path.join(root, `data/${stage}补充原文.json`);
const extra = fs.existsSync(extraFile) ? JSON.parse(fs.readFileSync(extraFile, 'utf8')) : {};
const wenyanFile = path.join(root, 'data/小学文言清单.json');
const wenyan = stage === '小学' && fs.existsSync(wenyanFile) ? JSON.parse(fs.readFileSync(wenyanFile, 'utf8')).篇目 ?? [] : [];

const norm = (s) => s.replace(/[《》〈〉·・\s]/g, '');
const byId = new Map(dataset.map((x) => [x.id, x]));
/** 同题不同篇（两首《卜算子》陆游 / 苏轼、张养浩两首《山坡羊》）必须按作者消歧，
 *  同作者同题的多篇再按清单 id 对应的副题挑。数据集没有的就报缺原文，
 *  绝不按标题兜底——那会把王观《卜算子》的正文配给陆游，把《潼关怀古》配给《骊山怀古》。 */
const ID_HINT = {
  'bosuanzi-yongmei': '咏梅',
  'bosuanzi-huangzhou': '黄州',
  shanpoyang: '潼关',
  lishanhuaigu: '骊山',
};
const datasetFor = (it) => {
  const t = norm(it.title);
  const want = authorKey(it.author);
  const hit = byId.get(it.id);
  if (hit && authorKey(hit.author) === want) return hit;
  const cands = dataset.filter((x) => norm(x.title) === t && authorKey(x.author) === want);
  const hint = ID_HINT[it.id];
  if (hint) return cands.find((x) => norm(x.subtitle ?? '').includes(norm(hint))) ?? null;
  const inStage = cands.filter((x) => x.stage === it.stage);
  const pool = inStage.length ? inStage : cands;
  return pool.length === 1 ? pool[0] : null;
};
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
  beichaominge: ['佚名（北朝民歌）', '南北朝', '生卒不详', '北朝乐府民歌多经口传、辑录而成，作者不传。风格刚健直率，多写游牧生活与北方风物。'],
  liuyiqing: ['刘义庆', '南朝宋', '403—444', '彭城人，袭封临川王。南朝宋文学家，招聚文士编《世说新语》，记汉末至东晋名士言行，另有志怪书《幽明录》。'],
  liyi: ['李益', '唐', '约748—约829', '字君虞，陇西姑臧人。唐代诗人，久历边塞，七绝尤工，边塞诗传唱一时，与李贺齐名。'],
  simaguang: ['司马光', '宋', '1019—1086', '字君实，陕州夏县人。北宋政治家、史学家，主持编修《资治通鉴》，反对王安石新法，谥文正。'],
  zhangyanghao: ['张养浩', '元', '1270—1329', '字希孟，号云庄，济南人。元代散曲家，官至礼部尚书，晚年赈灾关中卒于任上，曲多写民生与归隐。'],
  gongzizhen: ['龚自珍', '清', '1792—1841', '字璱人，号定盦，浙江仁和人。清代思想家、文学家，主张更法改图，诗文奇崛，开近代风气。'],
  wangwan: ['王湾', '唐', '生卒不详', '洛阳人。唐代诗人，先天进士，开元间游吴中，《次北固山下》中「海日生残夜」一联为时人所重。'],
  shenkuo: ['沈括', '宋', '1031—1095', '字存中，钱塘人。北宋科学家、政治家，参与熙宁变法，著《梦溪笔谈》，记天文、历法、技艺与掌故。'],
  tansitong: ['谭嗣同', '清', '1865—1898', '字复生，号壮飞，湖南浏阳人。戊戌变法参与者，政变后拒走就义，为「戊戌六君子」之一，著《仁学》。'],
  pusongling: ['蒲松龄', '清', '1640—1715', '字留仙，号柳泉居士，淄川人。清代文学家，屡试不第，以数十年之力作《聊斋志异》，借狐鬼写世情。'],
  chenziang: ['陈子昂', '唐', '661—702', '字伯玉，梓州射洪人。唐代诗人，倡汉魏风骨，反对齐梁绮靡，《登幽州台歌》最著名。'],
  zhaoshixiu: ['赵师秀', '宋', '1170—1219', '字紫芝，号灵秀，永嘉人。南宋诗人，「永嘉四灵」之一，诗学贾岛、姚合，尚白描苦吟。'],
  censhen: ['岑参', '唐', '约715—770', '南阳人。唐代诗人，两度出塞，边塞诗奇峭壮丽，与高适并称「高岑」。'],
  zhugeliang: ['诸葛亮', '三国', '181—234', '字孔明，琅琊阳都人。蜀汉丞相，辅刘备定三分，治蜀务实，卒于五丈原，谥忠武，《诫子书》为家训名篇。'],
  wentianxiang: ['文天祥', '宋', '1236—1283', '字履善，号文山，吉州庐陵人。南宋末丞相，兵败被俘不屈就义，诗文明志，《过零丁洋》传诵后世。'],
  lidaoyuan: ['郦道元', '北魏', '约470—527', '字善长，范阳涿县人。北魏地理学家，为《水经》作注成《水经注》，记水道兼及山川风物，文笔清峻。'],
  wujun: ['吴均', '南朝梁', '469—520', '字叔庠，吴兴故鄣人。南朝梁文学家，文体清拔，时称「吴均体」，书信写景如《与朱元思书》最著名。'],
  weixueyi: ['魏学洢', '明', '约1596—约1625', '字子敬，嘉善人。明代散文家，父魏大中死于阉祸，悲愤而卒，《核舟记》记王叔远微雕技艺。'],
  caozhi: ['曹植', '三国', '192—232', '字子建，沛国谯人。曹操之子，封陈王，谥思，世称陈思王。建安文学代表，辞采华茂，骨气奇高。'],
  liuzhen: ['刘桢', '汉', '约186—217', '字公干，东平宁阳人。东汉末文学家，「建安七子」之一，五言诗劲挺，与曹植并称「曹刘」。'],
  wangji: ['王绩', '唐', '约589—644', '字无功，号东皋子，绛州龙门人。隋唐之际诗人，弃官归隐，诗风平淡自然，开唐山水田园先声。'],
  changjian: ['常建', '唐', '生卒不详', '开元十五年进士，曾任盱眙尉。唐代诗人，长于山水寺院题材，诗境清幽，《题破山寺后禅院》最著名。'],
  cuihao: ['崔颢', '唐', '约704—754', '汴州人。唐代诗人，开元进士，早年诗多闺情，后历边塞风骨转健，《黄鹤楼》为唐人七律压卷之作。'],
  xiawanchun: ['夏完淳', '明', '1631—1647', '字存古，华亭人。明末抗清志士，夏允彝之子，十四岁从军，被捕就义年仅十六，诗文悲壮。'],
  xuhun: ['许浑', '唐', '约791—约858', '字用晦，润州丹阳人。唐代诗人，长于律诗，多登临怀古，「山雨欲来风满楼」出其《咸阳城东楼》。'],
  fanzhongyan: ['范仲淹', '宋', '989—1052', '字希文，苏州吴县人。北宋政治家、文学家，主持庆历新政，戍边西北，谥文正，「先忧后乐」传诵千古。'],
  zhangdai: ['张岱', '明', '1597—1689', '字宗子，号陶庵，山阴人。明末清初散文家，明亡后隐居著书，《陶庵梦忆》《西湖梦寻》追忆故国风物。'],
  qiujin: ['秋瑾', '清', '1875—1907', '字璿卿，号鉴湖女侠，浙江山阴人。近代革命家，倡女权、谋起义，就义于绍兴，诗词豪健。'],
  songlian: ['宋濂', '明', '1310—1381', '字景濂，号潜溪，浦江人。明初文学家，主修《元史》，为「开国文臣之首」，长于传记与赠序。'],
  liuchangqing: ['刘长卿', '唐', '约726—约786', '字文房，宣城人。唐代诗人，自许「五言长城」，诗多贬谪羁旅之思，清冷工稳。'],
  luobinwang: ['骆宾王', '唐', '约619—约687', '婺州义乌人。唐代文学家，「初唐四杰」之一，七岁咏鹅传为佳话，后为徐敬业作讨武檄文。'],
  jiadao: ['贾岛', '唐', '779—843', '字阆仙，范阳人。唐代诗人，早年为僧，后还俗，苦吟成癖，「推敲」典故即出其诗，与孟郊并称「郊寒岛瘦」。'],
  tangyin: ['唐寅', '明', '1470—1524', '字伯虎，号六如居士，吴县人。明代画家、文学家，「吴中四才子」之一，诗文书画俱佳，佯狂玩世。'],
  lijiao: ['李峤', '唐', '645—714', '字巨山，赵州赞皇人。唐代诗人，武后、中宗朝屡居相位，咏物诗百二十首传于当时，与苏味道并称「苏李」。'],
  hulingneng: ['胡令能', '唐', '生卒不详', '贞元、元和间人，隐居圃田。唐代诗人，少为手工匠，人称「胡钉铰」，诗存四首，《小儿垂钓》最传诵。'],
  gaoding: ['高鼎', '清', '生卒不详', '字象一，又字拙吾，仁和人。清代诗人，咸丰、同治间在世，诗多写日常景物，《村居》传诵最广。'],
  chashenxing: ['查慎行', '清', '1650—1727', '字悔余，号初白，海宁人。清代诗人，康熙进士，诗学宋人而自成面目，为清初大家，有《敬业堂诗集》。'],
  zengji: ['曾几', '宋', '1085—1166', '字吉甫，号茶山居士，赣州人。南宋诗人，陆游之师，诗风清新活泼，反对江西诗派末流之弊。'],
  yeshaoweng: ['叶绍翁', '宋', '生卒不详', '字嗣宗，号靖逸，龙泉人。南宋诗人，学于叶适，长于七绝，《游园不值》「春色满园关不住」最著名。'],
  yuanmei: ['袁枚', '清', '1716—1798', '字子才，号简斋、随园老人，钱塘人。清代诗人、散文家，倡「性灵说」，辞官居随园，著《随园诗话》。'],
  weiyingwu: ['韦应物', '唐', '约737—约791', '京兆万年人。唐代诗人，早年为玄宗侍卫，后折节读书，历任滁州、江州、苏州刺史，诗澄淡高古，世称韦苏州。'],
  wangchangling: ['王昌龄', '唐', '698—757', '字少伯，京兆长安人。唐代诗人，开元进士，屡遭贬谪，七绝冠绝一时，人称「七绝圣手」，边塞与宫怨俱工。'],
  wanghan: ['王翰', '唐', '生卒不详', '字子羽，并州晋阳人。唐代诗人，开元间任驾部员外郎，豪放不羁，《凉州词》「葡萄美酒夜光杯」传唱千古。'],
  fanchengda: ['范成大', '宋', '1126—1193', '字致能，号石湖居士，吴郡人。南宋诗人，「中兴四大诗人」之一，使金不屈，田园组诗《四时田园杂兴》最著名。'],
  lulun: ['卢纶', '唐', '约737—约799', '字允言，河中蒲人。唐代诗人，「大历十才子」之一，屡举不第后入幕，边塞诗雄健，《塞下曲》传诵。'],
  wangmian: ['王冕', '元', '1287—1359', '字元章，号煮石山农，诸暨人。元代画家、诗人，隐居九里山，善画梅，诗多写隐逸与民生，《墨梅》明志。'],
  luoyin: ['罗隐', '唐', '833—910', '字昭谏，新城人。唐末文学家，十举不第，诗文多讥刺时政，寓言小品锋利，《蜂》「为谁辛苦为谁甜」传诵。'],
  lumeipo: ['卢梅坡', '宋', '生卒不详', '南宋末人，生平不详，与刘过唱和。存诗极少，《雪梅》二首以梅雪争春说理，传诵最广。'],
  linjie: ['林杰', '唐', '831—847', '字智周，福建人。唐代诗人，幼慧，六岁能诗，卒年十七，《乞巧》写七夕风俗，收入教材。'],
  wengjuan: ['翁卷', '宋', '生卒不详', '字续古，一字灵舒，乐清人。南宋诗人，「永嘉四灵」之一，布衣终身，诗尚白描，《乡村四月》最传诵。'],
  leizhen: ['雷震', '宋', '生卒不详', '南宋诗人，生平不详，一说眉州人。存诗极少，《村晚》写牧童横笛之趣，收入教材。'],
  zhangji: ['张继', '唐', '约715—约779', '字懿孙，襄州人。唐代诗人，天宝进士，历官盐铁判官、检校祠部员外郎，诗风清迥，《枫桥夜泊》传诵千古。'],
  zhangzhihe: ['张志和', '唐', '约732—约774', '字子同，号玄真子，婺州金华人。唐代词人，肃宗朝待诏翰林，后隐居江湖，自号烟波钓徒，《渔歌子》开文人渔隐词风。'],
  zhuxi: ['朱熹', '宋', '1130—1200', '字元晦，号晦庵，徽州婺源人。南宋理学家、教育家，集理学之大成，注《四书》，诗多寓理，《观书有感》《春日》传诵。'],
  linsheng: ['林升', '宋', '生卒不详', '字云友，南宋孝宗时人，生平不详。《题临安邸》讽刺南宋朝廷偏安享乐，一诗传世。'],
  wangjian: ['王建', '唐', '约767—约830', '字仲初，颍川人。唐代诗人，与张籍并称「张王乐府」，乐府多写民生，宫词百首亦著名，《十五夜望月》传诵。'],
  wangguan: ['王观', '宋', '1035—1100', '字通叟，如皋人。北宋词人，嘉祐进士，词风清丽近柳永，《卜算子·送鲍浩然之浙东》以眉眼喻山水最著名。'],
  hanhong: ['韩翃', '唐', '生卒不详', '字君平，南阳人。唐代诗人，「大历十才子」之一，建中初以「春城无处不飞花」受知德宗，官至中书舍人。'],
  yuqian: ['于谦', '明', '1398—1457', '字廷益，号节庵，钱塘人。明代政治家、军事家，土木之变后保卫北京，后遭诬被杀，谥忠肃，《石灰吟》明志。'],
  zhengxie: ['郑燮', '清', '1693—1766', '字克柔，号板桥，兴化人。清代书画家、文学家，「扬州八怪」之一，辞官居扬州卖画，诗书画称「三绝」。'],
  hanfei: ['韩非', '战国', '约前280—前233', '韩国公子，与李斯同师荀子。战国末法家集大成者，著《韩非子》，主张法、术、势结合，善用寓言说理，「守株待兔」「自相矛盾」皆出其书。'],
  zhumu: ['祝穆', '宋', '生卒不详', '字和甫，建州崇安人。南宋学者，曾从朱熹学，编《方舆胜览》记各地山川、风俗与诗文掌故，「铁杵成针」故事即出其书。'],
  liangqichao: ['梁启超', '清', '1873—1929', '字卓如，号任公，广东新会人。戊戌变法领袖之一，清末民初思想家、学者，文章畅达奔放，时称「新民体」，《少年中国说》作于 1900 年。'],
};

const FORM = { 文言: '文言', 词: '词', 曲: '曲', 乐府: '乐府', 诗经: '诗经', 骚体: '楚辞', 古诗: '诗', 五言: '诗', 七言: '诗', 七言绝句: '诗', 杂言: '诗', 四言: '诗', 六言: '诗' };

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
/** 数据集未收的高中 13 篇，按统编教材实际所在册次补 */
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
const GRADE_INDEX = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 清单只给数字年级、数据集又把它归到别的学段因而没有册次路径的，按统编教材实际册次补 */
const GRADE_BY_ID = { chaotianzi: '九年级下' };
/** 两个学段各选一组《论语》十二章，标题相同正文不同，用册次而不是首句区分 */
const TITLE_OVERRIDE = { lunyu12: '《论语》十二章（选择性必修上册）' };
/** 数据集 _path 里的「七年级上册」→「七年级上」 */
const gradeFromPath = (p) => {
  const m = String(p ?? '').match(/([一二三四五六七八九]年级)(上|下)册/);
  return m ? m[1] + m[2] : '';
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
  const src = x.fullLinesPunct?.length ? x.fullLinesPunct : x.linesPunct?.length ? x.linesPunct : (x.lines ?? x.fullLines ?? []);
  return src.map((l) => fixQuotes(fixChars(String(l).trim()))).filter(Boolean);
}

const existingPoetNames = new Map();
for (const f of fs.readdirSync(path.join(root, 'content/poets'))) {
  const raw = fs.readFileSync(path.join(root, 'content/poets', f), 'utf8');
  const m = raw.match(/^name:\s*(.+)$/m);
  if (m) existingPoetNames.set(m[1].trim(), f.replace(/\.md$/, ''));
}
const titleCount = new Map();
for (const x of allEntries) titleCount.set(norm(x.title), (titleCount.get(norm(x.title)) ?? 0) + 1);
const existingPoemIds = new Set(fs.readdirSync(path.join(root, 'content/poems')).map((f) => f.replace(/\.md$/, '')));
const poetNameById = new Map([...existingPoetNames].map(([n, id]) => [id, n]));
const authorKey = (name) => {
  const s = String(name);
  return s.includes('佚名') || s.includes('乐府') || s.includes('民歌') ? '佚名' : norm(s);
};
/** 站内已有同题同作者（前缀匹配须同学段）就算已收，避免数据集 id 与站内 id 不同造成重复建篇 */
const textKey = (s) => String(s).replace(/[^一-鿿]/g, '').slice(0, 12);
const existingPoems = fs.readdirSync(path.join(root, 'content/poems')).map((f) => {
  const raw = fs.readFileSync(path.join(root, 'content/poems', f), 'utf8');
  const g = (re) => raw.match(re)?.[1]?.trim() ?? '';
  return {
    id: f.replace(/\.md$/, ''),
    title: g(/^title:\s*(.+)$/m),
    author: g(/^author:\s*(.+)$/m),
    stage: g(/stage:\s*([^\s,}]+)/m),
    opening: textKey([...raw.matchAll(/^  - text:\s*(.+)$/gm)].map((m) => m[1]).join('')),
  };
});
/** 标题口径漏掉的重复（清单《浣溪沙》= 站内《浣溪沙·一曲新词酒一杯》）按「同作者 + 正文开头」认定。
 *  取全篇拼接后的开头而非首行：数据集把《朝天子·咏喇叭》排成一行、站内排成五行，按首行比会漏判。 */
const storedByOpening = new Map(existingPoems.filter((p) => p.opening).map((p) => [`${p.author}|${p.opening}`, p.id]));
const alreadyStored = (it) => {
  const t = norm(it.title);
  const want = authorKey(it.author);
  const series = (titleCount.get(t) ?? 0) > 1;
  return existingPoems.some((p) => {
    const pt = norm(p.title);
    if (pt !== t && !pt.startsWith(t)) return false;
    // 系列诗（绝句 / 己亥杂诗 / 江城子…）同题同作者有多篇，前缀命中不算已收
    if (series && pt !== t) return false;
    // 同题跨学段是不同选篇：初中七上与高中选择性必修上册的《论语》十二章十二章完全不同
    if (series && p.stage && it.stage && p.stage !== it.stage) return false;
    if (authorKey(poetNameById.get(p.author) ?? '佚名') !== want) return false;
    if (pt !== t && p.stage && it.stage && p.stage !== it.stage) return false;
    return true;
  });
};

const missingAuthors = new Set();
/** 佚名篇不能一律归「汉乐府」：《诗经》各篇归诗经，木兰辞是北朝民歌，
 *  古诗十九首（涉江采芙蓉 / 迢迢牵牛星 / 庭中有奇树）是汉末文人五言诗，《画》作者不传。 */
const ANON_ID = {
  caiwei: 'shijing',
  mulanci: 'beichaominge',
  hua: 'yiming',
  shejiang: 'yiming',
  tiaotiaoqianniuxing: 'yiming',
  tingzhongyouqishu: 'yiming',
};
function poetIdFor(name, form, id) {
  if (name === '汉乐府') return 'yuefu';
  if (name === '北朝民歌') return 'beichaominge';
  if (name === '佚名') {
    if (ANON_ID[id]) return ANON_ID[id];
    if (form === '诗经') return 'shijing';
    if (form === '乐府') return 'yuefu';
    return 'yiming';
  }
  if (existingPoetNames.has(name)) return existingPoetNames.get(name);
  for (const [id, v] of Object.entries(POETS)) if (v[0] === name) return id;
  missingAuthors.add(name);
  return null;
}

const aliasEntries = list.filter((x) => x.aliasOf?.length);
const entries = [...list.filter((x) => !x.aliasOf?.length), ...wenyan.map((w) => ({ ...w, stage: '小学' }))];
/** 精编层旧 id 与清单 id 不一致的，指向已有文件，避免重复建篇 */
const ID_ALIAS = { minnong2: 'minnong-2' };
const cnNum = (n) => {
  const d = '零一二三四五六七八九';
  const x = Number(n);
  return x < 10 ? d[x] : x < 20 ? `十${x % 10 ? d[x % 10] : ''}` : `${d[Math.floor(x / 10)]}十${x % 10 ? d[x % 10] : ''}`;
};
/** 同题不同篇（两首《绝句》、两首《凉州词》、小初各选一首《己亥杂诗》）加副题区分：编号篇用「其N」，其余用首句。
 *  清单里同题出现多次的，第一篇也加副题，避免留下一个裸题造成跨学段误配。 */
const usedTitles = new Set(existingPoems.map((p) => norm(p.title)));
for (const [t, n] of titleCount) if (n > 1) usedTitles.add(t);
const plan = [];
const noText = [];
const dupText = [];
const crossStage = [];
const skipLog = [];
const syllabusFor = (it, ds, manual) => {
  if (stage === '高中') {
    const term = TERM_BY_TITLE[it.title] ?? TERM_BY_VOLUME[ds?.volume] ?? '高三下';
    return { stage, term, order: TERM_INDEX[term] * 1000 + (it.gaokaoNo ?? 900 + entries.indexOf(it) + 1), required: true, ...(it.gaokaoNo ? { gaokaoNo: it.gaokaoNo } : {}) };
  }
  const grade = manual?.grade || gradeFromPath(ds?._path) || GRADE_BY_ID[it.id] || (it.grade ? `${'一二三四五六七八九'[it.grade - 1]}年级上` : '');
  return { stage, grade, order: (GRADE_INDEX[grade[0]] ?? 9) * 1000 + (grade.endsWith('下') ? 500 : 0) + entries.indexOf(it) + 1, required: true };
};
for (const it of entries) {
  let form = FORM[it.form] ?? '诗';
  if (existingPoemIds.has(ID_ALIAS[it.id])) { skipLog.push(`${it.id}(id 别名已存在)`); continue; }
  if (alreadyStored(it)) { skipLog.push(`${it.id}(同题同作者已收)`); continue; }
  const authorId = poetIdFor(it.author, form, it.id);
  if (authorId === 'shijing') form = '诗经';
  const manual = extra[it.id] ?? extra[it.title] ?? (it.lines ? it : null);
  const ds = datasetFor(it);
  let lines = [];
  let sourceLabel = '';
  let sourceUrl = '';
  let extraNote = '';
  let finalId = '';

  if (manual) {
    lines = manual.lines;
    sourceLabel = manual.sourceLabel ?? '公版古籍整理';
    sourceUrl = manual.sourceUrl ?? 'https://ctext.org/';
    extraNote = manual.note ?? '';
    finalId = manual.id;
  } else if (ds) {
    lines = datasetLines(ds);
    sourceLabel = 'diuci/k12-chinese-poetry（公版古籍文本）';
    sourceUrl = `https://github.com/diuci/k12-chinese-poetry/blob/content-v2/${encodeURI(ds._path)}`;
  } else if (sjByTitle.has(it.title)) {
    lines = sjByTitle.get(it.title).content;
    sourceLabel = '《诗经》公版文本（chinese-poetry/shijing.json）';
    sourceUrl = 'https://github.com/chinese-poetry/chinese-poetry';
    finalId = it.id;
  }
  if (!finalId) finalId = it.id;
  if (!lines.length) {
    noText.push(`${it.title}（${it.author}）`);
    continue;
  }
  const sameText = authorId ? storedByOpening.get(`${authorId}|${textKey(lines.join(''))}`) : null;
  if (sameText) {
    const stored = existingPoems.find((p) => p.id === sameText);
    const sy = syllabusFor(it, ds, manual);
    if (stored?.stage && stored.stage !== sy.stage) crossStage.push({ id: sameText, title: it.title, sy });
    else dupText.push(`${it.title}→${sameText}`);
    continue;
  }
  if (existingPoemIds.has(finalId)) { skipLog.push(`${it.id}(目标 id ${finalId} 已存在)`); continue; }

  const sub = manual?.subtitle || (!manual && !it.title.includes('·') ? ds?.subtitle : '') || '';
  let title = TITLE_OVERRIDE[it.id] ?? (sub ? `${it.title}·${sub}` : it.title);
  if (!TITLE_OVERRIDE[it.id] && usedTitles.has(norm(title))) {
    const mNum = finalId.match(/-(\d+)$/);
    const sub = mNum ? `其${cnNum(mNum[1])}` : String(lines[0]).split(/[，。？！、]/)[0];
    title = `${it.title}·${sub}`;
  }
  usedTitles.add(norm(title));
  const syllabus = syllabusFor(it, ds, manual);

  plan.push({
    id: finalId,
    data: {
      title,
      dynasty: it.dynasty,
      author: authorId,
      form,
      themeTags: [],
      syllabus,
      status: 'draft',
      source: { dataset: sourceLabel, url: sourceUrl },
      body: lines.map((text) => ({ text })),
      notes: [
        {
          term: '题解',
          text: `统编${stage}教材篇目${it.gaokaoGroup ? `（${it.gaokaoGroup}）` : ''}，课标要求${it.recite === 'full' ? '全文背诵' : it.recite === 'line' ? '名句背诵' : '节选背诵'}。${extraNote}`,
        },
        { term: '校对状态', text: '原文取自公版古籍整理，尚未逐字校勘；注释、译文与赏析待补。本站不搬用现代学者的释义文字。' },
      ],
      evidence: (manual?.sources?.length ? manual.sources : [{ label: sourceLabel, url: sourceUrl }]).map((s) => ({ ...s, note: '可核对本篇原文；本站只取原文，不用其注释与赏析。' })),
    },
  });
}

const seenIds = new Set();
const dupIds = plan.filter((p) => (seenIds.has(p.id) ? true : (seenIds.add(p.id), false))).map((p) => p.id);
if (dupIds.length) {
  console.error(`✗ 计划内 id 重复：${dupIds.join('、')}`);
  process.exit(1);
}

const newPoets = Object.entries(POETS).filter(([id]) => !fs.existsSync(path.join(root, 'content/poets', `${id}.md`)));

console.log(`【${stage}】清单 ${list.length} 篇${wenyan.length ? ` + 自建文言 ${wenyan.length} 篇` : ''}`);
if (aliasEntries.length) console.log(`课标合编选篇 ${aliasEntries.length} 篇不另立页：${aliasEntries.map((x) => `${x.title}→${x.aliasOf.join('/')}`).join('、')}`);
console.log(`已存在跳过 ${entries.length - plan.length - noText.length - dupText.length - crossStage.length} 篇；缺原文 ${noText.length} 篇${noText.length ? '：' + noText.join('、') : ''}`);
if (dupText.length) console.log(`正文与站内已有篇目相同、不另立页 ${dupText.length}：${dupText.join('、')}`);
if (crossStage.length) console.log(`同一篇跨学段收录，补 syllabus.also ${crossStage.length}：${crossStage.map((x) => `${x.title}→${x.id}(${x.sy.stage})`).join('、')}`);
console.log(`待新建诗 ${plan.length} 篇：${plan.map((p) => p.id).join(' ')}`);
console.log(`待新建作者 ${newPoets.length}：${newPoets.map(([id, v]) => `${id}(${v[0]})`).join(' ')}`);
if (missingAuthors.size) console.log(`! 没有 id 与简介的作者 ${missingAuthors.size}：${[...missingAuthors].join('、')}`);

if (dryRun) {
  if (process.env.SKIP_LOG) console.log(`跳过明细 ${skipLog.length}：\n${skipLog.join('\n')}`);
  console.log('\n--dry-run：不写任何文件');
  process.exit(missingAuthors.size || noText.length ? 2 : 0);
}
if (missingAuthors.size) {
  console.error('✗ 先为上述作者补 id 与简介，再重跑');
  process.exit(1);
}
if (noText.length) {
  console.error(`✗ 先补 ${noText.length} 篇原文到 data/${stage}补充原文.json${stage === '小学' ? ' 或 data/小学文言清单.json' : ''}`);
  process.exit(1);
}

for (const [id, [name, dynasty, lifespan, bio]] of newPoets) {
  const data = { name, dynasty, lifespan, bio, selectedPoems: [], evidence: [] };
  fs.writeFileSync(path.join(root, 'content/poets', `${id}.md`), `---\n${yamlStr(data)}\n---\n`);
}
for (const p of plan) {
  fs.writeFileSync(path.join(root, 'content/poems', `${p.id}.md`), `---\n${yamlStr(p.data)}\n---\n`);
}
/** 跨学段共用一篇正文的，把另一个学段插进已有文件的 syllabus.also，不新建重复页 */
let alsoAdded = 0;
for (const { id, sy } of crossStage) {
  const f = path.join(root, 'content/poems', `${id}.md`);
  const raw = fs.readFileSync(f, 'utf8');
  const block = raw.match(/^syllabus:\n(?: {2}.*\n)+/m);
  if (!block) {
    console.error(`✗ ${id} 没有 syllabus 块，无法补 also`);
    continue;
  }
  if (new RegExp(`^ {4}- stage: ${sy.stage}$`, 'm').test(block[0])) continue;
  const entry = [`  also:`, `    - stage: ${sy.stage}`, ...(sy.grade ? [`      grade: ${sy.grade}`] : []), ...(sy.term ? [`      term: ${sy.term}`] : []), `      order: ${sy.order}`].join('\n') + '\n';
  const next = block[0].includes('  also:\n')
    ? block[0].replace('  also:\n', `  also:\n${entry.slice('  also:\n'.length)}`)
    : `syllabus:\n${entry}${block[0].slice('syllabus:\n'.length)}`;
  fs.writeFileSync(f, raw.replace(block[0], next));
  alsoAdded++;
}
console.log(`\n✓ 新建作者 ${newPoets.length}、诗 ${plan.length} 篇，补跨学段 also ${alsoAdded} 处`);