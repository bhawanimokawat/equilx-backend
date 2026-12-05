
const express = require("express");

const { requireAuth } = require("../../../middleware/auth.middleware");

const {
  requireInstituteAdmin,
} = require("../middleware/institute-admin.middleware");

const controller = require("../controllers/institute-profile.controller");

const uploadInstituteLogo = require(
  "../middleware/institute-logo-upload.middleware"
);

const router = express.Router();

// Authentication and Institute Admin authorization
router.use(requireAuth, requireInstituteAdmin);

// Institute Profile
router.get("/", controller.getInstituteProfile);
router.patch("/", controller.updateInstituteProfile);

// Institute Logo
router.get("/logo", controller.getInstituteLogo);

router.post( "/logo", uploadInstituteLogo, controller.uploadInstituteLogo);

router.delete("/logo", controller.deleteInstituteLogo);

module.exports = router;
