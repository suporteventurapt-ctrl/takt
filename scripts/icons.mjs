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
  ['public/favicon-32.png', 32, svg({ radius: 112 })],
]

for (const [file, size, s] of out) {
  await sharp(Buffer.from(s)).resize(size, size).png({ compressionLevel: 9 }).toFile(file)
  console.log('✓', file)
}
// favicon.ico com o PNG de 32 px embutido (formato ICO com PNG, suportado por todos os browsers atuais)
const png32 = await sharp(Buffer.from(svg({ radius: 112 }))).resize(32, 32).png().toBuffer()
const header = Buffer.alloc(6 + 16)
header.writeUInt16LE(0, 0) // reservado
header.writeUInt16LE(1, 2) // tipo: ícone
header.writeUInt16LE(1, 4) // 1 imagem
header.writeUInt8(32, 6) // largura
header.writeUInt8(32, 7) // altura
header.writeUInt8(0, 8) // paleta
header.writeUInt8(0, 9) // reservado
header.writeUInt16LE(1, 10) // planos
header.writeUInt16LE(32, 12) // bits por pixel
header.writeUInt32LE(png32.length, 14) // tamanho dos dados
header.writeUInt32LE(22, 18) // offset dos dados
await writeFile('public/favicon.ico', Buffer.concat([header, png32]))
console.log('✓ public/favicon.ico')

await writeFile('public/icon.svg', svg({ radius: 112 }))
console.log('✓ public/icon.svg')
