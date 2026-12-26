// Makes the WebP and AVIF versions of the photos in photos.json. Run in web/: node scripts/photos.mjs (needs network)
import fs from 'node:fs';
import sharp from 'sharp';
const PHOTOS = JSON.parse(fs.readFileSync('scripts/photos.json', 'utf8'));
await Promise.all(PHOTOS.map(async (p) => {
  let source = Buffer.from(await (await fetch(`${p.raw}&w=2400&q=90&fm=jpg`)).arrayBuffer());
  if (p.cover) { // paint plain cardboard over a sticker, so that no mark of another company is visible
        const { width, height } = await sharp(source).metadata();
    const patch = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${p.cover}</svg>`);
    source = await sharp(source).composite([{ input: patch }]).jpeg({ quality: 95 }).toBuffer();
  }
  await Promise.all(p.sizes.map(async ([w, h, tag]) => {
    const img = sharp(source).resize(w, h, { fit: 'cover', position: p.position ?? 'centre' });
    await img.clone().webp({ quality: 74 }).toFile(`src/assets/photos/${p.name}-${tag}.webp`);
    await img.clone().avif({ quality: 52 }).toFile(`src/assets/photos/${p.name}-${tag}.avif`);
  }));
}));
