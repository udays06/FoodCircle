const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');
const DONATION_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'donations');

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

/**
 * Build public URL for a locally stored donation image.
 */
function getDonationImageUrl(filename) {
  return `/uploads/donations/${path.basename(filename)}`;
}

/**
 * Upload an image file to Cloudinary via signed REST API when configured;
 * otherwise keep it on local disk and return its `/uploads/donations/...` URL.
 * Zero extra npm dependencies required.
 *
 * @param {{ path: string, filename: string, mimetype?: string }} imageFile
 * @returns {Promise<string>} Public image URL
 */
async function storeDonationImage(imageFile) {
  if (!imageFile) return null;

  if (!isCloudinaryConfigured()) {
    return getDonationImageUrl(imageFile.filename);
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = process.env.CLOUDINARY_FOLDER || 'foodcircle/donations';
  const signPayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(signPayload).digest('hex');

  const fileBuffer = await fs.promises.readFile(imageFile.path);
  const base64Data = `data:${imageFile.mimetype || 'image/jpeg'};base64,${fileBuffer.toString('base64')}`;

  const body = new URLSearchParams({
    file: base64Data,
    api_key: apiKey,
    timestamp: String(timestamp),
    folder,
    signature,
  });

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!response.ok) {
    throw new Error(`Cloudinary upload failed with HTTP ${response.status}`);
  }

  const data = await response.json();
  // Clean up local temp copy after successful cloud upload
  await fs.promises.unlink(imageFile.path).catch(() => {});
  return data.secure_url || data.url;
}

/**
 * Safely delete a previously uploaded local donation image.
 * Enforces path containment within DONATION_UPLOAD_DIR to prevent path traversal.
 * External cloud URLs are safely ignored (or can be extended with Cloudinary destroy API).
 */
async function deleteStoredImage(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string' || !imageUrl.startsWith('/uploads/donations/')) {
    return false;
  }

  const filename = path.basename(imageUrl);
  const fullPath = path.resolve(DONATION_UPLOAD_DIR, filename);

  if (!fullPath.startsWith(DONATION_UPLOAD_DIR + path.sep)) {
    return false;
  }

  try {
    await fs.promises.unlink(fullPath);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  UPLOADS_ROOT,
  DONATION_UPLOAD_DIR,
  isCloudinaryConfigured,
  getDonationImageUrl,
  storeDonationImage,
  deleteStoredImage,
};
