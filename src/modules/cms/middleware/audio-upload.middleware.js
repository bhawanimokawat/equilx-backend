
const multer = require("multer");

const {
  MAX_FILE_SIZE,
  ALLOWED_AUDIO_TYPES,
  normalizeMimeType,
} = require("../storage/audio.storage");

const uploadCmsAudio = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 0,
    parts: 1,
  },

  fileFilter: (req, file, callback) => {
    const mimeType = normalizeMimeType(file.mimetype);

    if (!ALLOWED_AUDIO_TYPES[mimeType]) {
      const error = new Error("Unsupported audio format.");
      error.code = "UNSUPPORTED_AUDIO_FORMAT";
      return callback(error);
    }

    callback(null, true);
  },
});

module.exports = {
  uploadCmsAudio,
};
