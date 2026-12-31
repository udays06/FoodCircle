const fs = require('fs');
const path = require('path');

const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');
const DONATION_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'donations');

/**
 * Build public URL for a locally stored donation image.
 * Swap this module to S3 / Cloudinary / GCS for ephemeral production hosts.
 */
function getDonationImageUrl(filename) {
  return `/uploads/donations/${path.basename(filename)}`;
}

/**
 * Safely delete a previously uploaded local donation image.
 * Enforces path containment within UPLOADS_ROOT to prevent path traversal.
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
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    return false;
  }
}

module.exports = {
  UPLOADS_ROOT,
  DONATION_UPLOAD_DIR,
  getDonationImageUrl,
  deleteStoredImage,
};
