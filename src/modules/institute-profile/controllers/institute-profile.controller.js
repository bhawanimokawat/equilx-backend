
const instituteProfileService = require("../services/institute-profile.service");

const {
  createInstituteLogoReadStream,
} = require("../services/institute-logo.storage");

const {
  updateInstituteProfileSchema,
} = require("../validation/institute-profile.validation");

const path = require("node:path");

// Common response helpers
function sendError(res, status, code, message) {
  return res.status(status).json({
    success: false,
    error: {
      code,
      message,
    },
  });
}

function handleDatabaseError(res, error) {
  if (error.code === "P2002") {
    return sendError(
      res,
      409,
      "INSTITUTE_PROFILE_CONFLICT",
      "An institute with this code already exists."
    );
  }

  if (error.code === "P2025") {
    return sendError(
      res,
      404,
      "INSTITUTE_NOT_FOUND",
      "Institute profile not found."
    );
  }

  return null;
}

// Get Institute Profile
async function getInstituteProfile(req, res, next) {
  try {
    const institute = await instituteProfileService.getInstituteProfile(
      req.instituteId
    );

    if (!institute) {
      return sendError(
        res,
        404,
        "INSTITUTE_NOT_FOUND",
        "Institute profile not found."
      );
    }

    return res.status(200).json({
      success: true,
      message: "Institute profile fetched successfully.",
      data: institute,
    });
  } catch (error) {
    return next(error);
  }
}

// Update Institute Profile
async function updateInstituteProfile(req, res, next) {
  try {
    const validation = updateInstituteProfileSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check the institute profile details.",
          details: validation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        },
      });
    }

    const institute = await instituteProfileService.updateInstituteProfile(
      req.instituteId,
      validation.data
    );

    return res.status(200).json({
      success: true,
      message: "Institute profile updated successfully.",
      data: institute,
    });
  } catch (error) {
    const handled = handleDatabaseError(res, error);

    if (handled) {
      return handled;
    }

    return next(error);
  }
}

// Upload Institute Logo
async function uploadInstituteLogo(req, res, next) {
  try {
    if (!req.file) {
      return sendError(
        res,
        400,
        "LOGO_REQUIRED",
        "Please select an institute logo to upload."
      );
    }

    const institute = await instituteProfileService.updateInstituteLogo(
      req.instituteId,
      req.file
    );

    return res.status(200).json({
      success: true,
      message: "Institute logo uploaded successfully.",
      data: institute,
    });
  } catch (error) {
    const handled = handleDatabaseError(res, error);

    if (handled) {
      return handled;
    }

    return next(error);
  }
}

// Get Institute Logo
async function getInstituteLogo(req, res, next) {
  try {
    const institute = await instituteProfileService.getInstituteProfile(
      req.instituteId
    );

    if (!institute) {
      return sendError(
        res,
        404,
        "INSTITUTE_NOT_FOUND",
        "Institute profile not found."
      );
    }

    if (!institute.logoUrl) {
      return sendError(
        res,
        404,
        "INSTITUTE_LOGO_NOT_FOUND",
        "Institute logo has not been uploaded."
      );
    }

    const stream = await createInstituteLogoReadStream({
      storageKey: institute.logoUrl,
    });

    const extension = path.extname(institute.logoUrl).toLowerCase();

    const mimeTypes = {
      ".jpg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
    };

    res.setHeader(
      "Content-Type",
      mimeTypes[extension] || "application/octet-stream"
    );

    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("X-Content-Type-Options", "nosniff");

    stream.on("error", (error) => {
      if (!res.headersSent) {
        next(error);
      } else {
        res.destroy(error);
      }
    });

    return stream.pipe(res);
  } catch (error) {
    if (error.code === "ENOENT") {
      return sendError(
        res,
        404,
        "INSTITUTE_LOGO_NOT_FOUND",
        "Institute logo file not found."
      );
    }

    if (error.code === "INVALID_STORAGE_KEY") {
      return sendError(
        res,
        400,
        error.code,
        error.message
      );
    }

    return next(error);
  }
}

// Delete Institute Logo
async function deleteInstituteLogo(req, res, next) {
  try {
    const institute = await instituteProfileService.deleteInstituteLogo(
      req.instituteId
    );

    if (!institute) {
      return sendError(
        res,
        404,
        "INSTITUTE_NOT_FOUND",
        "Institute profile not found."
      );
    }

    return res.status(200).json({
      success: true,
      message: "Institute logo removed successfully.",
      data: institute,
    });
  } catch (error) {
    const handled = handleDatabaseError(res, error);

    if (handled) {
      return handled;
    }

    return next(error);
  }
}

module.exports = {
  getInstituteProfile,
  updateInstituteProfile,
  getInstituteLogo,
  uploadInstituteLogo,
  deleteInstituteLogo,
};
