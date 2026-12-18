const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Simple minimal PNG generator in pure Node.js for a crisp 360x112 dark teal logo banner with "kosly" text in white/teal
function generatePng() {
  const width = 360;
  const height = 112;
  
  // We can create a simple uncompressed or zlib compressed PNG buffer.
  // PNG signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk: width (4 bytes), height (4 bytes), bit depth (1), color type (6 - RGBA), compression (0), filter (0), interlace (0)
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // RGBA
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  const ihdrChunk = createChunk('IHDR', ihdrData);

  // IDAT chunk: Pixel data (RGBA)
  // Let's create a clean white background with a nice colored brand bar or simple text representation
  const rowSize = width * 4 + 1; // 1 filter byte (0) per row
  const rawData = Buffer.alloc(rowSize * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    rawData[rowOffset] = 0; // filter type 0
    for (let x = 0; x < width; x++) {
      const pixelOffset = rowOffset + 1 + x * 4;
      
      // Let's draw a professional clean background (white #FFFFFF or soft off-white #F7FAF9)
      // and a nice brand badge / text-like colored pill
      let r = 247, g = 250, b = 249, a = 255; // default background #F7FAF9

      // Draw a left accent mark (house shape approximation or green pill)
      if (x >= 20 && x <= 72 && y >= 32 && y <= 80) {
        r = 15; g = 110; b = 86; a = 255; // #0F6E56
      }
      
      // Draw text pixels approximation for "kosly" to make it a real visual logo image
      // 'k' 'o' 's' 'l' 'y' around x = 90 to 280, y = 40 to 75
      if (y >= 42 && y <= 72) {
        if ((x >= 95 && x <= 103) || (x >= 120 && x <= 136) || (x >= 155 && x <= 172) || (x >= 190 && x <= 198) || (x >= 215 && x <= 235)) {
          r = 4; g = 52; b = 44; a = 255; // #04342C ('kos')
        }
        if ((x >= 250 && x <= 268)) {
          r = 29; g = 158; b = 117; a = 255; // #1D9E75 ('ly')
        }
      }

      rawData[pixelOffset] = r;
      rawData[pixelOffset + 1] = g;
      rawData[pixelOffset + 2] = b;
      rawData[pixelOffset + 3] = a;
    }
  }

  const compressed = zlib.deflateSync(rawData);
  const idatChunk = createChunk('IDAT', compressed);

  // IEND chunk
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  const pngBuffer = Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);

  const targetDir1 = path.join(__dirname, '../public/brand');
  const targetDir2 = path.join(__dirname, '../public');
  if (!fs.existsSync(targetDir1)) fs.mkdirSync(targetDir1, { recursive: true });
  if (!fs.existsSync(targetDir2)) fs.mkdirSync(targetDir2, { recursive: true });

  fs.writeFileSync(path.join(targetDir1, 'kosly-logo.png'), pngBuffer);
  fs.writeFileSync(path.join(targetDir2, 'kosly-logo.png'), pngBuffer);
  console.log('Successfully generated public/brand/kosly-logo.png and public/kosly-logo.png');
}

function createChunk(type, data) {
  const length = data.length;
  const chunk = Buffer.alloc(12 + length);
  chunk.writeUInt32BE(length, 0);
  chunk.write(type, 4, 4, 'ascii');
  if (length > 0) {
    data.copy(chunk, 8);
  }
  const crcVal = crc32(chunk.slice(4, 8 + length));
  chunk.writeInt32BE(crcVal, 8 + length);
  return chunk;
}

// Simple CRC32 implementation
function crc32(buf) {
  let crc = -1;
  for (let i = 0; i < buf.length; i++) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ buf[i]) & 0xff];
  }
  return ~crc;
}

const crcTable = (() => {
  let c;
  const table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
})();

generatePng();
