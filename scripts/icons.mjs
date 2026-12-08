// Gera os ícones PNG da PWA a partir do SVG do Takt.  Uso: npm run icons
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'

const GRAD = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#D91432"/><stop offset=".75" stop-color="#F42544"/><stop offset="1" stop-color="#FF4D4D"/>
</linearGradient>`

// Monograma "T" + ponto (o "tempo"/batida do takt)
const GLYPH = `<g fill="#fff">
  <rect x="146" y="148" width="220" height="58" rx="16"/>
  <rect x="227" y="148" width="58" height="216" rx="16"/>
  <circle cx="342" cy="336" r="28"/>
</g>`

const svg = ({ radius = 0, scale = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>${GRAD}</defs>
  <rect width="512" height="512" rx="${radius}" fill="url(#g)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${GLYPH}</g>
</svg>`

const out = [
  ['public/apple-touch-icon.png', 180, svg()],                   // iOS aplica a própria máscara
  ['public/icon-192.png', 192, svg({ radius: 112 })],
  ['public/icon-512.png', 512, svg({ radius: 112 })],
  ['public/icon-maskable-512.png', 512, svg({ scale: 0.82 })],    // glifo dentro da safe zone
]

for (const [file, size, s] of out) {
  await sharp(Buffer.from(s)).resize(size, size).png({ compressionLevel: 9 }).toFile(file)
  console.log('✓', file)
}
await writeFile('public/icon.svg', svg({ radius: 112 }))
console.log('✓ public/icon.svg')
