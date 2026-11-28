
const express = require("express");

const { requireAuth } = require("../../../middleware/auth.middleware");
const {
  invitationSetupLimiter,
} = require("../../../middleware/rate-limit.middleware");

const {
  acceptInvitation,
  setupStudentAccount,
} = require("../controllers/student-invitation.controller");

const router = express.Router();

// Public: rate-limited student account setup.
router.post(
  "/setup-account",
  invitationSetupLimiter,
  setupStudentAccount
);

// Protected: existing users accept invitations after login.
router.post("/accept", requireAuth, acceptInvitation);

module.exports = router;
