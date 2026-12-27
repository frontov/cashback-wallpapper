import { copyFileSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [
    {
      name: 'copy-pages-assets',
      apply: 'build',
      writeBundle({ dir }) {
        for (const file of [
          'CNAME',
          'favicon.ico',
          'apple-touch-icon.png',
          'manifest.webmanifest',
          'assets/icon-192.png',
        ]) {
          copyFileSync(file, `${dir}/${file}`);
        }
      },
    },
  ],
});
