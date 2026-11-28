
const express = require("express");

const { requireAuth } = require("../../../middleware/auth.middleware");
const {
  requireInstituteAdminOnly,
} = require("../middleware/membership.middleware");

const {
  createInvitation,
} = require("../controllers/trainer-invitation.controller");

const router = express.Router({ mergeParams: true });

router.use(requireAuth);
router.use(requireInstituteAdminOnly);

router.post("/", createInvitation);

module.exports = router;
