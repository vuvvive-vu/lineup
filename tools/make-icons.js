/* Генерация иконок приложения из исходника ЛОГОТИП.png (квадрат 1254×1254).
   Запуск: npm run icons
   Кладёт готовые PNG в public/assets, сам исходник не трогает. */
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'ЛОГОТИП.png');
const OUT = path.join(ROOT, 'public', 'assets');
const BG = '#4d0110';

const png = { compressionLevel: 9, palette: true, quality: 92 };
const sizes = [
  ['logo-mark.png', 512],
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['favicon-32.png', 32],
  ['favicon-16.png', 16],
];

(async () => {
  if (!fs.existsSync(SRC)) {
    console.error('Нет файла ' + SRC + ' — положи туда квадратный логотип (PNG).');
    process.exit(1);
  }
  for (const [name, size] of sizes) {
    await sharp(SRC).resize(size, size, { fit: 'cover' }).png(png).toFile(path.join(OUT, name));
    console.log(name, size + 'x' + size);
  }
  // maskable: логотип меньше, чтобы круглый/скруглённый кроп Android не срезал букву
  const inner = await sharp(SRC).resize(448, 448, { fit: 'cover' }).png().toBuffer();
  await sharp({ create: { width: 512, height: 512, channels: 3, background: BG } })
    .composite([{ input: inner, left: 32, top: 32 }])
    .png(png)
    .toFile(path.join(OUT, 'icon-maskable-512.png'));
  console.log('icon-maskable-512.png 512x512');
})();
