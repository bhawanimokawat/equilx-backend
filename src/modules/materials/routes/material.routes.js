
const express = require("express");

const { requireAuth } = require("../../../middleware/auth.middleware");

const controller = require("../controllers/material.controller");

const uploadMaterialPdf = require(
  "../middleware/material-upload.middleware"
);

const router = express.Router();

// =====================================================
// STUDY MATERIAL CMS ACCESS
// =====================================================

function requireStudyMaterialAccess(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: {
        code: "AUTHENTICATION_REQUIRED",
        message: "Please log in to continue.",
      },
    });
  }

  // Super Admin has global material management access.
  if (req.user.platformRole === "SUPER_ADMIN") {
    return next();
  }

  // Institute Admin and Trainer require an active membership
  // in an active institute.
  const hasAllowedMembership = (
    req.user.memberships || []
  ).some(
    (membership) =>
      membership.status === "ACTIVE" &&
      membership.instituteId &&
      membership.institute?.status === "ACTIVE" &&
      ["INSTITUTE_ADMIN", "TRAINER"].includes(
        membership.role
      )
  );

  if (!hasAllowedMembership) {
    return res.status(403).json({
      success: false,
      error: {
        code: "FORBIDDEN",
        message:
          "You do not have permission to manage study materials.",
      },
    });
  }

  return next();
}

// =====================================================
// GLOBAL AUTHENTICATION
// =====================================================

// All study material routes require authentication.
router.use(requireAuth);

// =====================================================
// STUDENT / PUBLISHED MATERIAL ROUTES
// =====================================================

// Published materials.
// Service enforces global + student's institute visibility.
router.get("/", controller.listMaterials);

// User's accessible bookmarks.
router.get("/bookmarks", controller.listBookmarks);

// =====================================================
// ADMIN / CMS MATERIAL LIST
// =====================================================

router.get("/admin",requireStudyMaterialAccess,controller.listAdminMaterials);

// =====================================================
// MATERIAL PDF ROUTES
// =====================================================

// Service checks published status and institute visibility.
router.get("/:materialId/pdf/preview",controller.previewMaterialPdf);
router.get("/:materialId/pdf/download",controller.downloadMaterialPdf);

// =====================================================
// BOOKMARK ACTION ROUTES
// =====================================================

router.post( "/:materialId/bookmark", controller.addBookmark);
router.delete("/:materialId/bookmark",controller.removeBookmark);

// =====================================================
// MATERIAL MANAGEMENT ROUTES
// SUPER_ADMIN | INSTITUTE_ADMIN | TRAINER
// =====================================================

// Create material.
router.post( "/", requireStudyMaterialAccess, controller.createMaterial);

// Upload or replace material PDF.
router.post(  "/:materialId/file",requireStudyMaterialAccess,uploadMaterialPdf, controller.uploadMaterialPdf);

// Publish material.
router.patch( "/:materialId/publish", requireStudyMaterialAccess, controller.publishMaterial);

// Archive material.
router.patch(
  "/:materialId/archive",
  requireStudyMaterialAccess,
  controller.archiveMaterial
);

// Update material.
router.patch(
  "/:materialId",
  requireStudyMaterialAccess,
  controller.updateMaterial
);

// =====================================================
// MATERIAL DETAILS
// Keep dynamic GET route after static GET routes.
// =====================================================

router.get( "/:materialId",controller.getMaterial);

module.exports = router;
