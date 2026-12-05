
const path = require("node:path");

const materialService = require("../services/material.service");

const {
  uuidSchema,
  createMaterialSchema,
  updateMaterialSchema,
  listMaterialsSchema,
  adminListMaterialsSchema,
} = require("../validation/material.validation");

// =====================================================
// COMMON RESPONSE HELPERS
// =====================================================

function sendError(res, status, code, message) {
  return res.status(status).json({
    success: false,
    error: {
      code,
      message,
    },
  });
}

function handleControllerError(error, res, next) {
  if (error instanceof materialService.MaterialServiceError) {
    return sendError(
      res,
      error.statusCode,
      error.code,
      error.message
    );
  }

  if (error?.code === "ENOENT") {
    return sendError(
      res,
      404,
      "PDF_FILE_NOT_FOUND",
      "The PDF file could not be found."
    );
  }

  return next(error);
}

// =====================================================
// REQUEST VALIDATION HELPERS
// =====================================================

function getMaterialId(req, res) {
  const result = uuidSchema.safeParse(req.params.materialId);

  if (!result.success) {
    sendError(
      res,
      400,
      "VALIDATION_ERROR",
      "Invalid material ID."
    );

    return null;
  }

  return result.data;
}

function getListQuery(req, res, schema) {
  const result = schema.safeParse(req.query);

  if (!result.success) {
    sendError(
      res,
      400,
      "VALIDATION_ERROR",
      "Invalid filters."
    );

    return null;
  }

  return result.data;
}

// =====================================================
// PDF RESPONSE HELPERS
// =====================================================

function sanitizeFileName(fileName) {
  const normalized = String(fileName || "material.pdf")
    .replace(/\\/g, "/");

  const baseName = path.posix.basename(normalized);

  return (
    baseName
      .replace(/[\r\n"]/g, "")
      .trim()
      .slice(0, 200) || "material.pdf"
  );
}

function setPdfHeaders(res, material, disposition) {
  const fileName = sanitizeFileName(material.fileName);

  const fallbackName = fileName
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/["\\]/g, "_");

  const encodedName = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );

  res.setHeader("Content-Type", "application/pdf");

  res.setHeader(
    "Content-Disposition",
    `${disposition}; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`
  );

  res.setHeader("Content-Length", material.fileSizeBytes);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
}

async function streamMaterialPdf(req, res, next, id, disposition) {
  try {
    // Pass authenticated user for institute visibility checks.
    const result = await materialService.getMaterialPdf(
      id,
      disposition,
      req.user
    );

    const { material, stream } = result;

    setPdfHeaders(res, material, disposition);

    stream.on("error", (error) => {
      if (res.headersSent) {
        res.destroy(error);
        return;
      }

      handleControllerError(error, res, next);
    });

    stream.pipe(res);
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

// =====================================================
// STUDENT MATERIAL LIST AND DETAILS
// =====================================================

async function listMaterials(req, res, next) {
  try {
    const query = getListQuery(
      req,
      res,
      listMaterialsSchema
    );

    if (!query) return;

    const result = await materialService.listMaterials(
      query,
      req.user
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

async function getMaterial(req, res, next) {
  try {
    const id = getMaterialId(req, res);
    if (!id) return;

    const material = await materialService.getMaterial(
      id,
      req.user
    );

    return res.status(200).json({
      success: true,
      data: {
        material,
      },
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

// =====================================================
// ADMIN MATERIAL LIST
// =====================================================

async function listAdminMaterials(req, res, next) {
  try {
    const query = getListQuery(
      req,
      res,
      adminListMaterialsSchema
    );

    if (!query) return;

    const result = await materialService.listAdminMaterials(
      query,
      req.user
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

// =====================================================
// PDF PREVIEW AND DOWNLOAD
// =====================================================

async function previewMaterialPdf(req, res, next) {
  const id = getMaterialId(req, res);
  if (!id) return;

  return streamMaterialPdf(
    req,
    res,
    next,
    id,
    "inline"
  );
}

async function downloadMaterialPdf(req, res, next) {
  const id = getMaterialId(req, res);
  if (!id) return;

  return streamMaterialPdf(
    req,
    res,
    next,
    id,
    "attachment"
  );
}

// =====================================================
// BOOKMARKS
// =====================================================

async function listBookmarks(req, res, next) {
  try {
    const materials = await materialService.listBookmarks(
      req.user.id,
      req.user
    );

    return res.status(200).json({
      success: true,
      data: {
        materials,
      },
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

async function addBookmark(req, res, next) {
  try {
    const id = getMaterialId(req, res);
    if (!id) return;

    await materialService.addBookmark(
      id,
      req.user.id,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: "Bookmark added successfully.",
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

async function removeBookmark(req, res, next) {
  try {
    const id = getMaterialId(req, res);
    if (!id) return;

    await materialService.removeBookmark(
      id,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      message: "Bookmark removed successfully.",
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

// =====================================================
// CREATE MATERIAL
// =====================================================

async function createMaterial(req, res, next) {
  try {
    const parsed = createMaterialSchema.safeParse(req.body);

    if (!parsed.success) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "Invalid material data."
      );
    }

    const material = await materialService.createMaterial(
      parsed.data,
      req.user
    );

    return res.status(201).json({
      success: true,
      data: {
        material,
      },
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

// =====================================================
// UPDATE MATERIAL
// =====================================================

async function updateMaterial(req, res, next) {
  try {
    const id = getMaterialId(req, res);
    if (!id) return;

    const parsed = updateMaterialSchema.safeParse(req.body);

    if (
      !parsed.success ||
      Object.keys(parsed.data).length === 0
    ) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "Invalid update data."
      );
    }

    const material = await materialService.updateMaterial(
      id,
      parsed.data,
      req.user
    );

    return res.status(200).json({
      success: true,
      data: {
        material,
      },
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

// =====================================================
// UPLOAD / REPLACE PDF
// =====================================================

async function uploadMaterialPdf(req, res, next) {
  try {
    const id = getMaterialId(req, res);
    if (!id) return;

    const material = await materialService.uploadMaterialPdf(
      id,
      req.file,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: "PDF uploaded successfully.",
      data: {
        material,
      },
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

// =====================================================
// PUBLISH MATERIAL
// =====================================================

async function publishMaterial(req, res, next) {
  try {
    const id = getMaterialId(req, res);
    if (!id) return;

    const material = await materialService.publishMaterial(
      id,
      req.user
    );

    return res.status(200).json({
      success: true,
      data: {
        material,
      },
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

// =====================================================
// ARCHIVE MATERIAL
// =====================================================

async function archiveMaterial(req, res, next) {
  try {
    const id = getMaterialId(req, res);
    if (!id) return;

    const material = await materialService.archiveMaterial(
      id,
      req.user
    );

    return res.status(200).json({
      success: true,
      data: {
        material,
      },
    });
  } catch (error) {
    handleControllerError(error, res, next);
  }
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
  listMaterials,
  listAdminMaterials,
  getMaterial,

  previewMaterialPdf,
  downloadMaterialPdf,

  listBookmarks,
  addBookmark,
  removeBookmark,

  createMaterial,
  updateMaterial,
  uploadMaterialPdf,

  publishMaterial,
  archiveMaterial,
};
