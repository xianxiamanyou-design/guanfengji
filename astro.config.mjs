// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: process.env.SITE_URL || 'https://guanfeng-fzlyo2i2g78.qoder.zone',
  trailingSlash: 'ignore',
  // Qoder Sites 禁用目录索引：/poems/x/ 会回退首页，所以一页输出一个 .html 文件，链接也指向它
  build: { format: 'file', inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
});
