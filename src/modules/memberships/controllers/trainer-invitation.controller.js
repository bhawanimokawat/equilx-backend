const bcrypt = require("bcryptjs");

const {
  createTrainerInvitation,
  setupTrainerAccountFromInvitation,
} = require("../services/trainer-invitation.service");

const {
  createTrainerInvitationSchema,
  setupTrainerAccountSchema,
} = require("../validation/trainer-invitation.validation");

function sendError(res, error) {
  const statusCode = error.statusCode || 500;

  return res.status(statusCode).json({
    success: false,
    error: {
      code: error.code || "INTERNAL_SERVER_ERROR",
      message:
        statusCode >= 500
          ? "Something went wrong. Please try again later."
          : error.message,
    },
  });
}

// Institute Admin creates a trainer invitation.
async function createInvitation(req, res) {
  try {
    const validation = createTrainerInvitationSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please provide valid trainer details.",
          details: validation.error.issues,
        },
      });
    }

    const invitation = await createTrainerInvitation({
      instituteId: req.membershipScope.instituteId,
      invitedByUserId: req.user.id,
      trainer: validation.data,
    });

    return res.status(201).json({
      success: true,
      message: "Trainer invitation sent successfully.",
      data: invitation,
    });
  } catch (error) {
    return sendError(res, error);
  }
}

// Public endpoint: trainer creates an account using an invitation.
async function setupTrainerAccount(req, res) {
  try {
    const validation = setupTrainerAccountSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please provide a valid invitation token and password.",
          details: validation.error.issues,
        },
      });
    }

    const { token, password } = validation.data;

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await setupTrainerAccountFromInvitation({
      token,
      passwordHash,
    });

    return res.status(201).json({
      success: true,
      message: result.message,
      data: {
        user: result.user,
        membership: result.membership,
        status: result.status,
      },
    });
  } catch (error) {
    return sendError(res, error);
  }
}

module.exports = {
  createInvitation,
  setupTrainerAccount,
};
