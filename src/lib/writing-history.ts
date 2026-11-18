export type WritingRoute = 'gesture' | 'landscape' | 'distance';
export type WritingContext = {
  scene: 'farewell';
  person: string;
  detail: string;
  intention: string;
  tone: string;
  route: WritingRoute | '';
};
export type WritingVersion = { text: string; reason: string; at: number };

export const VERSION_LIMIT = 20;
export const emptyContext = (): WritingContext => ({
  scene: 'farewell', person: '', detail: '', intention: '', tone: '温和', route: '',
});

export function readContext(value: unknown): WritingContext | undefined {
  if (!value || typeof value !== 'object' || (value as any).scene !== 'farewell') return;
  const v = value as Record<string, unknown>;
  const text = (key: string, max: number) => typeof v[key] === 'string' ? (v[key] as string).slice(0, max) : '';
  return {
    scene: 'farewell', person: text('person', 80), detail: text('detail', 500),
    intention: text('intention', 500), tone: text('tone', 20) || '温和',
    route: ['gesture', 'landscape', 'distance'].includes(String(v.route)) ? v.route as WritingRoute : '',
  };
}

export function readVersions(value: unknown): WritingVersion[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v) => v && typeof v.text === 'string' && v.text.trim() &&
    typeof v.at === 'number' && Number.isFinite(v.at))
    .slice(0, VERSION_LIMIT)
    .map((v) => ({ text: v.text, reason: typeof v.reason === 'string' ? v.reason.slice(0, 500) : '', at: v.at }));
}

// 初稿始终保留；满额后轮换最近的修改稿。
export function appendVersion(versions: WritingVersion[], text: string, reason = ''): WritingVersion[] {
  const body = text.trim();
  if (!body || versions.at(-1)?.text === body) return versions;
  const next = [...versions, { text: body, reason: reason.trim().slice(0, 500), at: Date.now() }];
  return next.length <= VERSION_LIMIT ? next : [next[0], ...next.slice(-(VERSION_LIMIT - 1))];
}

export function writingHistoryMarkdown(draft: { context?: unknown; versions?: unknown }): string[] {
  const context = readContext(draft.context);
  const versions = readVersions(draft.versions);
  const lines: string[] = [];
  if (context) {
    lines.push('#### 写作缘由', '', '场景：送别');
    if (context.person) lines.push(`送给谁：${context.person}`);
    if (context.detail) lines.push(`记住的细节：${context.detail}`);
    if (context.intention) lines.push(`想说的话：${context.intention}`);
    lines.push(`语气：${context.tone}`, '');
  }
  if (versions.length) {
    lines.push('#### 写作过程', '');
    versions.forEach((v, i) => {
      lines.push(`##### ${i === 0 ? '初稿' : `修改稿 ${i}`}`, '', v.text, '');
      if (v.reason) lines.push(`修改缘由：${v.reason}`, '');
    });
  }
  return lines;
}
