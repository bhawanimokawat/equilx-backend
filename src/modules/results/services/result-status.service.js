
const { prisma } = require("../../../config/database");

function createServiceError(
  message,
  statusCode = 400,
  code = "RESULT_ERROR"
) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function getLatestEvaluationStatus(evaluations) {
  if (!evaluations.length) {
    return "PENDING";
  }

  // Prefer a final evaluation when one exists.
  const finalEvaluation = evaluations.find(
    (evaluation) => evaluation.isFinal
  );

  const evaluation = finalEvaluation || evaluations[0];

  return evaluation.status;
}

function getAISectionStatus(submissions) {
  if (!submissions.length) {
    return "NOT_SUBMITTED";
  }

  const statuses = submissions.map((submission) =>
    getLatestEvaluationStatus(submission.evaluations)
  );

  if (statuses.every((status) => status === "COMPLETED")) {
    return "COMPLETED";
  }

  if (statuses.some((status) => status === "FAILED")) {
    return "FAILED";
  }

  if (statuses.some((status) => status === "NEEDS_REVIEW")) {
    return "NEEDS_REVIEW";
  }

  if (statuses.some((status) => status === "PROCESSING")) {
    return "PROCESSING";
  }

  return "PENDING";
}

async function getMyAttemptEvaluationStatus({
  userId,
  attemptId,
} = {}) {
  if (!userId) {
    throw createServiceError(
      "Authentication is required.",
      401,
      "UNAUTHORIZED"
    );
  }

  const attempt = await prisma.attempt.findFirst({
    where: {
      id: attemptId,
      userId,
      status: {
        in: ["SUBMITTED", "AUTO_SUBMITTED"],
      },
    },
    select: {
      id: true,
      usageType: true,
      status: true,
      testVersion: {
        select: {
          modules: {
            orderBy: {
              position: "asc",
            },
            select: {
              section: true,
            },
          },
        },
      },
      mockScore: {
        select: {
          scoreSnapshot: true,
        },
      },
      practiceResult: {
        select: {
          scoreSnapshot: true,
        },
      },
      writingSubmissions: {
        select: {
          evaluations: {
            orderBy: {
              createdAt: "desc",
            },
            select: {
              status: true,
              isFinal: true,
            },
          },
        },
      },
      speakingSubmissions: {
        select: {
          evaluations: {
            orderBy: {
              createdAt: "desc",
            },
            select: {
              status: true,
              isFinal: true,
            },
          },
        },
      },
    },
  });

  if (!attempt) {
    throw createServiceError(
      "Submitted attempt not found.",
      404,
      "RESULT_NOT_FOUND"
    );
  }

  const scoreSnapshot =
    attempt.usageType === "FULL_MOCK"
      ? attempt.mockScore?.scoreSnapshot
      : attempt.practiceResult?.scoreSnapshot;

  const snapshot =
    scoreSnapshot &&
    typeof scoreSnapshot === "object" &&
    !Array.isArray(scoreSnapshot)
      ? scoreSnapshot
      : {};

  const configuredSections = new Set(
    attempt.testVersion.modules.map((module) => module.section)
  );

  const objectiveStatus = {};

  for (const section of ["LISTENING", "READING"]) {
    if (!configuredSections.has(section)) {
      objectiveStatus[section.toLowerCase()] = "NOT_APPLICABLE";
    } else {
      objectiveStatus[section.toLowerCase()] = snapshot[
        section.toLowerCase()
      ]
        ? "COMPLETED"
        : "PENDING";
    }
  }

  const writingStatus = configuredSections.has("WRITING")
    ? getAISectionStatus(attempt.writingSubmissions)
    : "NOT_APPLICABLE";

  const speakingStatus = configuredSections.has("SPEAKING")
    ? getAISectionStatus(attempt.speakingSubmissions)
    : "NOT_APPLICABLE";

  return {
    attemptId: attempt.id,
    usageType: attempt.usageType,
    attemptStatus: attempt.status,

    sections: {
      ...objectiveStatus,
      writing: writingStatus,
      speaking: speakingStatus,
    },

    overallStatus: [
      ...Object.values(objectiveStatus),
      writingStatus,
      speakingStatus,
    ].some((status) =>
      ["PENDING", "PROCESSING", "FAILED", "NEEDS_REVIEW", "NOT_SUBMITTED"].includes(status)
    )
      ? "IN_PROGRESS"
      : "COMPLETED",
  };
}

module.exports = {
  getMyAttemptEvaluationStatus,
};
