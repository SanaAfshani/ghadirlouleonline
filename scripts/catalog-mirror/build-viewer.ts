/**
 * نمایشگر نسخه پشتیبان کاتالوگ‌ها را برای سرور آماده می‌کند: viewer.ts با esbuild در public/catalog-mirror/viewer.js
 * و worker پی‌دی‌اف‌جی‌اس کنارش. بخشی از `npm run build` است تا دکمه پنل ادمین روی سرور هم بتواند آن را آپلود کند.
 * (public/catalog-mirror در .gitignore است؛ هر build از نو ساخته می‌شود.)
 */
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

const OUT = path.join(process.cwd(), 'public', 'catalog-mirror');

export async function buildViewer(): Promise<void> {
  await mkdir(OUT, { recursive: true });
  // es2020: import.meta.url برای پیدا کردن worker لازم است (در es2019 خالی می‌شد)
  await build({ entryPoints: [path.join(__dirname, 'viewer.ts')], bundle: true, format: 'esm', minify: true, target: 'es2020', outfile: path.join(OUT, 'viewer.js'), logLevel: 'warning' });
  await copyFile(require.resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs'), path.join(OUT, 'pdf.worker.min.mjs'));
}

if (require.main === module) {
  buildViewer()
    .then(() => console.log('catalog mirror viewer → public/catalog-mirror'))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
