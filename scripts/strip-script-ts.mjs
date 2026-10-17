/**
 * 把页面内联脚本里的 TypeScript 语法剥成纯 JavaScript。
 * 原因：这一版 Astro 不把 .astro 内联 <script> 里的类型注解剥掉，esbuild 按 JS 解析直接失败。
 * 只做机械替换，不改逻辑；跑完必须用 astro build 验证。
 */
import fs from 'node:fs';

const files = [
  'src/pages/collection.astro',
  'src/pages/search.astro',
  'src/pages/write.astro',
  'src/pages/settings.astro',
  'src/pages/poems/[id].astro',
];

for (const f of files) {
  let s = fs.readFileSync(f, 'utf8');
  const before = s;

  // 只处理 <script> ... </script> 区块
  s = s.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/g, (m, open, code, close) => {
    if (!code.trim()) return m;
    if (/\bis:inline\b/.test(open)) return m;
    let c = code;
    c = c.replace(/querySelector(?:All)?<[^(]*?>/g, (x) => x.startsWith('querySelectorAll') ? 'querySelectorAll' : 'querySelector');
    c = c.replace(/\s+as\s+(?:const\s+)?[A-Za-z_$][\w$]*(?:\s*\|\s*[A-Za-z_$][\w$]*)*(?:<[^>]*>)?(\[\])?/g, '');
    c = c.replace(/(\b(?:const|let|var)\s+[A-Za-z_$][\w$]*)\s*:\s*[^=;\n]+(?=\s*=)/g, '$1');
    c = c.replace(/(\b(?:function\s+\w+|\w+)\s*\([^)]*\))\s*:\s*[^={\n]+(?=\s*[{=])/g, '$1');
    c = c.replace(/(\w|\))!(?=[.\s);\],=])/g, '$1');
    return open + c + close;
  });

  if (s !== before) {
    fs.writeFileSync(f, s);
    console.log('已改写 ' + f);
  } else {
    console.log('无需改写 ' + f);
  }
}
