/** 课标必背清单与统编教材实际收录的差异标识。字段由 scripts/mark-textbook.mjs 写入。 */
export type TextbookCode = '教材未单列' | '教材另课收录' | '教材同名另一篇' | '教材只收一部分' | '教材未见';

/** 短标签：标题区与教材顺序页共用 */
export const TEXTBOOK_LABEL: Record<TextbookCode, string> = {
  教材未单列: '课标必背 · 教材未单列',
  教材另课收录: '教材另课收录',
  教材同名另一篇: '教材所收为同名另一篇',
  教材只收一部分: '课标要求多于教材',
  教材未见: '教材目录未查到',
};

/** 一句话解释，用于列表页的 title 提示 */
export const TEXTBOOK_HINT: Record<TextbookCode, string> = {
  教材未单列: '课标附录要求背诵，统编教材未单列为课文',
  教材另课收录: '教材收了这一篇，但课名或册次与课标附录口径不同',
  教材同名另一篇: '教材所收的同名词是另一位作者的另一首',
  教材只收一部分: '教材只选了其中一部分，课标要求更多',
  教材未见: '按课标附收录入，统编教材目录中未查到这一课',
};

export const textbookLabel = (code?: string) => (code ? (TEXTBOOK_LABEL[code as TextbookCode] ?? code) : '');
export const textbookHint = (code?: string) => (code ? (TEXTBOOK_HINT[code as TextbookCode] ?? '') : '');