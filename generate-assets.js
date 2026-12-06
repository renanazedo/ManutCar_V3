const { createCanvas, loadImage } = require('canvas');
const fs = require('fs');
const path = require('path');

const ASSETS_DIR = path.join(__dirname, 'assets');
const PUBLIC_DIR = path.join(__dirname, 'public');
const FAVICON_SVG_PATH = path.join(ASSETS_DIR, 'favicon.svg');
const SPLASH_BG_COLOR = '#0B1220';

function scaleSvg(svgSource, size) {
  return svgSource.replace(/width="\d+"\s+height="\d+"/, `width="${size}" height="${size}"`);
}

async function renderSvgToPng(svgSource, size, outputPath) {
  const scaledSvg = scaleSvg(svgSource, size);
  const image = await loadImage(Buffer.from(scaledSvg));
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  ctx.drawImage(image, 0, 0, size, size);
  fs.writeFileSync(outputPath, canvas.toBuffer('image/png'));
}

async function renderSplashPng(svgSource, size, iconSize, outputPath) {
  const scaledSvg = scaleSvg(svgSource, iconSize);
  const image = await loadImage(Buffer.from(scaledSvg));
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = SPLASH_BG_COLOR;
  ctx.fillRect(0, 0, size, size);

  const offset = Math.round((size - iconSize) / 2);
  ctx.drawImage(image, offset, offset, iconSize, iconSize);
  fs.writeFileSync(outputPath, canvas.toBuffer('image/png'));
}

async function generateBaseAssets() {
  if (!fs.existsSync(FAVICON_SVG_PATH)) {
    throw new Error(`Arquivo SVG fonte não encontrado: ${FAVICON_SVG_PATH}`);
  }

  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });

  const svgSource = fs.readFileSync(FAVICON_SVG_PATH, 'utf8');

  const targets = [
    { size: 48, out: path.join(ASSETS_DIR, 'favicon.png'), label: 'assets/favicon.png (48x48)' },
    { size: 1024, out: path.join(ASSETS_DIR, 'icon.png'), label: 'assets/icon.png (1024x1024)' },
    { size: 1024, out: path.join(ASSETS_DIR, 'adaptive-icon.png'), label: 'assets/adaptive-icon.png (1024x1024)' },
    { size: 192, out: path.join(PUBLIC_DIR, 'icon-192.png'), label: 'public/icon-192.png (192x192)' },
    { size: 512, out: path.join(PUBLIC_DIR, 'icon-512.png'), label: 'public/icon-512.png (512x512)' },
    { size: 180, out: path.join(PUBLIC_DIR, 'apple-touch-icon.png'), label: 'public/apple-touch-icon.png (180x180)' },
  ];

  for (const target of targets) {
    await renderSvgToPng(svgSource, target.size, target.out);
    console.log(`✅ ${target.label} gerado`);
  }

  await renderSplashPng(svgSource, 2048, 768, path.join(ASSETS_DIR, 'splash.png'));
  console.log('✅ assets/splash.png (2048x2048) gerado');

  fs.copyFileSync(FAVICON_SVG_PATH, path.join(PUBLIC_DIR, 'favicon.svg'));
  console.log('✅ public/favicon.svg copiado');

  console.log('\n🎉 Assets gerados com sucesso a partir de assets/favicon.svg!');
}

generateBaseAssets().catch((err) => {
  console.error('❌ Erro ao gerar assets:', err);
  process.exit(1);
});
