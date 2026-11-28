
const fs = require("node:fs/promises");
const path = require("node:path");
const { createReadStream } = require("node:fs");
const { randomUUID } = require("node:crypto");

const STORAGE_ROOT = path.resolve(
  process.env.STUDY_MATERIAL_STORAGE_DIR ||
    path.join(
      process.cwd(),
      "private-storage",
      "study-material-pdfs"
    )
);

const MAX_FILE_SIZE = 25 * 1024 * 1024;

const ALLOWED_MIME_TYPE = "application/pdf";

function createStorageError(message, code) {
  const error = new Error(message);
  error.code = code;
  error.statusCode = 400;
  return error;
}

function getSafeFilePath(storageKey) {
  if (
    typeof storageKey !== "string" ||
    !/^materials\/[a-f0-9-]{36}\.pdf$/i.test(storageKey)
  ) {
    throw createStorageError(
      "Invalid material storage key.",
      "INVALID_STORAGE_KEY"
    );
  }

  const filePath = path.resolve(STORAGE_ROOT, storageKey);

  if (!filePath.startsWith(`${STORAGE_ROOT}${path.sep}`)) {
    throw createStorageError(
      "Invalid material file path.",
      "INVALID_STORAGE_KEY"
    );
  }

  return filePath;
}

async function saveMaterialPdf({ file }) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw createStorageError(
      "A valid PDF file is required.",
      "INVALID_PDF_FILE"
    );
  }

  if (file.buffer.length === 0) {
    throw createStorageError(
      "PDF file cannot be empty.",
      "EMPTY_PDF_FILE"
    );
  }

  if (file.buffer.length > MAX_FILE_SIZE) {
    throw createStorageError(
      "PDF file exceeds the 25 MB limit.",
      "FILE_TOO_LARGE"
    );
  }

  const mimeType = String(file.mimetype || "")
    .split(";")[0]
    .trim()
    .toLowerCase();

  if (mimeType !== ALLOWED_MIME_TYPE) {
    throw createStorageError(
      "Only PDF files are allowed.",
      "UNSUPPORTED_FILE_TYPE"
    );
  }

  // Validate the actual PDF file signature.
  if (file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw createStorageError(
      "The uploaded file is not a valid PDF.",
      "INVALID_PDF_SIGNATURE"
    );
  }

  const storageKey = `materials/${randomUUID()}.pdf`;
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
    mimeType: ALLOWED_MIME_TYPE,
    fileSizeBytes: file.buffer.length,
  };
}

async function deleteMaterialPdf({ storageKey }) {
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

async function createMaterialPdfReadStream({ storageKey }) {
  const filePath = getSafeFilePath(storageKey);

  await fs.access(filePath);

  return createReadStream(filePath);
}

module.exports = {
  saveMaterialPdf,
  deleteMaterialPdf,
  createMaterialPdfReadStream,
  MAX_FILE_SIZE,
  ALLOWED_MIME_TYPE,
};
