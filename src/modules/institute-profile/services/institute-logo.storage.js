
const fs = require("node:fs/promises");
const path = require("node:path");
const { createReadStream } = require("node:fs");
const { randomUUID } = require("node:crypto");

// =====================================================
// STORAGE CONFIGURATION
// =====================================================

const STORAGE_ROOT = path.resolve(
  process.env.INSTITUTE_LOGO_STORAGE_DIR ||
    path.join(
      process.cwd(),
      "private-storage",
      "institute-logos"
    )
);

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_MIME_TYPES = {
  "image/jpeg": {
    extension: "jpg",
  },
  "image/png": {
    extension: "png",
  },
  "image/webp": {
    extension: "webp",
  },
};

// =====================================================
// STORAGE ERRORS
// =====================================================

function createStorageError(message, code) {
  const error = new Error(message);
  error.code = code;
  error.statusCode = 400;
  return error;
}

// =====================================================
// SAFE FILE PATH
// =====================================================

function getSafeFilePath(storageKey) {
  if (
    typeof storageKey !== "string" ||
    !/^logos\/[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(storageKey)
  ) {
    throw createStorageError(
      "Invalid institute logo storage key.",
      "INVALID_STORAGE_KEY"
    );
  }

  const filePath = path.resolve(STORAGE_ROOT, storageKey);

  if (!filePath.startsWith(`${STORAGE_ROOT}${path.sep}`)) {
    throw createStorageError(
      "Invalid institute logo file path.",
      "INVALID_STORAGE_KEY"
    );
  }

  return filePath;
}

// =====================================================
// IMAGE SIGNATURE VALIDATION
// =====================================================

function validateImageSignature(buffer, mimeType) {
  if (mimeType === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (mimeType === "image/png") {
    return (
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(
        Buffer.from([
          0x89, 0x50, 0x4e, 0x47,
          0x0d, 0x0a, 0x1a, 0x0a,
        ])
      )
    );
  }

  if (mimeType === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
}

// =====================================================
// SAVE INSTITUTE LOGO
// =====================================================

async function saveInstituteLogo({ file }) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw createStorageError(
      "A valid institute logo image is required.",
      "INVALID_LOGO_FILE"
    );
  }

  if (file.buffer.length === 0) {
    throw createStorageError(
      "Institute logo cannot be empty.",
      "EMPTY_LOGO_FILE"
    );
  }

  if (file.buffer.length > MAX_FILE_SIZE) {
    throw createStorageError(
      "Institute logo exceeds the 5 MB limit.",
      "FILE_TOO_LARGE"
    );
  }

  const mimeType = String(file.mimetype || "")
    .split(";")[0]
    .trim()
    .toLowerCase();

  const imageConfig = ALLOWED_MIME_TYPES[mimeType];

  if (!imageConfig) {
    throw createStorageError(
      "Only JPG, PNG, and WEBP images are allowed.",
      "UNSUPPORTED_FILE_TYPE"
    );
  }

  if (!validateImageSignature(file.buffer, mimeType)) {
    throw createStorageError(
      "The uploaded file is not a valid image.",
      "INVALID_IMAGE_SIGNATURE"
    );
  }

  const storageKey = `logos/${randomUUID()}.${imageConfig.extension}`;

  const filePath = getSafeFilePath(storageKey);

  await fs.mkdir(path.dirname(filePath), {
    recursive: true,
    mode: 0o700,
  });

  await fs.writeFile(filePath, file.buffer, {
    flag: "wx",
    mode: 0o600,
  });

  return {
    storageKey,
    mimeType,
    fileSizeBytes: file.buffer.length,
  };
}

// =====================================================
// DELETE INSTITUTE LOGO
// =====================================================

async function deleteInstituteLogo({ storageKey }) {
  const filePath = getSafeFilePath(storageKey);

  try {
    await fs.unlink(filePath);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }

    throw error;
  }
}

// =====================================================
// CREATE INSTITUTE LOGO READ STREAM
// =====================================================

async function createInstituteLogoReadStream({ storageKey }) {
  const filePath = getSafeFilePath(storageKey);

  await fs.access(filePath);

  return createReadStream(filePath);
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
  saveInstituteLogo,
  deleteInstituteLogo,
  createInstituteLogoReadStream,
  MAX_FILE_SIZE,
  ALLOWED_MIME_TYPES,
};
