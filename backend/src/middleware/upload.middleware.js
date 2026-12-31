const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const AppError = require('../utils/AppError');
const { detectImageFormatFromFile } = require('../utils/imageValidator');
const { DONATION_UPLOAD_DIR } = require('../utils/storage');

const UPLOAD_DIR = DONATION_UPLOAD_DIR;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MIME_TO_FORMAT = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

// Ensure upload directory exists
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `donation-${uniqueSuffix}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
    return cb(
      new AppError(
        'Invalid image format. Only JPEG, PNG, and WebP images are allowed.',
        400
      )
    );
  }
  return cb(null, true);
}

const uploadDonationImage = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
});

/**
 * Inspect actual binary magic bytes after Multer writes the upload.
 * Immediately deletes spoofed or corrupted files and returns 400 Bad Request.
 */
async function verifyUploadedImageMagicBytes(req, res, next) {
  if (!req.file?.path) {
    return next();
  }

  try {
    const detected = await detectImageFormatFromFile(req.file.path);
    const expected = MIME_TO_FORMAT[req.file.mimetype];

    if (!detected || detected !== expected) {
      await fs.promises.unlink(req.file.path).catch(() => {});
      req.file = null;
      return next(
        new AppError(
          'Uploaded file content does not match a valid JPEG, PNG, or WebP image.',
          400
        )
      );
    }

    return next();
  } catch (error) {
    await fs.promises.unlink(req.file.path).catch(() => {});
    return next(error);
  }
}

module.exports = {
  uploadDonationImage,
  verifyUploadedImageMagicBytes,
  UPLOAD_DIR,
};
