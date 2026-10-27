/**
 * 全站唯一配置项。
 * 站名将来可能再改（D009：用户说「观风集」是暂用名）——只改这个文件，不要在任何页面里硬写站名。
 */

export const site = {
  /** 站名。改名只动这一行。 */
  name: '观风集',
  /** 原名，用于"曾用名"提示与仓库对应关系 */
  formerName: '风雅颂',
  /** 一句话说明，用于 SEO 描述和页脚 */
  tagline: '中国古典诗词知识库 · 读一首诗，顺藤摸瓜走十跳',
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
  /** 背景素材声明：当前三张是 AI 生成的占位图，正式素材替换后须逐张写明出处 */
  imageCredit: '背景为 AI 生成的示例图，仅作占位；正式上线前替换为有明确授权的画作并注明出处',
  /** 备案信息：上线时填号码，留空则页脚不显示。号码必须与备案系统一字不差。 */
  icp: {
    number: '',
    href: 'https://beian.miit.gov.cn/',
  },
  /** 公安联网备案：上线后 30 日内办，办下来再填号码与含 recordcode 的链接。 */
  police: {
    number: '',
    href: 'https://beian.mps.gov.cn/',
  },
};

/**
 * 导航标签的默认名。用户可在「设置」里自定义改名（G8/N5），
 * 但默认必须是这些规范名，否则新用户不知道是干什么用的、不敢点。
 */
export const navDefaults = [
  { key: 'browse', label: '分类浏览', href: '/browse' },
  { key: 'syllabus', label: '教材顺序', href: '/syllabus' },
  { key: 'search', label: '检索', href: '/search' },
  { key: 'write', label: '写诗', href: '/write' },
  { key: 'collection', label: '我的诗集', href: '/collection' },
  { key: 'proofread', label: '校对台', href: '/proofread' },
] as const;

export type NavKey = (typeof navDefaults)[number]['key'];

/** 内置背景：当前为 AI 生成的占位图，正式素材待替换 */
export const backgrounds = [
  { id: 'xishan', label: '远山 · 淡雅', src: '/backgrounds/xishan.jpg' },
  { id: 'zaochun', label: '空阔 · 平远', src: '/backgrounds/zaochun.jpg' },
  { id: 'fuchun', label: '江岸 · 平远', src: '/backgrounds/fuchun.jpg' },
  { id: 'plain', label: '素宣（无画）', src: '' },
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
