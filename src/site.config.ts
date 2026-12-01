/**
 * 全站唯一配置项。
 * 站名已定稿为「观风集」（D009）——只改这个文件，不要在任何页面里硬写站名。
 */

export const site = {
  /** 站名。改名只动这一行。 */
  name: '观风集',
  /** 原名，用于"曾用名"提示与仓库对应关系 */
  formerName: '风雅颂',
  /** 一句话说明，用于 SEO 描述和页脚 */
  tagline: '读古人的诗，写自己的生活',
  /** 印章文字（logo 用），四字为宜 */
  seal: '观风集',
  /** 浏览器标签页标题模板，{title} 会被替换 */
  titleTemplate: '{title} · ' + '观风集',
  /** 页脚署名与许可 */
  license: {
    code: 'MIT',
    content: 'CC BY-NC-SA 4.0',
    contentNote: '本站撰写的注释、译文、赏析、意象与典故解释',
  },
  /** 背景素材声明：三张均为公有领域宋画，逐图出处写在 backgrounds[].credit */
  imageCredit: '内置背景取自公有领域宋画高清扫描，本站裁切并调淡以适应纸面',
  /** 备案信息：上线时填号码，留空则页脚不显示。号码必须与备案系统一字不差。 */
  icp: {
    number: process.env.ICP_NUMBER ?? '鲁ICP备2026064081号-1',
    href: 'https://beian.miit.gov.cn/',
  },
  /** 公安联网备案：上线后 30 日内办，办下来再填号码与含 recordcode 的链接。 */
  police: {
    number: process.env.POLICE_NUMBER || '',
    href: 'https://beian.mps.gov.cn/',
  },
};

/**
 * 导航标签的默认名。用户可在「设置」里自定义改名（G8/N5），
 * 但默认必须是这些规范名，否则新用户不知道是干什么用的、不敢点。
 */
export const navDefaults = [
  { key: 'browse', label: '分类浏览', href: '/browse.html' },
  { key: 'syllabus', label: '教材顺序', href: '/syllabus.html' },
  { key: 'search', label: '检索', href: '/search.html' },
  { key: 'write', label: '写诗', href: '/write.html' },
  { key: 'collection', label: '我的诗集', href: '/collection.html' },
] as const;

export type NavKey = (typeof navDefaults)[number]['key'];

/** 内置背景：公有领域宋画，裁切与调淡参数见 scripts/build-backgrounds.mjs，出处见 public/backgrounds/SOURCES.md */
export const backgrounds = [
  {
    id: 'xishan',
    label: '远山 · 淡雅',
    src: '/backgrounds/xishan.jpg',
    credit: '北宋 范宽《溪山行旅图》局部 · 台北故宫博物院藏 · 公有领域',
    creditUrl:
      'https://commons.wikimedia.org/wiki/File%3A%E8%B0%BF%E5%B1%B1%E8%A1%8C%E6%97%85%E5%9B%BE%E8%BD%B4.%E6%BA%AA%E5%B1%B1%E8%A1%8C%E6%97%85%E5%9B%BE.%E5%AE%8B.%E8%8C%83%E5%AE%BD.%E7%BB%A2%E6%9C%AC%E6%B5%85%E8%AE%BE%E8%89%B2.%E5%8F%B0%E5%8C%97%E6%95%85%E5%AE%AB%E5%8D%9A%E7%89%A9%E9%99%A2%E8%97%8F.jpg',
  },
  {
    id: 'zaochun',
    label: '空阔 · 平远',
    src: '/backgrounds/zaochun.jpg',
    credit: '北宋 郭熙《早春图》局部 · 台北故宫博物院藏 · 公有领域',
    creditUrl: 'https://commons.wikimedia.org/wiki/File%3AGuo_Xi_-_Early_Spring_%28large%29.jpg',
  },
  {
    id: 'qingyuan',
    label: '江岸 · 平远',
    src: '/backgrounds/qingyuan.jpg',
    credit: '南宋 夏圭《溪山清远图》局部 · 台北故宫博物院藏 · 公有领域',
    creditUrl: 'https://commons.wikimedia.org/wiki/File%3AXia_Gui_-_Pure_and_Remote_View_of_Streams_and_Mountains_-_right_half.jpg',
  },
  { id: 'plain', label: '素宣（无画）', src: '', credit: '素宣（无画）', creditUrl: '' },
];

/** 设计变量：水墨淡雅留白路线（G1）。配色参考 chinese-colors（MIT）的传统色 */
export const tokens = {
  ink: '#2b2b2b',
  inkSoft: '#4a4a48',
  inkFaint: '#7d7a72',
  paper: '#f6f1e4',
  paperDeep: '#ece3d0',
  sealRed: '#a83c2c',
  /** 正文标注配色：意象＝石绿，典故＝赭石，通假字＝靛青，注释＝墨灰 */
  markImagery: '#2f6b52',
  markAllusion: '#8a4a22',
  markTongjia: '#2c5b7a',
  markGloss: '#55524a',
  accent: '#8a6a3b',
  rule: 'rgba(43, 43, 43, 0.14)',
  /** 正文在自定义深色背景上要落到这个半透明底上，保证对比度（WCAG AA 4.5:1） */
  scrim: 'rgba(246, 241, 228, 0.92)',
};
