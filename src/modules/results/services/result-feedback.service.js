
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

async function getMyAttemptFeedback({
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

      writingSubmissions: {
        orderBy: {
          taskNumber: "asc",
        },
        select: {
          id: true,
          taskNumber: true,
          responseText: true,
          wordCount: true,
          submittedAt: true,

          evaluations: {
            orderBy: {
              createdAt: "desc",
            },
            select: {
              id: true,
              source: true,
              status: true,
              taskResponseBand: true,
              coherenceBand: true,
              lexicalBand: true,
              grammarBand: true,
              overallBand: true,
              feedback: true,
              isFinal: true,
              evaluatedAt: true,
              createdAt: true,
            },
          },
        },
      },

      speakingSubmissions: {
        orderBy: {
          partNumber: "asc",
        },
        select: {
          id: true,
          partNumber: true,
          transcript: true,
          consentStatus: true,
          submittedAt: true,

          evaluations: {
            orderBy: {
              createdAt: "desc",
            },
            select: {
              id: true,
              source: true,
              status: true,
              fluencyBand: true,
              lexicalBand: true,
              grammarBand: true,
              pronunciationBand: true,
              overallBand: true,
              transcriptHighlights: true,
              feedback: true,
              isFinal: true,
              evaluatedAt: true,
              createdAt: true,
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

  const writing = attempt.writingSubmissions.map(
    (submission) => ({
      submissionId: submission.id,
      taskNumber: submission.taskNumber,
      responseText: submission.responseText,
      wordCount: submission.wordCount,
      submittedAt: submission.submittedAt,
      evaluations: submission.evaluations,
    })
  );

  const speaking = attempt.speakingSubmissions.map(
    (submission) => ({
      submissionId: submission.id,
      partNumber: submission.partNumber,
      transcript: submission.transcript,
      consentStatus: submission.consentStatus,
      submittedAt: submission.submittedAt,
      evaluations: submission.evaluations,
    })
  );

  return {
    attemptId: attempt.id,
    usageType: attempt.usageType,
    status: attempt.status,

    writing: {
      status: writing.length ? "SUBMITTED" : "NOT_SUBMITTED",
      submissions: writing,
    },

    speaking: {
      status: speaking.length ? "SUBMITTED" : "NOT_SUBMITTED",
      submissions: speaking,
    },
  };
}

module.exports = {
  getMyAttemptFeedback,
};
