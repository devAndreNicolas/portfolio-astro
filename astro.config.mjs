// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');
const site = process.env.SITE_URL?.trim() || 'https://portfolio-andrenicolas.vercel.app';
const commercialPages = new Set(['/', '/servicos', '/sobre', '/contato']);

export default defineConfig({
  site,
  redirects: { '/about': '/sobre/' },
  integrations: [sitemap({
    filter(page) {
      const path = new URL(page).pathname.replace(/\/$/, '') || '/';
      return commercialPages.has(path) || /^\/servicos\/[a-z0-9-]+$/.test(path);
    },
    serialize(item) {
      return { ...item, url: item.url.endsWith('/') ? item.url : `${item.url}/` };
    },
  })],
});
