// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://guanfengji.qoder.site',
  trailingSlash: 'never',
  build: { inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
});
