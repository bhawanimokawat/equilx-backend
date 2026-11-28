const {listResultsQuerySchema,attemptIdParamSchema,} = require("../validation/result.validation");
const {listMyResults,getMyResultByAttemptId,} = require("../services/result.service");
const { getMyAttemptReview,} = require("../services/result-review.service");
const { getMyAttemptFeedback,} = require("../services/result-feedback.service");
const {getMyAttemptEvaluationStatus,} = require("../services/result-status.service");

async function listResults(req, res, next) {
  try {
    const validation = listResultsQuerySchema.safeParse(req.query);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters.",
        errors: validation.error.issues,
      });
    }

    const result = await listMyResults({
      userId: req.user.id,
      ...validation.data,
    });

    return res.status(200).json({
      success: true,
      message: "Results retrieved successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function getResultByAttemptId(req, res, next) {
  try {
    const validation = attemptIdParamSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid attempt ID.",
        errors: validation.error.issues,
      });
    }

    const result = await getMyResultByAttemptId({
      userId: req.user.id,
      attemptId: validation.data.attemptId,
    });

    return res.status(200).json({
      success: true,
      message: "Result retrieved successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function getAttemptReview(req, res, next) {
  try {
    const validation = attemptIdParamSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid attempt ID.",
        errors: validation.error.issues,
      });
    }

    const result = await getMyAttemptReview({
      userId: req.user.id,
      attemptId: validation.data.attemptId,
    });

    return res.status(200).json({
      success: true,
      message: "Attempt review retrieved successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function getAttemptFeedback(req, res, next) {
  try {
    const validation = attemptIdParamSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid attempt ID.",
        errors: validation.error.issues,
      });
    }

    const result = await getMyAttemptFeedback({
      userId: req.user.id,
      attemptId: validation.data.attemptId,
    });

    return res.status(200).json({
      success: true,
      message: "Attempt feedback retrieved successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function getAttemptStatus(req, res, next) {
  try {
    const validation = attemptIdParamSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid attempt ID.",
        errors: validation.error.issues,
      });
    }

    const result = await getMyAttemptEvaluationStatus({
      userId: req.user.id,
      attemptId: validation.data.attemptId,
    });

    return res.status(200).json({
      success: true,
      message: "Attempt evaluation status retrieved successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listResults,
  getResultByAttemptId,
  getAttemptReview,
  getAttemptFeedback,
  getAttemptStatus,
};
