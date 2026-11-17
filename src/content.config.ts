import { defineCollection, reference, z } from 'astro:content';
import { glob } from 'astro/loaders';

/** 正文里可点击的字词标注：通假字、注释、意象、典故、作者、词牌 */
const markSchema = z.object({
  /** 要标注的原文片段（在本行内查找；重复时用 nth 指定第几次出现） */
  on: z.string(),
  nth: z.number().int().min(1).default(1),
  type: z.enum(['tongjia', 'gloss', 'imagery', 'allusion', 'poet', 'cipai', 'place']),
  /** 通假字：本字 */
  into: z.string().optional(),
  pinyin: z.string().optional(),
  /** 说明文字（gloss 用） */
  note: z.string().optional(),
  /** 指向 imagery / allusion / poet / cipai 集合的 id */
  ref: z.string().optional(),
});

const lineSchema = z.object({
  text: z.string(),
  /** 本行的白话译文 */
  gloss: z.string().optional(),
  marks: z.array(markSchema).default([]),
});

const evidenceSchema = z.object({
  label: z.string(),
  url: z.string().url(),
  note: z.string().optional(),
});

const commentarySchema = z.object({
  platform: z.enum(['bilibili', 'youtube', 'cctv', 'mooc', 'ximalaya', 'text']),
  title: z.string(),
  author: z.string(),
  url: z.string().url(),
  /** 大陆 / 海外 / 通用，解决 YouTube 大陆打不开的矛盾（K2） */
  region: z.enum(['mainland', 'overseas', 'both']).default('both'),
  /** B 站视频号，存在则可用官方外链播放器懒加载嵌入（K3） */
  bvid: z.string().optional(),
});

const poems = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/poems' }),
  schema: z.object({
    title: z.string(),
    dynasty: z.string(),
    author: reference('poets'),
    /** 体裁：诗 / 词 / 曲 / 乐府 / 诗经 / 楚辞 */
    form: z.string(),
    cipai: z.string().optional(),
    themeTags: z.array(z.string()).default([]),
    /** 教材维度（faceted，不做成树）。字段照抄 diuci/k12-chinese-poetry 的设计 */
    syllabus: z
      .object({
        stage: z.enum(['小学', '初中', '高中']).optional(),
        grade: z.string().optional(),
        /** 统编人教版册次对应的学期，如「高一上」「选择性必修中册」→「高二下」 */
        term: z.string().optional(),
        /** 学期顺序键：高一上 1000、高一下 2000……同册内按课标序号 */
        order: z.number().optional(),
        required: z.boolean().default(false),
        gaokaoNo: z.number().int().optional(),
        /** 课标必背清单与统编教材实际收录的差异。不写＝教材收录，页面不加标识。
         *  由 scripts/mark-textbook.mjs 依清单写入，改口径后重跑。 */
        textbook: z.enum(['教材未单列', '教材另课收录', '教材同名另一篇', '教材只收一部分', '教材未见']).optional(),
        textbookNote: z.string().optional(),
        /** 同一篇正文被两个学段同时收录（山居秋暝小学五上 + 高中课标、朝天子·咏喇叭初中九下 + 高中课标）。
         *  正文只存一份，另立的学段记在这里，教材顺序页与教材筛选都要认。 */
        also: z
          .array(
            z.object({
              stage: z.enum(['小学', '初中', '高中']),
              grade: z.string().optional(),
              term: z.string().optional(),
              order: z.number().optional(),
            }),
          )
          .default([]),
      })
      .optional(),
    /** 内容状态：精编层已校对 / AI 初稿待校对 / 长尾层只有原文 */
    status: z.enum(['proofread', 'draft', 'raw']).default('draft'),
    source: z.object({ dataset: z.string().optional(), url: z.string().url().optional() }),
    body: z.array(lineSchema),
    notes: z.array(z.object({ term: z.string(), text: z.string() })).default([]),
    translation: z.array(z.string()).default([]),
    background: z.string().default(''),
    appreciation: z.array(z.object({ angle: z.string(), text: z.string() })).default([]),
    meter: z
      .object({
        summary: z.string().optional(),
        rhyme: z.string().optional(),
        pattern: z.string().optional(),
      })
      .optional(),
    related: z.object({ imagery: z.array(z.string()).default([]), allusions: z.array(z.string()).default([]), poems: z.array(z.string()).default([]) }).default({ imagery: [], allusions: [], poems: [] }),
    evidence: z.array(evidenceSchema).default([]),
    commentary: z.array(commentarySchema).default([]),
  }),
});

const poets = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/poets' }),
  schema: z.object({
    name: z.string(),
    dynasty: z.string(),
    /** 生卒，字符串以容纳"约"字 */
    lifespan: z.string().default(''),
    zi: z.string().default(''),
    hao: z.string().default(''),
    styleTags: z.array(z.string()).default([]),
    /** 白话小传，必须自己写（开源数据是繁体文言且不能搬） */
    bio: z.string(),
    selectedPoems: z.array(z.string()).default([]),
    evidence: z.array(evidenceSchema).default([]),
  }),
});

const imagery = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/imagery' }),
  schema: z.object({
    name: z.string(),
    aliases: z.array(z.string()).default([]),
    emotionTags: z.array(z.string()).default([]),
    /** 适用场景标签，比情感更宽（送别/边塞/咏史…），供写诗页按「要求」推荐 */
    useTags: z.array(z.string()).default([]),
    /** 校对状态：与诗同一口径，供校对工作台统计 */
    status: z.enum(['proofread', 'draft']).default('draft'),
    /** 本义与诗意（自己组织文字） */
    literal: z.string(),
    poetic: z.string(),
    origin: z.string().default(''),
    dynastyTrend: z.string().default(''),
    examples: z
      .array(
        z.object({
          /** 引用诗句原文 */
          line: z.string(),
          /** 站内有该作品则填 id 可跳转；没有则只填 poemTitle 作书目引用 */
          poemId: z.string().optional(),
          poemTitle: z.string().optional(),
          poet: z.string(),
          /** 该句在本库中的定位 */
          note: z.string().optional(),
        }),
      )
      .default([]),
    evidence: z.array(evidenceSchema).default([]),
  }),
});

const allusions = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/allusions' }),
  schema: z.object({
    name: z.string(),
    variants: z.array(z.string()).default([]),
    status: z.enum(['proofread', 'draft']).default('draft'),
    emotionTags: z.array(z.string()).default([]),
    useTags: z.array(z.string()).default([]),
    meaning: z.string(),
    /** 典源：书名 + 篇名 */
    source: z.object({ book: z.string(), chapter: z.string().default('') }),
    sourceText: z.string().default(''),
    usage: z.string().default(''),
    examples: z.array(z.object({ line: z.string(), poemId: z.string().optional(), poemTitle: z.string().optional(), poet: z.string() })).default([]),
    evidence: z.array(evidenceSchema).default([]),
  }),
});

const cipai = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/cipai' }),
  schema: z.object({
    name: z.string(),
    aliases: z.array(z.string()).default([]),
    /** 别名下探：贺新郎 = 乳燕飞 = 金缕曲 */
    alsoKnownAs: z.array(z.string()).default([]),
    totalChars: z.number().int().optional(),
    stanzas: z.string().default(''),
    rhyme: z.string().default(''),
    intro: z.string(),
    /** 词谱只作参考，允许不按谱写（用户明确要求） */
    toneNotes: z.array(z.object({ clause: z.string(), pattern: z.string() })).default([]),
    representative: z.array(z.object({ poemId: z.string(), poet: z.string() })).default([]),
    evidence: z.array(evidenceSchema).default([]),
  }),
});

export const collections = { poems, poets, imagery, allusions, cipai };
