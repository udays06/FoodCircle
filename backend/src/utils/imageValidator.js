const fs = require('fs');

/**
 * Detect actual image format from binary magic bytes (never trusts file extensions or MIME headers).
 * Supports JPEG, PNG, and WebP.
 *
 * @param {Buffer} buffer
 * @returns {'jpeg' | 'png' | 'webp' | null}
 */
function detectImageFormatFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: "RIFF" ???? "WEBP"
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return 'webp';
  }

  return null;
}

/**
 * Read the first 16 bytes of a file on disk and verify its image magic bytes.
 *
 * @param {string} filePath
 * @returns {Promise<'jpeg' | 'png' | 'webp' | null>}
 */
async function detectImageFormatFromFile(filePath) {
  const fd = await fs.promises.open(filePath, 'r');
  try {
    const header = Buffer.alloc(16);
    const { bytesRead } = await fd.read(header, 0, 16, 0);
    return detectImageFormatFromBuffer(header.subarray(0, bytesRead));
  } finally {
    await fd.close();
  }
}

module.exports = {
  detectImageFormatFromBuffer,
  detectImageFormatFromFile,
};
