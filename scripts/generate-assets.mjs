import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';

// Minimal PNG Generator (1x1 pixel) scaled via metadata to target size
// Note: For production, use 'sharp' or 'pwa-asset-generator' with a real logo.
// This creates valid, solid-color PNG placeholders.

function createPng(width, height, hexColor) {
  // Remove # and parse hex
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);

  // PNG Signature
  const signature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

  // IHDR Chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // color type: truecolor (RGB)
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  const ihdrCrc = crc32(Buffer.from('IHDR'), ihdrData);
  const ihdrLen = Buffer.alloc(4);
  ihdrLen.writeUInt32BE(13, 0);
  const ihdr = Buffer.concat([ihdrLen, Buffer.from('IHDR'), ihdrData, ihdrCrc]);

  // IDAT Chunk (Compressed scanlines)
  // Each scanline: 1 filter byte (0 = none) + width * 3 bytes (RGB)
  const rawData = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    rawData[y * (1 + width * 3)] = 0; // Filter type 0
    for (let x = 0; x < width; x++) {
      const offset = y * (1 + width * 3) + 1 + x * 3;
      rawData[offset] = r;
      rawData[offset + 1] = g;
      rawData[offset + 2] = b;
    }
  }
  const compressed = zlibDeflate(rawData);
  const idatCrc = crc32(Buffer.from('IDAT'), compressed);
  const idatLen = Buffer.alloc(4);
  idatLen.writeUInt32BE(compressed.length, 0);
  const idat = Buffer.concat([idatLen, Buffer.from('IDAT'), compressed, idatCrc]);

  // IEND Chunk
  const iendCrc = crc32(Buffer.from('IEND'), Buffer.alloc(0));
  const iendLen = Buffer.alloc(4);
  iendLen.writeUInt32BE(0, 0);
  const iend = Buffer.concat([iendLen, Buffer.from('IEND'), iendCrc]);

  return Buffer.concat([signature, ihdr, idat, iend]);
}

// Simple CRC32 (Table-free for small script)
function crc32(nameBuf, dataBuf) {
  const crcTable = [];
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crcTable[i] = c;
  }
  let crc = 0xFFFFFFFF;
  const update = (buf) => {
    for (let i = 0; i < buf.length; i++) {
      crc = crcTable[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
    }
  };
  update(nameBuf);
  update(dataBuf);
  crc ^= 0xFFFFFFFF;
  const buf = Buffer.alloc(4);
  buf.writeUInt32BE(crc >>> 0, 0);
  return buf;
}

// Zlib Deflate using Uncompressed Blocks (BTYPE=00) chunked at 65535 bytes
// Zero external dependencies, RFC 1950/1951 compliant.
function zlibDeflate(data) {
  const chunks = [];
  let offset = 0;
  const maxBlock = 0xFFFF; // 65535
  
  while (offset < data.length) {
    const remaining = data.length - offset;
    const len = Math.min(remaining, maxBlock);
    const isFinal = (offset + len === data.length) ? 1 : 0;
    
    // Block Header: 1 byte (BFINAL | (BTYPE << 1)). BTYPE=00 -> 0. So byte = BFINAL.
    const header = Buffer.alloc(1);
    header[0] = isFinal;
    
    // LEN and NLEN (16 bits each, little endian)
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt16LE(len, 0);
    lenBuf.writeUInt16LE(~len & 0xFFFF, 2);
    
    chunks.push(header, lenBuf, data.subarray(offset, offset + len));
    offset += len;
  }
  
  const deflateData = Buffer.concat(chunks);
  
  // Zlib Wrapper: CMF=0x78 (DEFLATE, 32K window), FLG=0x01 (no dict, level 1)
  // Check: (CMF*256 + FLG) % 31 == 0. 0x7801 = 30721. 30721 % 31 = 0. OK.
  const zlibHeader = Buffer.from([0x78, 0x01]);
  
  // Adler32 Checksum
  let a = 1, b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]) % 65521;
    b = (b + a) % 65521;
  }
  const adler = (b << 16) | a;
  const adlerBuf = Buffer.alloc(4);
  adlerBuf.writeUInt32BE(adler, 0);
  
  return Buffer.concat([zlibHeader, deflateData, adlerBuf]);
}

// --- Execution ---
const assetsDir = join(process.cwd(), 'assets');
if (!existsSync(assetsDir)) mkdirSync(assetsDir, { recursive: true });

const BG_COLOR = '#0B1220';

console.log('Generating icon.png (1024x1024)...');
writeFileSync(join(assetsDir, 'icon.png'), createPng(1024, 1024, BG_COLOR));

console.log('Generating adaptive-icon.png (1024x1024)...');
writeFileSync(join(assetsDir, 'adaptive-icon.png'), createPng(1024, 1024, BG_COLOR));

console.log('Generating splash.png (2048x2048)...');
writeFileSync(join(assetsDir, 'splash.png'), createPng(2048, 2048, BG_COLOR));

console.log('Done. Placeholders created in assets/.');
