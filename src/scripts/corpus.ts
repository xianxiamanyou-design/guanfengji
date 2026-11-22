/**
 * 9 万首经典语料库（全唐诗·全宋词·全元曲·诗经楚辞蒙学）客户端按需加载与检索
 * 数据位于 /corpus/manifest.json 与 /corpus/*.json.gz
 * 自动兼容托管服务器已解压或原始 gzip 二进制流（通过 0x1f 0x8b 魔数识别）。
 */

export type CorpusRow = [title: string, author: string, tag: string, lines: string[]];

export type CorpusShard = {
  id: string;
  file: string;
  label: string;
  category: string;
  count: number;
  rawBytes: number;
  gzBytes: number;
};

export type CorpusManifest = {
  version: number;
  totalCount: number;
  totalRawBytes: number;
  totalGzBytes: number;
  categories: { key: string; count: number }[];
  shards: CorpusShard[];
};

export type CorpusHit = {
  title: string;
  author: string;
  tag: string;
  lines: string[];
  matchedLine: string;
  score: number;
};

let manifestPromise: Promise<CorpusManifest> | null = null;
const shardCache = new Map<string, Promise<CorpusRow[]>>();

export function loadCorpusManifest(): Promise<CorpusManifest> {
  if (!manifestPromise) {
    manifestPromise = fetch('/corpus/manifest.json').then((r) => {
      if (!r.ok) throw new Error('经典语料清单加载失败');
      return r.json();
    });
  }
  return manifestPromise;
}

async function decodeShardBuffer(buf: ArrayBuffer): Promise<CorpusRow[]> {
  const u8 = new Uint8Array(buf);
  // 检查是否为 gzip 魔数 0x1f 0x8b
  if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('当前浏览器不支持原生 Gzip 解压');
    }
    const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
    const text = await new Response(stream).text();
    return JSON.parse(text);
  }
  const text = new TextDecoder().decode(u8);
  return JSON.parse(text);
}

export function loadShard(shard: CorpusShard): Promise<CorpusRow[]> {
  let p = shardCache.get(shard.id);
  if (!p) {
    p = fetch(shard.file)
      .then((r) => {
        if (!r.ok) throw new Error(`语料分片 ${shard.label} 加载失败`);
        return r.arrayBuffer();
      })
      .then(decodeShardBuffer);
    shardCache.set(shard.id, p);
  }
  return p;
}

function norm(s: string) {
  return (s ?? '').toLowerCase().replace(/[\s，。、；：？！「」『』（）()《》〈〉·\-—]/g, '');
}

const hanOnly = (s: string) => (s ?? '').replace(/[^\u4e00-\u9fff]/g, '');

export async function searchCorpus(
  rawQuery: string,
  options: {
    category?: string;
    limit?: number;
    onProgress?: (loadedShards: number, totalShards: number) => void;
  } = {},
): Promise<{ totalMatches: number; items: CorpusHit[] }> {
  const q = norm(rawQuery);
  if (!q) return { totalMatches: 0, items: [] };

  const manifest = await loadCorpusManifest();
  const targetShards = options.category
    ? manifest.shards.filter((s) => s.category === options.category)
    : manifest.shards;

  const limit = options.limit ?? 30;
  const hits: CorpusHit[] = [];
  let totalMatches = 0;
  let done = 0;

  const shardLists = await Promise.all(
    targetShards.map(async (shard) => {
      const rows = await loadShard(shard);
      done++;
      options.onProgress?.(done, targetShards.length);
      return rows;
    }),
  );

  for (const rows of shardLists) {
    for (const [title, author, tag, lines] of rows) {
      const tNorm = norm(title);
      const aNorm = norm(author);
      const tHit = tNorm.includes(q);
      const aHit = aNorm.includes(q);
      let matchedLine = '';
      if (!tHit && !aHit) {
        for (const l of lines) {
          if (norm(l).includes(q)) {
            matchedLine = l;
            break;
          }
        }
        if (!matchedLine) continue;
      } else {
        matchedLine = lines.find((l) => norm(l).includes(q)) ?? lines[0] ?? '';
      }

      totalMatches++;
      const score = (tHit ? 6 : 0) + (aHit ? 5 : 0) + (norm(matchedLine).includes(q) ? 2 : 0);
      if (hits.length < limit * 4) {
        hits.push({ title, author, tag, lines, matchedLine, score });
      }
    }
  }

  hits.sort((a, b) => b.score - a.score);
  return { totalMatches, items: hits.slice(0, limit) };
}

/**
 * 供飞花令在 9 万首经典语料库中异步核验诗句出处
 */
export async function findLineInCorpus(
  lineHan: string,
): Promise<{ title: string; author: string; tag: string; fullLine: string } | null> {
  if (!lineHan || lineHan.length < 4) return null;
  const manifest = await loadCorpusManifest();
  for (const shard of manifest.shards) {
    const rows = await loadShard(shard);
    for (const [title, author, tag, lines] of rows) {
      for (const l of lines) {
        if (hanOnly(l).includes(lineHan)) {
          return { title, author, tag, fullLine: l };
        }
      }
    }
  }
  return null;
}
