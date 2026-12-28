import { copyFileSync, cpSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [
    {
      name: 'copy-pages-assets',
      apply: 'build',
      writeBundle({ dir }) {
        cpSync('vendor/ocr', `${dir}/vendor/ocr`, { recursive: true });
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
