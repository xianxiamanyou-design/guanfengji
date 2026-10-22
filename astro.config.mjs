// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://guanfengji.qoder.site',
  // 内置浏览器 / 托管平台可能给目录地址补尾斜杠；never 会让 /browse/ 直接 404
  trailingSlash: 'ignore',
  build: { inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
});
