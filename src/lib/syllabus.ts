/**
 * 教材清单与站内作品的标题匹配。
 * 清单标题写作「悯农其二」「水调歌头」「行路难」，站内写「悯农二首·其二」「水调歌头·明月几时有」，
 * 所以先归一再比：去标点 → 取「其N」序数 → 去「二首」这类数量词。
 */

export type SyllabusEntry = {
  title: string;
  author: string;
  dynasty?: string;
  stage: string;
  grade?: string;
  /** 统编人教版学期，如「高一上」；非高中条目可能没有 */
  term?: string;
  /** 学期顺序键，高中为 1000–6999，同册内按课标序号 */
  order?: number;
  form: string;
  recite: string;
  gaokaoNo?: number;
};

export type PoemEntry = { id: string; title: string; author: string };

export type SyllabusSlot = { stage: string; grade?: string; term?: string; order?: number };

/** 同一篇正文被两个学段收录时（山居秋暝小学五上 + 高中课标），主学段之外还有 syllabus.also。
 *  教材顺序页、教材筛选、覆盖率审计都要按全部学段算，否则那一篇在另一个学段里是隐形的。 */
export function syllabusSlots(s: any): SyllabusSlot[] {
  if (!s?.stage) return [];
  return [{ stage: s.stage, grade: s.grade, term: s.term, order: s.order }, ...(s.also ?? [])];
}

export type MatchHow = 'exact' | 'prefix';

export type Match = {
  entry: SyllabusEntry;
  poemId: string;
  how: MatchHow;
  authorOk: boolean;
};

export type NeedCheck = {
  entry: SyllabusEntry;
  reason: '作者不一致' | '多个候选分不清';
  candidates: { poemId: string; title: string; author: string }[];
};

const PUNCT = /[《》〈〉「」『』（）()\[\]【】·・,，.。、；;：:！!？?—－\s]/g;

export function parseTitle(raw: string) {
  let t = String(raw).replace(PUNCT, '');
  let ordinal = '';
  const m = t.match(/其([一二三四五六七八九十百\d]+)/);
  if (m) {
    ordinal = m[1];
    t = t.replace(/其[一二三四五六七八九十百\d]+/g, '');
  }
  t = t.replace(/[一二三四五六七八九十百\d]+首/g, '');
  return { base: t, ordinal };
}

/** 《诗经》采风（佚名）与清单里的「佚名」视为同一作者 */
export function authorKey(raw: string) {
  const n = String(raw).replace(PUNCT, '');
  if (/佚名|无名氏|诗经/.test(n)) return '佚名';
  return n;
}

/**
 * 三级匹配：精确 → 前缀（站内标题常带词牌后的副题）→ 作者核对。
 * 作者对不上的仍算匹配，但会进「需人工核对」，不静默计入。
 */
export function matchSyllabus(entries: SyllabusEntry[], poems: PoemEntry[]) {
  const parsedPoems = poems.map((p) => ({ ...p, ...parseTitle(p.title), akey: authorKey(p.author) }));
  const matches: Match[] = [];
  const unmatched: SyllabusEntry[] = [];
  const needCheck: NeedCheck[] = [];

  for (const entry of entries) {
    const want = parseTitle(entry.title);
    const wkey = authorKey(entry.author);
    const cands: { p: (typeof parsedPoems)[number]; how: MatchHow }[] = [];

    for (const p of parsedPoems) {
      if (p.ordinal && want.ordinal && p.ordinal !== want.ordinal) continue;
      let how: MatchHow | null = null;
      if (p.base === want.base && p.ordinal === want.ordinal) how = 'exact';
      else if (p.base.startsWith(want.base) || want.base.startsWith(p.base)) how = 'prefix';
      if (how) cands.push({ p, how });
    }

    if (!cands.length) {
      unmatched.push(entry);
      continue;
    }

    const score = (c: (typeof cands)[number]) =>
      (authorKey(c.p.author) === wkey ? 2 : 0) + (c.how === 'exact' ? 1 : 0);
    cands.sort((a, b) => score(b) - score(a));
    const top = cands.filter((c) => score(c) === score(cands[0]));

    if (top.length > 1) {
      needCheck.push({
        entry,
        reason: '多个候选分不清',
        candidates: top.map((c) => ({ poemId: c.p.id, title: c.p.title, author: c.p.author })),
      });
      continue;
    }

    const best = top[0];
    const authorOk = authorKey(best.p.author) === wkey;
    matches.push({ entry, poemId: best.p.id, how: best.how, authorOk });
    if (!authorOk) {
      needCheck.push({
        entry,
        reason: '作者不一致',
        candidates: [{ poemId: best.p.id, title: best.p.title, author: best.p.author }],
      });
    }
  }

  return { matches, unmatched, needCheck };
}
