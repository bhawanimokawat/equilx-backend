
function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "The requested resource was not found.",
    },
  });
}

const CMS_ERROR_MAP = {
  TEST_VERSION_NOT_FOUND: {
    statusCode: 404,
    message: "The requested test version was not found.",
  },

  TEST_VERSION_NOT_DRAFT: {
    statusCode: 409,
    message: "Only draft test versions can be deleted.",
  },

  TEST_VERSION_IN_USE: {
    statusCode: 409,
    message:
      "This test version is referenced by attempts or assignments and cannot be deleted.",
  },

  TEST_MODULE_NOT_FOUND: {
    statusCode: 404,
    message: "The requested test module was not found.",
  },

  TEST_PART_NOT_FOUND: {
    statusCode: 404,
    message: "The requested test part was not found.",
  },

  QUESTION_NOT_FOUND: {
    statusCode: 404,
    message: "The requested question was not found.",
  },

  QUESTION_GROUP_NOT_FOUND: {
    statusCode: 404,
    message: "The requested question group was not found.",
  },

  ANSWER_KEY_NOT_FOUND: {
    statusCode: 404,
    message: "The requested answer key was not found.",
  },

  TEST_NOT_FOUND: {
    statusCode: 404,
    message: "The requested test was not found.",
  },
    TEST_PART_NOT_FOUND: {
    statusCode: 404,
    message: "Test part not found.",
  },

  AUDIO_LISTENING_ONLY: {
    statusCode: 400,
    message: "Audio is only supported for Listening test parts.",
  },

  AUDIO_NOT_FOUND: {
    statusCode: 404,
    message: "No audio file is attached to this test part.",
  },

  UNSUPPORTED_AUDIO_FORMAT: {
    statusCode: 400,
    message: "Unsupported audio format.",
  },

  INVALID_AUDIO_FILE: {
    statusCode: 400,
    message: "Invalid audio file.",
  },

  EMPTY_AUDIO_FILE: {
    statusCode: 400,
    message: "Audio file cannot be empty.",
  },

  FILE_TOO_LARGE: {
    statusCode: 413,
    message: "Audio file exceeds the 25 MB limit.",
  },

  INVALID_STORAGE_KEY: {
    statusCode: 400,
    message: "Invalid audio storage key.",
  },
};

function normalizeUploadError(err) {
  if (err.name !== "MulterError") {
    return err;
  }

  const uploadErrors = {
    LIMIT_FILE_SIZE: {
      statusCode: 413,
      code: "FILE_TOO_LARGE",
      message: "PDF file exceeds the 25 MB limit.",
    },

    LIMIT_FILE_COUNT: {
      statusCode: 400,
      code: "TOO_MANY_FILES",
      message: "Only one PDF file can be uploaded at a time.",
    },

    LIMIT_UNEXPECTED_FILE: {
      statusCode: 400,
      code: "UNEXPECTED_FILE_FIELD",
      message: 'Use the "file" field to upload the PDF.',
    },

    LIMIT_PART_COUNT: {
      statusCode: 400,
      code: "TOO_MANY_PARTS",
      message: "The upload contains too many parts.",
    },
  };

  const normalized = uploadErrors[err.code];

  if (!normalized) {
    return Object.assign(err, {
      statusCode: 400,
      code: "UPLOAD_ERROR",
      message: "The file upload could not be processed.",
    });
  }

  return Object.assign(err, normalized);
}

function normalizeCmsError(err) {
  const normalized = CMS_ERROR_MAP[err.code];

  if (!normalized) {
    return err;
  }

  return Object.assign(err, normalized);
}

function normalizeDatabaseError(err) {
  if (!err || !err.code) {
    return err;
  }

  // Prisma record not found.
  if (err.code === "P2025") {
    return Object.assign(err, {
      statusCode: 404,
      code: "RECORD_NOT_FOUND",
      message: "The requested resource was not found.",
    });
  }

  // Prisma unique constraint violation.
  if (err.code === "P2002") {
    return Object.assign(err, {
      statusCode: 409,
      code: "DUPLICATE_RECORD",
      message: "A record with the supplied information already exists.",
    });
  }

  // Prisma foreign key constraint violation.
  if (err.code === "P2003") {
    return Object.assign(err, {
      statusCode: 409,
      code: "RELATION_CONSTRAINT_FAILED",
      message:
        "This operation cannot be completed because related records exist.",
    });
  }

  return err;
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  err = normalizeUploadError(err);
  err = normalizeCmsError(err);
  err = normalizeDatabaseError(err);

  const statusCode =
    Number.isInteger(err.statusCode) &&
    err.statusCode >= 400 &&
    err.statusCode <= 599
      ? err.statusCode
      : 500;

  const isServerError = statusCode >= 500;

  if (process.env.NODE_ENV !== "production") {
    console.error("[ERROR MIDDLEWARE]", {
      method: req.method,
      url: req.originalUrl,
      statusCode,
      code: err.code,
      message: err.message,
      stack: err.stack,
    });
  } else if (isServerError) {
    req.log?.error(
      {
        err,
        method: req.method,
        url: req.originalUrl,
      },
      "Request failed"
    );
  }

  return res.status(statusCode).json({
    success: false,
    error: {
      code: isServerError
        ? "INTERNAL_SERVER_ERROR"
        : err.code || "REQUEST_ERROR",

      message: isServerError
        ? "An unexpected server error occurred."
        : err.message || "The request could not be processed.",
    },
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
