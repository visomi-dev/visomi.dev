import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const source = fileURLToPath(new URL('../assets/brand/isotype.svg', import.meta.url));
const output = new URL('../apps/web/site/public/', import.meta.url);
const background = '#fafafa';
const faviconSizes = [16, 32, 48];
const manifestSizes = [192, 512];

function renderIcon(size) {
  const insetSize = Math.round(size * 0.8);
  const start = Math.floor((size - insetSize) / 2);
  const end = size - insetSize - start;

  return sharp(source)
    .resize(insetSize, insetSize, { fit: 'contain', background })
    .extend({ top: start, bottom: end, left: start, right: end, background })
    .flatten({ background })
    .png()
    .toBuffer();
}

function encodeIco(images) {
  const directory = Buffer.alloc(6 + 16 * images.length);

  directory.writeUInt16LE(1, 2); // ICO file type
  directory.writeUInt16LE(images.length, 4);

  let offset = directory.length;

  for (const [index, { size, png }] of images.entries()) {
    const entry = 6 + index * 16;

    directory[entry] = size;
    directory[entry + 1] = size;
    directory.writeUInt16LE(1, entry + 4); // color planes
    directory.writeUInt16LE(24, entry + 6); // bits per pixel
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  }

  return Buffer.concat([directory, ...images.map(({ png }) => png)]);
}

const favicon = await Promise.all(
  faviconSizes.map(async (size) => {
    const png = await renderIcon(size);

    return { size, png };
  }),
);
const manifest = {
  name: 'visomi.dev',
  start_url: '/',
  theme_color: background,
  background_color: background,
  icons: manifestSizes.map((size) => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
};

await Promise.all([
  writeFile(new URL('favicon.ico', output), encodeIco(favicon)),
  ...[180, ...manifestSizes].map(async (size) => {
    const png = await renderIcon(size);
    const filename = size === 180 ? 'apple-touch-icon.png' : `icon-${size}.png`;

    await writeFile(new URL(filename, output), png);
  }),
  writeFile(new URL('site.webmanifest', output), JSON.stringify(manifest, null, 2) + '\n'),
]);
