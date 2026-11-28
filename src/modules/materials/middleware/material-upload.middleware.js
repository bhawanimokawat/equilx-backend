
const multer = require("multer");

const {
  MAX_FILE_SIZE,
  ALLOWED_MIME_TYPE,
} = require("../storage/material.storage");

const uploadMaterialPdf = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },

  fileFilter: (req, file, callback) => {
    const mimeType = String(file.mimetype || "")
      .split(";")[0]
      .trim()
      .toLowerCase();

    if (mimeType !== ALLOWED_MIME_TYPE) {
      const error = new Error("Only PDF files are allowed.");
      error.statusCode = 400;
      error.code = "UNSUPPORTED_FILE_TYPE";

      return callback(error);
    }

    callback(null, true);
  },
}).single("file");

module.exports = uploadMaterialPdf;
