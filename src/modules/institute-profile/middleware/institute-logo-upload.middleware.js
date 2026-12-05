
const multer = require("multer");

// =====================================================
// MULTER CONFIGURATION
// =====================================================

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
    files: 1,
  },
});

// =====================================================
// LOGO UPLOAD MIDDLEWARE
// =====================================================

function uploadInstituteLogo(req, res, next) {
  upload.single("logo")(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          success: false,
          error: {
            code: "LOGO_TOO_LARGE",
            message: "Institute logo cannot exceed 5 MB.",
          },
        });
      }

      if (error.code === "LIMIT_UNEXPECTED_FILE") {
        return res.status(400).json({
          success: false,
          error: {
            code: "INVALID_LOGO_FIELD",
            message: 'Please upload the logo using the "logo" field.',
          },
        });
      }

      return res.status(400).json({
        success: false,
        error: {
          code: "LOGO_UPLOAD_ERROR",
          message: "Unable to upload institute logo.",
        },
      });
    }

    return res.status(400).json({
      success: false,
      error: {
        code: "LOGO_UPLOAD_ERROR",
        message: "Unable to process institute logo upload.",
      },
    });
  });
}

module.exports = uploadInstituteLogo;
