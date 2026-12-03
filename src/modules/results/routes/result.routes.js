const express = require("express");
const resultController = require("../controllers/result.controller");
const { requireAuth } = require("../../../middleware/auth.middleware");

const router = express.Router();

router.get("/", requireAuth, resultController.listResults);
router.get("/:attemptId/review",requireAuth,resultController.getAttemptReview);
router.get( "/:attemptId/feedback", requireAuth, resultController.getAttemptFeedback);
router.get( "/:attemptId/status", requireAuth, resultController.getAttemptStatus);
router.get("/:attemptId",requireAuth,resultController.getResultByAttemptId);



module.exports = router;