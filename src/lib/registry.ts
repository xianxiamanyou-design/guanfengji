import { getCollection } from 'astro:content';

export type EntryInfo = { title: string; href: string; summary: string; kind: string };

/** 把所有词条汇成一张表，供正文里的标注找到跳转目标 */
export async function buildRegistry() {
  const [poems, poets, imagery, allusions, cipai] = await Promise.all([
    getCollection('poems'),
    getCollection('poets'),
    getCollection('imagery'),
    getCollection('allusions'),
    getCollection('cipai'),
  ]);

  const entries: Record<string, EntryInfo> = {};
  const put = (key: string, v: EntryInfo) => {
    entries[key] = v;
  };

  for (const e of poets) {
    put(`poet:${e.id}`, { title: e.data.name, href: `/poets/${e.id}.html`, summary: firstSentence(e.data.bio), kind: '作者' });
    put(e.data.name, { title: e.data.name, href: `/poets/${e.id}.html`, summary: firstSentence(e.data.bio), kind: '作者' });
  }
  for (const e of imagery) {
    put(`imagery:${e.id}`, { title: e.data.name, href: `/imagery/${e.id}.html`, summary: firstSentence(e.data.poetic), kind: '意象' });
    for (const a of e.data.aliases ?? []) put(a, { title: e.data.name, href: `/imagery/${e.id}.html`, summary: firstSentence(e.data.poetic), kind: '意象' });
  }
  for (const e of allusions) {
    put(`allusion:${e.id}`, { title: e.data.name, href: `/allusions/${e.id}.html`, summary: firstSentence(e.data.meaning), kind: '典故' });
  }
  for (const e of cipai) {
    put(`cipai:${e.id}`, { title: e.data.name, href: `/cipai/${e.id}.html`, summary: firstSentence(e.data.intro), kind: '词牌' });
  }

  return { poems, poets, imagery, allusions, cipai, entries };
}

/** 反向链接：哪些诗用了这个意象 / 典故 / 词牌 / 作者（D5，构建期算，代价极小） */
export function backlinksFor(kind: 'poet' | 'imagery' | 'allusion' | 'cipai', id: string, poems: any[]) {
  const refKey = `${kind}:${id}`;
  return poems.filter((p) => {
    if (kind === 'poet') return p.data.author?.id === id || p.data.author === id;
    if (p.data.cipai === id && kind === 'cipai') return true;
    // related 的键是 imagery / allusions / poems，不能简单加 s
    const relKey = kind === 'imagery' ? 'imagery' : `${kind}s`;
    const inRelated = ((p.data.related as any)?.[relKey] ?? []).includes(id);
    const inMarks = (p.data.body ?? []).some((l: any) => (l.marks ?? []).some((m: any) => m.type === kind && m.ref === id));
    return inRelated || inMarks;
  });
}

/** 检索页用的词条索引：意象、典故、词牌各一条，摘要截到 40 字 */
export function buildLexiconIndex(imagery: any[], allusions: any[], cipai: any[]) {
  const cut = (s: string) => firstSentence(s ?? '').slice(0, 40);
  return [
    ...imagery.map((e) => ({
      kind: '意象',
      id: e.id,
      name: e.data.name,
      alts: (e.data.aliases ?? []).join(''),
      tags: [...(e.data.emotionTags ?? []), ...(e.data.useTags ?? [])],
      summary: cut(e.data.literal),
      href: `/imagery/${e.id}.html`,
    })),
    ...allusions.map((e) => ({
      kind: '典故',
      id: e.id,
      name: e.data.name,
      alts: (e.data.variants ?? []).join(''),
      tags: [...(e.data.emotionTags ?? []), ...(e.data.useTags ?? [])],
      summary: cut(e.data.meaning),
      href: `/allusions/${e.id}.html`,
    })),
    ...cipai.map((e) => ({
      kind: '词牌',
      id: e.id,
      name: e.data.name,
      alts: [...(e.data.aliases ?? []), ...(e.data.alsoKnownAs ?? [])].join(''),
      tags: [],
      summary: cut(e.data.intro),
      href: `/cipai/${e.id}.html`,
    })),
  ];
}

export function firstSentence(text: string) {
  const t = (text ?? '').trim();
  const i = t.search(/[。！？]/);
  return i > 0 ? t.slice(0, i + 1) : t.slice(0, 60);
}

/** 给检索页用的索引（精编层；37 万首的长尾层走后端查询，见 H4） */
export function buildSearchIndex(poems: any[], poets: any[]) {
  const poetName = (id: string) => poets.find((p) => p.id === id)?.data.name ?? '';
  return poems.map((p) => ({
    id: p.id,
    title: p.data.title,
    author: poetName(p.data.author?.id ?? p.data.author),
    dynasty: p.data.dynasty,
    form: p.data.form,
    tags: p.data.themeTags ?? [],
    lines: (p.data.body ?? []).map((l: any) => l.text).join(''),
    status: p.data.status,
    syllabus: [p.data.syllabus?.stage, ...(p.data.syllabus?.also ?? []).map((x: any) => x.stage)].filter(Boolean).join(' '),
  }));
}
