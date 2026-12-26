// Makes the share picture (1200 x 630) from the Home photo and the logo: node scripts/share.mjs
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

const word = readFileSync('src/components/Logo.tsx', 'utf8').match(/d="(M28[^"]+)"/)[1]
const logo = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="0"><stop offset=".42" stop-color="#0B3B34"/><stop offset=".72" stop-color="#0B3B34" stop-opacity="0"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#g)"/><g transform="translate(80 235) scale(1.32)"><path fill="#fff" d="${word}"/><path d="M3 103H322Q344 103 344 84" fill="none" stroke="#FF9CC0" stroke-width="7" stroke-linecap="round"/><circle cx="344" cy="74" r="9.5" fill="#FF9CC0"/></g></svg>`
await sharp('src/assets/photos/home-large.webp').resize(1200, 630, { fit: 'cover' }).composite([{ input: Buffer.from(logo) }]).jpeg({ quality: 82, mozjpeg: true }).toFile('public/share.jpg')
