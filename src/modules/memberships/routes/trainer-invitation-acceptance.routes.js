
const express = require("express");

const {
  invitationSetupLimiter,
} = require("../../../middleware/rate-limit.middleware");

const {
  setupTrainerAccount,
} = require("../controllers/trainer-invitation.controller");

const router = express.Router();

router.post(
  "/setup-account",
  invitationSetupLimiter,
  setupTrainerAccount
);

module.exports = router;
