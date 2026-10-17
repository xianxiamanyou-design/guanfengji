/**
 * 把 frontmatter 里的 marks（on 字段指定的原文片段）解析成字符区间。
 * 构建期若找不到对应片段就直接报错，避免我写内容时手抖把标注位置写错而悄悄失效。
 */
export type Mark = {
  on: string;
  nth: number;
  type: string;
  into?: string;
  pinyin?: string;
  note?: string;
  ref?: string;
  start: number;
  end: number;
};

export function resolveMarks(text: string, marks: Omit<Mark, 'start' | 'end'>[]): Mark[] {
  const out: Mark[] = [];
  for (const m of marks) {
    let idx = -1;
    for (let n = 0; n < m.nth; n++) {
      idx = text.indexOf(m.on, idx + 1);
      if (idx === -1) break;
    }
    if (idx === -1) {
      throw new Error(
        `标注失效：在本句中找不到第 ${m.nth} 次出现的「${m.on}」。本句为：${text}`,
      );
    }
    out.push({ ...m, start: idx, end: idx + m.on.length });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** 把一句切成 [文字, 命中的 mark] 的片段序列，供模板渲染 */
export function segment(text: string, marks: Mark[]) {
  const parts: { text: string; mark?: Mark }[] = [];
  let cursor = 0;
  for (const m of marks) {
    if (m.start < cursor) continue; // 重叠标注：保留先出现的
    if (m.start > cursor) parts.push({ text: text.slice(cursor, m.start) });
    parts.push({ text: text.slice(m.start, m.end), mark: m });
    cursor = m.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return parts;
}

const markLabel: Record<string, string> = {
  tongjia: '通假字',
  gloss: '注释',
  imagery: '意象',
  allusion: '典故',
  poet: '作者',
  cipai: '词牌',
  place: '地名',
};

export const labelOf = (t: string) => markLabel[t] ?? '注解';
