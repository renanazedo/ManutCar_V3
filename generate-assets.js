const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const ASSETS_DIR = path.join(__dirname, 'assets');
const BG_COLOR = '#0B1220';
const ACCENT_COLOR = '#1E3A8A'; // Primary blue from theme
const TEXT_COLOR = '#FFFFFF';

async function generateBaseAssets() {
  // Ensure assets directory exists
  if (!fs.existsSync(ASSETS_DIR)) {
    fs.mkdirSync(ASSETS_DIR, { recursive: true });
  }

  // Helper to create SVG with centered "MC" text
  const createSvg = (width, height, fontSize) => `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="${BG_COLOR}"/>
      <circle cx="${width/2}" cy="${height/2}" r="${Math.min(width, height) * 0.3}" fill="${ACCENT_COLOR}"/>
      <text x="${width/2}" y="${height/2 + fontSize/3}" 
            font-family="system-ui, sans-serif" 
            font-size="${fontSize}" 
            font-weight="bold" 
            fill="${TEXT_COLOR}" 
            text-anchor="middle" 
            dominant-baseline="middle">MC</text>
    </svg>
  `;

  // 1. icon.png (1024x1024)
  await sharp(Buffer.from(createSvg(1024, 1024, 400)))
    .png()
    .toFile(path.join(ASSETS_DIR, 'icon.png'));
  console.log('✅ assets/icon.png (1024x1024) gerado');

  // 2. adaptive-icon.png (1024x1024) - same as icon for now
  await sharp(Buffer.from(createSvg(1024, 1024, 400)))
    .png()
    .toFile(path.join(ASSETS_DIR, 'adaptive-icon.png'));
  console.log('✅ assets/adaptive-icon.png (1024x1024) gerado');

  // 3. splash.png (2048x2048)
  await sharp(Buffer.from(createSvg(2048, 2048, 600)))
    .png()
    .toFile(path.join(ASSETS_DIR, 'splash.png'));
  console.log('✅ assets/splash.png (2048x2048) gerado');

  console.log('\n🎉 Assets base gerados com sucesso!');
}

generateBaseAssets().catch(err => {
  console.error('❌ Erro ao gerar assets:', err);
  process.exit(1);
});
