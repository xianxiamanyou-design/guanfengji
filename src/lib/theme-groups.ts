/**
 * 分类浏览页的主题大类分组（展示层映射，不改动 content/ 数据）。
 * 将 146 个细碎 themeTags 归入 8 大类折叠展示；未在表中的标签自动归入「其他主题」兜底。
 */

export type ThemeGroupDef = {
  id: string;
  label: string;
  tags: string[];
};

export const THEME_GROUPS: ThemeGroupDef[] = [
  {
    id: 'nature-season',
    label: '山水田园与时令',
    tags: [
      '山水', '春天', '秋天', '秋日', '秋', '冬景', '夏日', '雨后',
      '月', '中秋', '水月', '江月', '田园', '山河', '泰山',
      '登高', '记游', '望远', '乡里',
    ],
  },
  {
    id: 'travel-parting',
    label: '羁旅思乡与离别',
    tags: [
      '思乡', '行旅', '羁旅', '漂泊', '游历', '游子', '游子思妇',
      '送别友人', '离别', '思念', '怀人',
    ],
  },
  {
    id: 'history-frontier',
    label: '咏史怀古与边塞',
    tags: [
      '兴亡', '怀古', '咏史', '塞外', '战争', '同袍',
      '史记', '史传', '史论', '史序', '春秋', '魏晋', '六国', '赂秦', '秦地',
      '屈原', '诸葛亮', '后唐庄宗', '谋略', '外交辞令',
    ],
  },
  {
    id: 'aspiration-life',
    label: '言志修身与人生感慨',
    tags: [
      '言志', '修身', '品格', '进取', '旷达', '安贫', '养气',
      '生死', '时间', '时光', '生命短促', '迟暮',
      '自况', '自解', '怀才不遇', '失意', '壮志未酬', '贬谪', '惘然', '愁',
      '宇宙意识', '宇宙之问',
    ],
  },
  {
    id: 'philosophy-argument',
    label: '诸子礼乐与论辩说理',
    tags: [
      '说理', '诸子', '诸子散文', '儒家', '道家', '墨家',
      '论语', '礼记', '礼乐', '语录', '无用之用',
      '论辩', '论说', '寓言', '物喻',
      '劝学', '求学', '从师', '师道', '积累', '师生问答',
    ],
  },
  {
    id: 'politics-society',
    label: '政治讽喻与民生社会',
    tags: [
      '讽喻', '政治理想', '理想社会', '忠谏', '策论', '警戒',
      '民生', '社会', '劳动', '农事', '采集', '俭惜', '宦官', '富贵', '恩情',
    ],
  },
  {
    id: 'affection-leisure',
    label: '亲情爱情与闲居雅趣',
    tags: [
      '亲情', '母子', '爱情', '相思', '约会', '赠物', '闺怨', '梳妆', '七夕',
      '悼亡', '追忆', '记梦',
      '闲居', '隐逸', '归隐', '闲愁', '不寐', '饮酒', '雅集',
      '居处', '园亭', '书斋', '人事', '琐事', '养生',
    ],
  },
  {
    id: 'objects-poetics',
    label: '咏物技艺与文论体裁',
    tags: [
      '咏物', '惜花', '技艺', '巧思',
      '书信', '序跋', '文论', '民歌', '重章叠句', '白描', '诚斋体', '桐城派', '干谒',
    ],
  },
];

export type GroupedThemes = {
  id: string;
  label: string;
  items: { value: string; label: string; count: number }[];
};

export function groupThemeTags(tagCounts: Map<string, number>): GroupedThemes[] {
  const used = new Set<string>();
  const groups: GroupedThemes[] = [];

  for (const def of THEME_GROUPS) {
    const items = def.tags
      .filter((t) => tagCounts.has(t))
      .map((t) => {
        used.add(t);
        return { value: t, label: t, count: tagCounts.get(t)! };
      })
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-Hans'));
    if (items.length) groups.push({ id: def.id, label: def.label, items });
  }

  const leftover = [...tagCounts.entries()]
    .filter(([t]) => !used.has(t))
    .map(([t, count]) => ({ value: t, label: t, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-Hans'));

  if (leftover.length) {
    groups.push({ id: 'other', label: '其他主题', items: leftover });
  }

  return groups;
}
