// Lossless WebP of a finished sheet. It keeps every pixel that can be seen, and
// weighs much less than PNG. Same input, same bytes.
import sharp from 'sharp';

const WEBP = { lossless: true, quality: 100, effort: 6 };

/** `image` is what sharp opens. Throws if a pixel has changed. */
export async function packSheet(image) {
  const pixels = (source) =>
    sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data, info } = await pixels(image);
  const sheet = await sharp(data, { raw: info }).webp(WEBP).toBuffer();
  const { data: packed } = await pixels(sheet);
  for (let i = 0; i < data.length; i += 4) {
    // What is fully clear has no colour of its own.
    const end = data[i + 3] === 0 ? 3 : 0;
    for (let k = 3; k >= end; k--) {
      if (data[i + k] !== packed[i + k]) {
        throw new Error('The WebP does not match the drawing');
      }
    }
  }
  return sheet;
}
