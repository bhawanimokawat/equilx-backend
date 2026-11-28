
const { prisma } = require("../../../config/database");

const {
  acceptedAnswersSchema,
  markingRuleSchema,
} = require("../validation/marking.validation");

const {
  evaluateObjectiveAnswer,
} = require("./score-calculation.service");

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

// Supports older records where acceptedAnswers was stored as a scalar.
function normalizeAcceptedAnswers(value) {
  const normalized = Array.isArray(value) ? value : [value];

  return acceptedAnswersSchema.parse(normalized);
}

async function getMyAttemptReview({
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

  if (!attemptId) {
    throw createServiceError(
      "Attempt ID is required.",
      400,
      "INVALID_ATTEMPT_ID"
    );
  }

  // Only submitted attempts belonging to this student are accessible.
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
      submittedAt: true,
      testVersionId: true,
      moduleId: true,
      partId: true,
      answers: {
        select: {
          questionId: true,
          answer: true,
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

  // Review only objective questions here.
  // Writing and Speaking are handled by the feedback endpoint.
  const questionWhere = {
    testPart: {
      testModule: {
        testVersionId: attempt.testVersionId,
        section: {
          in: ["LISTENING", "READING"],
        },
      },
    },
  };

  // Practice can be scoped to a particular module or part.
  // When both are null, include all configured modules.
  if (attempt.usageType === "PRACTICE") {
    if (attempt.partId) {
      questionWhere.testPart = {
        id: attempt.partId,
        testModule: {
          testVersionId: attempt.testVersionId,
          section: {
            in: ["LISTENING", "READING"],
          },
        },
      };
    } else if (attempt.moduleId) {
      questionWhere.testPart.testModule.id = attempt.moduleId;
    }
  }

  const questions = await prisma.question.findMany({
    where: questionWhere,
    orderBy: [
      {
        testPart: {
          testModule: {
            position: "asc",
          },
        },
      },
      {
        testPart: {
          position: "asc",
        },
      },
      {
        position: "asc",
      },
    ],
    select: {
      id: true,
      questionNumber: true,
      questionType: true,
      content: true,
      marks: true,
      position: true,

      questionGroup: {
        select: {
          id: true,
          title: true,
          instructions: true,
          passage: true,
        },
      },

      testPart: {
        select: {
          id: true,
          title: true,
          position: true,
          testModule: {
            select: {
              id: true,
              section: true,
              position: true,
            },
          },
        },
      },

      answerKey: {
        select: {
          acceptedAnswers: true,
          explanation: true,
          markingRules: true,
        },
      },
    },
  });

  const answerMap = new Map(
    attempt.answers.map((item) => [
      item.questionId,
      item.answer,
    ])
  );

  const sections = ["LISTENING", "READING"].map((section) => {
    const sectionQuestions = questions
      .filter(
        (question) =>
          question.testPart.testModule.section === section
      )
      .map((question) => {
        const hasSubmittedAnswer = answerMap.has(question.id);
        const studentAnswer = hasSubmittedAnswer
          ? answerMap.get(question.id)
          : null;

        let correctAnswers = [];
        let evaluation = null;

        if (question.answerKey) {
          try {
            correctAnswers = normalizeAcceptedAnswers(
              question.answerKey.acceptedAnswers
            );

            if (question.answerKey.markingRules) {
              markingRuleSchema.parse(
                question.answerKey.markingRules
              );

              evaluation = evaluateObjectiveAnswer({
                submittedAnswer: studentAnswer,
                acceptedAnswers: correctAnswers,
                markingRules: question.answerKey.markingRules,
              });
            }
          } catch {
            // Do not fail the entire review because one
            // question has incomplete or invalid marking data.
            evaluation = null;
          }
        }

        return {
          questionId: question.id,
          questionNumber: question.questionNumber,
          questionType: question.questionType,
          position: question.position,

          content: question.content,

          questionGroup: question.questionGroup,

          part: {
            id: question.testPart.id,
            title: question.testPart.title,
            position: question.testPart.position,
          },

          studentAnswer,

          correctAnswers,

          isCorrect: evaluation?.isCorrect ?? null,
          awardedMarks: evaluation?.awardedMarks ?? null,
          maximumMarks: evaluation?.maximumMarks ?? Number(question.marks),

          markingAvailable: Boolean(
            question.answerKey?.markingRules
          ),

          explanation: question.answerKey?.explanation ?? null,
        };
      });

    return {
      section,
      totalQuestions: sectionQuestions.length,
      answeredQuestions: sectionQuestions.filter(
        (question) => question.studentAnswer !== null
      ).length,
      questions: sectionQuestions,
    };
  });

  return {
    attemptId: attempt.id,
    usageType: attempt.usageType,
    status: attempt.status,
    submittedAt: attempt.submittedAt,
    sections: sections.filter(
      (section) => section.questions.length > 0
    ),
  };
}

module.exports = {
  getMyAttemptReview,
};
