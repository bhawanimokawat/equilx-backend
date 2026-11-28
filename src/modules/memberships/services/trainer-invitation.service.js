
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const { prisma } = require("../../../config/database");

const INVITATION_EXPIRY_DAYS = 7;

function createServiceError(statusCode, code, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function generateInvitationToken() {
  return crypto.randomBytes(32).toString("hex");
}

function hashInvitationToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function getInvitationExpiry() {
  const expiry = new Date();
  expiry.setDate(expiry.getDate() + INVITATION_EXPIRY_DAYS);
  return expiry;
}

function getMailTransporter() {
  const requiredEnv = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASS",
    "SMTP_FROM",
  ];

  const missing = requiredEnv.filter((key) => !process.env[key]);

  if (missing.length) {
    throw createServiceError(
      500,
      "EMAIL_CONFIGURATION_MISSING",
      `Missing email configuration: ${missing.join(", ")}`
    );
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

function getTrainerInvitationUrl(token) {
  const frontendUrl = process.env.FRONTEND_URL;

  if (!frontendUrl) {
    throw createServiceError(
      500,
      "FRONTEND_URL_MISSING",
      "FRONTEND_URL is not configured."
    );
  }

  return `${frontendUrl.replace(/\/+$/, "")}/accept-trainer-invitation?token=${encodeURIComponent(token)}`;
}

async function sendTrainerInvitationEmail({
  email,
  name,
  instituteName,
  invitationUrl,
  expiresAt,
}) {
  const transporter = getMailTransporter();

  const formattedExpiry = expiresAt.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: `Trainer invitation from ${instituteName} on Equilx`,
    text: `
Hello ${name || "Trainer"},

You have been invited to join ${instituteName} as a Trainer on Equilx IELTS.

Set up your account using the link below:

${invitationUrl}

This invitation expires on ${formattedExpiry}.

If you were not expecting this invitation, you can ignore this email.

Equilx IELTS Team
    `.trim(),
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #222;">
        <h2>You're invited as a Trainer</h2>
        <p>Hello ${name || "Trainer"},</p>
        <p>
          You have been invited to join
          <strong>${instituteName}</strong> as a Trainer on Equilx IELTS.
        </p>
        <p>
          <a href="${invitationUrl}"
             style="display:inline-block;padding:12px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;">
            Set Up Trainer Account
          </a>
        </p>
        <p>This invitation expires on ${formattedExpiry}.</p>
        <p>If you were not expecting this invitation, you can ignore this email.</p>
        <p>Equilx IELTS Team</p>
      </div>
    `,
  });
}

async function createTrainerInvitation({
  instituteId,
  invitedByUserId,
  trainer,
}) {
  const email = trainer.email.toLowerCase().trim();
  const name = trainer.name.trim();
  const phone = trainer.phone.trim();

  const institute = await prisma.institute.findUnique({
    where: { id: instituteId },
    select: {
      id: true,
      name: true,
      status: true,
    },
  });

  if (!institute || institute.status !== "ACTIVE") {
    throw createServiceError(
      404,
      "INSTITUTE_NOT_FOUND",
      "The institute was not found or is not active."
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      memberships: {
        where: {
          instituteId,
          role: "TRAINER",
          status: "ACTIVE",
        },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (existingUser) {
    if (existingUser.memberships.length > 0) {
      throw createServiceError(
        409,
        "TRAINER_ALREADY_IN_INSTITUTE",
        "This trainer is already an active member of the institute."
      );
    }

    throw createServiceError(
      409,
      "ACCOUNT_ALREADY_EXISTS",
      "An account with this email already exists. The trainer must log in before joining the institute."
    );
  }

  const now = new Date();

  await prisma.membershipInvitation.updateMany({
    where: {
      instituteId,
      inviteeEmail: email,
      role: "TRAINER",
      status: "PENDING",
      expiresAt: { lte: now },
    },
    data: {
      status: "EXPIRED",
    },
  });

  const existingInvitation = await prisma.membershipInvitation.findFirst({
    where: {
      instituteId,
      inviteeEmail: email,
      role: "TRAINER",
      status: "PENDING",
      expiresAt: { gt: now },
    },
    select: { id: true },
  });

  if (existingInvitation) {
    throw createServiceError(
      409,
      "INVITATION_ALREADY_PENDING",
      "A valid trainer invitation has already been sent to this email address."
    );
  }

  const token = generateInvitationToken();
  const tokenHash = hashInvitationToken(token);
  const expiresAt = getInvitationExpiry();

  const invitation = await prisma.membershipInvitation.create({
    data: {
      instituteId,
      invitedByUserId,
      invitedUserId: null,
      inviteeEmail: email,
      inviteeName: name,
      inviteePhone: phone,
      role: "TRAINER",
      tokenHash,
      approvalRequired: false,
      status: "PENDING",
      expiresAt,
    },
    select: {
      id: true,
      inviteeEmail: true,
      inviteeName: true,
      role: true,
      status: true,
      approvalRequired: true,
      expiresAt: true,
      createdAt: true,
    },
  });

  try {
    const invitationUrl = getTrainerInvitationUrl(token);

    await sendTrainerInvitationEmail({
      email,
      name,
      instituteName: institute.name,
      invitationUrl,
      expiresAt,
    });
  } catch (error) {
    await prisma.membershipInvitation.deleteMany({
      where: {
        id: invitation.id,
        status: "PENDING",
      },
    });

    throw error;
  }

  return invitation;
}

async function setupTrainerAccountFromInvitation({
  token,
  passwordHash,
}) {
  if (!token || !passwordHash) {
    throw createServiceError(
      400,
      "INVALID_SETUP_DETAILS",
      "A valid invitation token and password are required."
    );
  }

  const tokenHash = hashInvitationToken(token);

  let result;

  try {
    result = await prisma.$transaction(async (tx) => {
      const invitation = await tx.membershipInvitation.findUnique({
        where: { tokenHash },
        include: {
          institute: {
            select: {
              id: true,
              status: true,
            },
          },
        },
      });

      if (!invitation || invitation.role !== "TRAINER") {
        throw createServiceError(
          404,
          "INVITATION_NOT_FOUND",
          "Invalid trainer invitation link."
        );
      }

      if (invitation.status !== "PENDING") {
        throw createServiceError(
          409,
          "INVITATION_NOT_PENDING",
          "This trainer invitation is no longer available."
        );
      }

      const now = new Date();

      if (invitation.expiresAt <= now) {
        await tx.membershipInvitation.updateMany({
          where: {
            id: invitation.id,
            tokenHash,
            role: "TRAINER",
            status: "PENDING",
          },
          data: {
            status: "EXPIRED",
            tokenHash: crypto.randomBytes(32).toString("hex"),
          },
        });

        return { expired: true };
      }

      if (invitation.institute.status !== "ACTIVE") {
        throw createServiceError(
          404,
          "INSTITUTE_NOT_FOUND",
          "The institute is not available."
        );
      }

      const email = invitation.inviteeEmail.toLowerCase().trim();

      const existingUser = await tx.user.findUnique({
        where: { email },
        select: { id: true },
      });

      if (existingUser) {
        throw createServiceError(
          409,
          "ACCOUNT_ALREADY_EXISTS",
          "An account with this email already exists. Please log in to accept the invitation."
        );
      }

      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          emailVerifiedAt: now,
          profile:
            invitation.inviteeName || invitation.inviteePhone
              ? {
                  create: {
                    name: invitation.inviteeName,
                    phone: invitation.inviteePhone,
                  },
                }
              : undefined,
        },
        select: {
          id: true,
          email: true,
          emailVerifiedAt: true,
        },
      });

      const membership = await tx.instituteMembership.create({
        data: {
          instituteId: invitation.instituteId,
          userId: user.id,
          role: "TRAINER",
          status: "ACTIVE",
          joinedAt: now,
        },
        select: {
          id: true,
          instituteId: true,
          userId: true,
          role: true,
          status: true,
          joinedAt: true,
          createdAt: true,
        },
      });

      const invitationUpdate = await tx.membershipInvitation.updateMany({
        where: {
          id: invitation.id,
          tokenHash,
          role: "TRAINER",
          status: "PENDING",
          expiresAt: { gt: now },
        },
        data: {
          invitedUserId: user.id,
          acceptedAt: now,
          status: "APPROVED",
          tokenHash: crypto.randomBytes(32).toString("hex"),
        },
      });

      if (invitationUpdate.count !== 1) {
        throw createServiceError(
          409,
          "INVITATION_ALREADY_PROCESSED",
          "This trainer invitation has already been processed."
        );
      }

      return {
        expired: false,
        user,
        membership,
      };
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw createServiceError(
        409,
        "ACCOUNT_ALREADY_EXISTS",
        "An account with this email already exists."
      );
    }

    throw error;
  }

  if (result.expired) {
    throw createServiceError(
      410,
      "INVITATION_EXPIRED",
      "This trainer invitation has expired. Please request a new invitation."
    );
  }

  return {
    user: result.user,
    membership: result.membership,
    status: "ACTIVE",
    message: "Trainer account created successfully. You have joined the institute.",
  };
}

module.exports = {
  createTrainerInvitation,
  setupTrainerAccountFromInvitation,
};
