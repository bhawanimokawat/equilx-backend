
const express = require("express");

const {
  requireAuth,
  requireSuperAdmin,
} = require("../../../middleware/auth.middleware");

const controller = require("../controllers/material.controller");
const uploadMaterialPdf = require(
  "../middleware/material-upload.middleware"
);

const router = express.Router();

// All material routes require authentication.
router.use(requireAuth);

// =====================================================
// MATERIAL READ
// =====================================================

router.get("/", controller.listMaterials);

// Super Admin: list all materials, including drafts and archived.
router.get(
  "/admin",
  requireSuperAdmin,
  controller.listAdminMaterials
);

router.get("/bookmarks", controller.listBookmarks);

// PDF preview and download.
router.get(
  "/:materialId/pdf/preview",
  controller.previewMaterialPdf
);

router.get(
  "/:materialId/pdf/download",
  controller.downloadMaterialPdf
);

router.get("/:materialId", controller.getMaterial);

// =====================================================
// BOOKMARKS
// =====================================================

router.post(
  "/:materialId/bookmark",
  controller.addBookmark
);

router.delete(
  "/:materialId/bookmark",
  controller.removeBookmark
);

// =====================================================
// SUPER ADMIN MANAGEMENT
// =====================================================

router.post(
  "/",
  requireSuperAdmin,
  controller.createMaterial
);

router.patch(
  "/:materialId",
  requireSuperAdmin,
  controller.updateMaterial
);

// Upload or replace a material PDF.
router.post(
  "/:materialId/file",
  requireSuperAdmin,
  uploadMaterialPdf,
  controller.uploadMaterialPdf
);

router.patch(
  "/:materialId/publish",
  requireSuperAdmin,
  controller.publishMaterial
);

router.patch(
  "/:materialId/archive",
  requireSuperAdmin,
  controller.archiveMaterial
);

module.exports = router;
