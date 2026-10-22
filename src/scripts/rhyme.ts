/**
 * 改字押韵的数据引擎（纯前端，数据是构建时生成好的静态分片）。
 *
 * 两层加载：先取整套韵书的索引（每套 20–40KB），拿到「字→韵部」的反查表；
 * 查某个字时只再取它所在的那一个韵部分片（几 KB）。不做整包下载。
 *
 * 刻意不做的事：
 * - 不判断换字是否改变句意，只标「字义相近，仅供参考」
 * - 多音字不自动挑韵部，命中的每个韵部并列显示
 * - 平仄表没收录的字显示为空，不猜
 */

export type RhymeBookKey = 'pingshui' | 'cilin' | 'xinyun';

export const RHYME_BOOKS: { key: RhymeBookKey; name: string }[] = [
  { key: 'pingshui', name: '平水韵' },
  { key: 'cilin', name: '词林正韵' },
  { key: 'xinyun', name: '中华新韵' },
];

type UnitMeta = { id: string; label: string; tone: string; chars: string };
type BookIndex = { book: RhymeBookKey; name: string; units: UnitMeta[] };
type ShardItem = { c: string; t: string; g: string };
type Shard = { id: string; label: string; tone: string; items: ShardItem[] };

export type Candidate = {
  char: string;
  tone: string;
  gloss: string;
  similar: boolean;
};

export type RhymeGroup = {
  unitId: string;
  label: string;
  tone: string;
  total: number;
  candidates: Candidate[];
};

const STOP_CHARS = new Set('的了着也而是就都还又很把被从对向在有个这那之其所以为与及等等一不'.split(''));
const PUNCT = /[\s，。；：、（）()《》〈〉「」『』“”‘’·—…]/g;

/** 取字义里的实字，粗略当关键词用。例句（《》【】之后）不参与，否则会把无关的字算成重合 */
function keywords(gloss: string) {
  const core = gloss.split(/[《【（(]/)[0].replace(/<[^>]*>/g, '');
  const out = new Set<string>();
  for (const ch of core.replace(PUNCT, '')) {
    if (!STOP_CHARS.has(ch)) out.add(ch);
  }
  return out;
}

/** 字义相近＝实字重合度够高。只是提示方向，不是语义判断 */
function isSimilar(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return false;
  let hit = 0;
  for (const ch of a) if (b.has(ch)) hit += 1;
  return hit / Math.min(a.size, b.size) >= 0.34;
}

export class RhymeEngine {
  private indexes = new Map<RhymeBookKey, Promise<BookIndex>>();
  private charMap = new Map<RhymeBookKey, Promise<Map<string, UnitMeta[]>>>();
  private shards = new Map<string, Promise<Shard>>();

  constructor(private base = '/prosody') {}

  private getJson<T>(url: string): Promise<T> {
    return fetch(url).then((r) => {
      if (!r.ok) throw new Error(`取韵律数据失败：${url} (${r.status})`);
      return r.json() as Promise<T>;
    });
  }

  index(book: RhymeBookKey) {
    if (!this.indexes.has(book)) {
      this.indexes.set(book, this.getJson<BookIndex>(`${this.base}/${book}.json`));
    }
    return this.indexes.get(book)!;
  }

  /** 字 → 它所属的韵部（可能多个，多音字就会出现多个） */
  private reverse(book: RhymeBookKey) {
    if (!this.charMap.has(book)) {
      this.charMap.set(
        book,
        this.index(book).then((idx) => {
          const map = new Map<string, UnitMeta[]>();
          for (const u of idx.units) {
            for (const ch of u.chars) {
              const list = map.get(ch) ?? [];
              list.push(u);
              map.set(ch, list);
            }
          }
          return map;
        }),
      );
    }
    return this.charMap.get(book)!;
  }

  private shard(book: RhymeBookKey, unitId: string) {
    const key = `${book}/${unitId}`;
    if (!this.shards.has(key)) {
      this.shards.set(key, this.getJson<Shard>(`${this.base}/${book}/${unitId}.json`));
    }
    return this.shards.get(key)!;
  }

  async unitsOf(char: string, book: RhymeBookKey) {
    const map = await this.reverse(book);
    return map.get(char) ?? [];
  }

  /**
   * 给出与 char 同韵部的候选字。
   * exclude 传当前句子已经用掉的字，避免推一个句子里已经有的字。
   */
  async groupsFor(char: string, book: RhymeBookKey, exclude: Set<string>, limitPerGroup = 60): Promise<RhymeGroup[]> {
    const units = await this.unitsOf(char, book);
    if (!units.length) return [];

    const results: RhymeGroup[] = [];
    for (const u of units) {
      const shard = await this.shard(book, u.id);
      const self = shard.items.find((x) => x.c === char);
      const targetKeys = self?.g ? keywords(self.g) : new Set<string>();

      const scored = shard.items
        .filter((x) => x.c !== char && !exclude.has(x.c))
        .map((x) => ({
          char: x.c,
          tone: x.t,
          gloss: x.g,
          similar: isSimilar(targetKeys, x.g ? keywords(x.g) : new Set<string>()),
        }));

      // 字义相近的排前，其次是有字义收录的（更可能是常用字），最后保持韵书原序
      scored.sort((a, b) => {
        if (a.similar !== b.similar) return a.similar ? -1 : 1;
        const ag = a.gloss ? 1 : 0;
        const bg = b.gloss ? 1 : 0;
        if (ag !== bg) return bg - ag;
        return 0;
      });

      results.push({
        unitId: u.id,
        label: u.label,
        tone: u.tone,
        total: scored.length,
        candidates: scored.slice(0, limitPerGroup),
      });
    }

    return results;
  }
}

/** 取一行里最后一个汉字，作为默认的韵脚 */
export function rhymeCharOf(line: string) {
  const chars = [...line.trim()].filter((c) => /[\u4e00-\u9fff]/.test(c));
  return chars.length ? chars[chars.length - 1] : '';
}
