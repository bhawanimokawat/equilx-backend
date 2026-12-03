const { prisma } = require("../../../config/database");
const {
  saveObjectiveSectionScore,
} = require("../../results/services/score-persistence.service");

const path = require("node:path");
const { createReadStream } = require("node:fs");

const {
  getAudioFileInfo,
  normalizeMimeType,
} = require("../../cms/storage/audio.storage");

function createServiceError(message, statusCode, code) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

async function startAttempt({
  userId,
  testVersionId,
  usageType,
  moduleId,
  partId,
  source = "SELF_SERVICE",
}) {
  if (!userId) {
    throw createServiceError(
      "Authentication is required.",
      401,
      "UNAUTHORIZED"
    );
  }

  if (!testVersionId || !["FULL_MOCK", "PRACTICE"].includes(usageType)) {
    throw createServiceError(
      "Invalid attempt details.",
      400,
      "INVALID_ATTEMPT_DETAILS"
    );
  }

  if (!["SELF_SERVICE", "ASSIGNMENT"].includes(source)) {
    throw createServiceError(
      "Invalid attempt source.",
      400,
      "INVALID_ATTEMPT_SOURCE"
    );
  }
  const hasModule = Boolean(moduleId);
  const hasPart = Boolean(partId);

  // Validate attempt scope.
  if (usageType === "FULL_MOCK" && (hasModule || hasPart)) {
    throw createServiceError(
      "Full mock attempts cannot have a module or part selection.",
      400,
      "INVALID_ATTEMPT_SCOPE"
    );
  }

  if (usageType === "PRACTICE" && hasModule === hasPart) {
    throw createServiceError(
      "Practice attempts require exactly one module or part.",
      400,
      "INVALID_ATTEMPT_SCOPE"
    );
  }

  // Fetch published test version and its module structure.
  const testVersion = await prisma.testVersion.findUnique({
    where: { id: testVersionId },
    select: {
      id: true,
      status: true,

      test: {
        select: {
          status: true,
          book: {
            select: {
              isActive: true,
            },
          },
        },
      },

      modules: {
        select: {
          id: true,
          section: true,
          durationSeconds: true,

          parts: {
            select: {
              id: true,
            },
          },
        },
      },
    },
  });

  if (!testVersion) {
    throw createServiceError(
      "Test version not found.",
      404,
      "TEST_VERSION_NOT_FOUND"
    );
  }

  if (
  testVersion.status !== "PUBLISHED" ||
  !testVersion.test.book.isActive
) {
    throw createServiceError(
      "This test is not available for attempts.",
      400,
      "TEST_NOT_AVAILABLE"
    );
  }

  const startedAt = new Date();
  let deadlineAt = null;

  // FULL MOCK: all four IELTS modules are required.
  if (usageType === "FULL_MOCK") {
    const requiredSections = [
      "LISTENING",
      "READING",
      "WRITING",
      "SPEAKING",
    ];

    const availableSections = testVersion.modules.map(
      (module) => module.section
    );

    const hasAllModules =
      testVersion.modules.length === 4 &&
      requiredSections.every((section) =>
        availableSections.includes(section)
      );

    if (!hasAllModules) {
      throw createServiceError(
        "This test does not contain all four IELTS modules.",
        400,
        "INCOMPLETE_TEST_MODULES"
      );
    }

    const hasInvalidDuration = testVersion.modules.some(
      (module) =>
        !Number.isInteger(module.durationSeconds) ||
        module.durationSeconds <= 0
    );

    if (hasInvalidDuration) {
      throw createServiceError(
        "Test module durations are invalid.",
        400,
        "INVALID_MODULE_DURATION"
      );
    }

    const totalDurationSeconds = testVersion.modules.reduce(
      (total, module) => total + module.durationSeconds,
      0
    );

    deadlineAt = new Date(
      startedAt.getTime() + totalDurationSeconds * 1000
    );
  }

  // PRACTICE: validate the selected module or part.
  if (usageType === "PRACTICE") {
    if (moduleId) {
      const selectedModule = testVersion.modules.find(
        (module) => module.id === moduleId
      );

      if (!selectedModule) {
        throw createServiceError(
          "Selected module does not belong to this test.",
          400,
          "INVALID_PRACTICE_MODULE"
        );
      }
    }

    if (partId) {
      const selectedPart = testVersion.modules
        .flatMap((module) => module.parts)
        .find((part) => part.id === partId);

      if (!selectedPart) {
        throw createServiceError(
          "Selected part does not belong to this test.",
          400,
          "INVALID_PRACTICE_PART"
        );
      }
    }

    // Practice is untimed by default.
    deadlineAt = null;
  }

  const attempt = await prisma.attempt.create({
    data: {
      userId,
      testVersionId,
      usageType,
      source,
      moduleId: moduleId || null,
      partId: partId || null,
      startedAt,
      deadlineAt,
    },

    select: {
      id: true,
      testVersionId: true,
      usageType: true,
      moduleId: true,
      partId: true,
      status: true,
      startedAt: true,
      deadlineAt: true,
      createdAt: true,
      source: true,
    },
  });

  return attempt;
}



async function saveAnswer({
  userId,
  attemptId,
  questionId,
  answer,
}) {
  if (!userId) {
    throw createServiceError(
      "Authentication is required.",
      401,
      "UNAUTHORIZED"
    );
  }

  const now = new Date();

  return prisma.$transaction(
    async (tx) => {
      // 1. Find the attempt belonging to this user.
      const attempt = await tx.attempt.findFirst({
        where: {
          id: attemptId,
          userId,
        },
        select: {
          id: true,
          testVersionId: true,
          moduleId: true,
          partId: true,
          usageType: true,
          status: true,
          deadlineAt: true,
        },
      });

      if (!attempt) {
        throw createServiceError(
          "Attempt not found.",
          404,
          "ATTEMPT_NOT_FOUND"
        );
      }

      if (attempt.status !== "IN_PROGRESS") {
        throw createServiceError(
          "This attempt is no longer accepting answers.",
          400,
          "ATTEMPT_NOT_IN_PROGRESS"
        );
      }

      if (attempt.deadlineAt && now >= attempt.deadlineAt) {
        throw createServiceError(
          "The attempt deadline has passed.",
          400,
          "ATTEMPT_DEADLINE_PASSED"
        );
      }

      // 2. Build question scope based on attempt type.
      const questionScope = {
        testPart: {
          testModule: {
            testVersionId: attempt.testVersionId,
          },
        },
      };

      if (attempt.usageType === "PRACTICE") {
        if (attempt.moduleId) {
          questionScope.testPart.testModule.id = attempt.moduleId;
        }

        if (attempt.partId) {
          questionScope.testPartId = attempt.partId;
        }
      }

      // 3. Verify that the question belongs to this attempt's scope.
      const question = await tx.question.findFirst({
        where: {
          id: questionId,
          ...questionScope,
        },
        select: {
          id: true,
        },
      });

      if (!question) {
        throw createServiceError(
          "Question does not belong to this attempt's selected content.",
          400,
          "QUESTION_NOT_IN_ATTEMPT_SCOPE"
        );
      }

      // 4. Atomically confirm the attempt is still accepting answers.
      // This also updates lastSavedAt.
      const updatedAttempt = await tx.attempt.updateMany({
        where: {
          id: attemptId,
          userId,
          status: "IN_PROGRESS",
          OR: [
            { deadlineAt: null },
            { deadlineAt: { gt: now } },
          ],
        },
        data: {
          lastSavedAt: now,
        },
      });

      if (updatedAttempt.count !== 1) {
        throw createServiceError(
          "The attempt is no longer accepting answers.",
          400,
          "ATTEMPT_NOT_ACCEPTING_ANSWERS"
        );
      }

      // 5. Create or update the student's answer.
      const savedAnswer = await tx.attemptAnswer.upsert({
        where: {
          attemptId_questionId: {
            attemptId,
            questionId,
          },
        },
        create: {
          attemptId,
          questionId,
          answer,
          firstSavedAt: now,
          lastSavedAt: now,
        },
        update: {
          answer,
          lastSavedAt: now,
        },
        select: {
          id: true,
          attemptId: true,
          questionId: true,
          answer: true,
          firstSavedAt: true,
          lastSavedAt: true,
        },
      });

      return savedAnswer;
    },
    {
      isolationLevel: "Serializable",
    }
  );
}

async function getMyAttempts({ userId }) {
  if (!userId) {
    throw createServiceError(
      "Authentication is required.",
      401,
      "UNAUTHORIZED"
    );
  }

  const attempts = await prisma.attempt.findMany({
    where: {
      userId,
    },

    select: {
      id: true,
      testVersionId: true,
      usageType: true,
      moduleId: true,
      partId: true,
      status: true,
      startedAt: true,
      deadlineAt: true,
      submittedAt: true,
      lastSavedAt: true,
      createdAt: true,
    },

    orderBy: [
      { createdAt: "desc" },
      { id: "desc" },
    ],
  });

  return attempts;
}

async function getAttemptById({ userId, attemptId }) {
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
    },
    select: {
      id: true,
      testVersionId: true,
      usageType: true,
      moduleId: true,
      partId: true,
      status: true,
      startedAt: true,
      deadlineAt: true,
      submittedAt: true,
      lastSavedAt: true,
      createdAt: true,

      answers: {
        select: {
          questionId: true,
          answer: true,
          firstSavedAt: true,
          lastSavedAt: true,
        },
      },
    },
  });

  if (!attempt) {
    throw createServiceError(
      "Attempt not found.",
      404,
      "ATTEMPT_NOT_FOUND"
    );
  }

  return attempt;
}



async function submitAttempt({ userId, attemptId }) {
  if (!userId || !attemptId) {
    throw createServiceError(
      "User ID and attempt ID are required.",
      400,
      "INVALID_SUBMISSION"
    );
  }

  return prisma.$transaction(async (tx) => {
    const attempt = await tx.attempt.findFirst({
      where: {
        id: attemptId,
        userId,
      },
      select: {
        id: true,
        userId: true,
        usageType: true,
        status: true,
        deadlineAt: true,
        moduleId: true,
        partId: true,
      },
    });

    if (!attempt) {
      throw createServiceError(
        "Attempt not found.",
        404,
        "ATTEMPT_NOT_FOUND"
      );
    }

    if (attempt.status !== "IN_PROGRESS") {
      throw createServiceError(
        "This attempt has already been submitted or is no longer active.",
        409,
        "ATTEMPT_NOT_IN_PROGRESS"
      );
    }

    const now = new Date();

    const isDeadlinePassed =
      attempt.deadlineAt &&
      attempt.deadlineAt.getTime() <= now.getTime();

    const finalStatus = isDeadlinePassed
      ? "AUTO_SUBMITTED"
      : "SUBMITTED";

    // Atomically claim the attempt to prevent duplicate submissions.
    const updateResult = await tx.attempt.updateMany({
      where: {
        id: attempt.id,
        userId,
        status: "IN_PROGRESS",
      },
      data: {
        status: finalStatus,
        submittedAt: now,
      },
    });

    if (updateResult.count !== 1) {
      throw createServiceError(
        "This attempt has already been submitted or is no longer active.",
        409,
        "ATTEMPT_ALREADY_SUBMITTED"
      );
    }

    const scoring = {};

    if (attempt.usageType === "FULL_MOCK") {
      // Save Listening score.
      scoring.listening = await saveObjectiveSectionScore({
        attemptId: attempt.id,
        section: "LISTENING",
        db: tx,
      });

      // Save Reading score.
      scoring.reading = await saveObjectiveSectionScore({
        attemptId: attempt.id,
        section: "READING",
        db: tx,
      });
    } else if (attempt.usageType === "PRACTICE") {
      let section = null;

      if (attempt.partId) {
        const part = await tx.testPart.findUnique({
          where: {
            id: attempt.partId,
          },
          select: {
            testModule: {
              select: {
                section: true,
              },
            },
          },
        });

        section = part?.testModule?.section || null;
      } else if (attempt.moduleId) {
        const module = await tx.testModule.findUnique({
          where: {
            id: attempt.moduleId,
          },
          select: {
            section: true,
          },
        });

        section = module?.section || null;
      }

      if (!section) {
        throw createServiceError(
          "Unable to determine the practice attempt section.",
          400,
          "INVALID_PRACTICE_SCOPE"
        );
      }

      if (["LISTENING", "READING"].includes(section)) {
        scoring[section.toLowerCase()] =
          await saveObjectiveSectionScore({
            attemptId: attempt.id,
            section,
            db: tx,
          });
      } else {
        scoring[section.toLowerCase()] = {
          status: "PENDING",
          message: "AI evaluation is not triggered during attempt submission.",
        };
      }
    } else {
      throw createServiceError(
        "Unsupported attempt usage type.",
        400,
        "UNSUPPORTED_ATTEMPT_TYPE"
      );
    }

    const submittedAttempt = await tx.attempt.findUnique({
      where: {
        id: attempt.id,
      },
      select: {
        id: true,
        userId: true,
        testVersionId: true,
        moduleId: true,
        partId: true,
        usageType: true,
        status: true,
        startedAt: true,
        deadlineAt: true,
        submittedAt: true,
      },
    });

    return {
      attempt: submittedAttempt,
      scoring,
    };
  });
}


async function getAttemptAnswers({ userId, attemptId }) {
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
    },
    select: {
      id: true,
    },
  });

  if (!attempt) {
    throw createServiceError(
      "Attempt not found.",
      404,
      "ATTEMPT_NOT_FOUND"
    );
  }

  const answers = await prisma.attemptAnswer.findMany({
    where: {
      attemptId,
    },
    select: {
      questionId: true,
      answer: true,
      firstSavedAt: true,
      lastSavedAt: true,
    },
    orderBy: [
      { lastSavedAt: "asc" },
      { questionId: "asc" },
    ],
  });

  return answers;
}


async function getAttemptQuestions({ userId, attemptId }) {
  if (!userId) {
    throw createServiceError(
      "Authentication is required.",
      401,
      "UNAUTHORIZED"
    );
  }

  // 1. Verify attempt ownership and retrieve its scope.
  const attempt = await prisma.attempt.findFirst({
    where: {
      id: attemptId,
      userId,
    },
    select: {
      id: true,
      testVersionId: true,
      usageType: true,
      moduleId: true,
      partId: true,
    },
  });

  if (!attempt) {
    throw createServiceError(
      "Attempt not found.",
      404,
      "ATTEMPT_NOT_FOUND"
    );
  }

  // 2. Build question filter.
  const questionWhere = {
    testPart: {
      testModule: {
        testVersionId: attempt.testVersionId,
      },
    },
  };

  // 3. Restrict practice questions to the selected scope.
  if (attempt.usageType === "PRACTICE") {
    if (attempt.moduleId) {
      questionWhere.testPart.testModule.id = attempt.moduleId;
    } else if (attempt.partId) {
      questionWhere.testPartId = attempt.partId;
    } else {
      throw createServiceError(
        "Practice attempt has no valid selected scope.",
        400,
        "INVALID_ATTEMPT_SCOPE"
      );
    }
  }

  // 4. Retrieve questions without answer keys.
  const questions = await prisma.question.findMany({
    where: questionWhere,

    select: {
      id: true,
      testPartId: true,
      questionGroupId: true,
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
          position: true,
        },
      },

      testPart: {
        select: {
          id: true,
          title: true,
          instructions: true,
          position: true,
          audioAssetKey: true,

          testModule: {
            select: {
              id: true,
              section: true,
              position: true,
              durationSeconds: true,
              instructions: true,
            },
          },
        },
      },
    },

    orderBy: [
      { testPart: { testModule: { position: "asc" } } },
      { testPart: { position: "asc" } },
      { position: "asc" },
    ],
  });

  return questions;
}


async function getAttemptResult({ userId, attemptId }) {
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
    },
    select: {
      id: true,
      usageType: true,
      status: true,
      submittedAt: true,
      mockScore: {
        select: {
          id: true,
          listeningBand: true,
          readingBand: true,
          writingBand: true,
          speakingBand: true,
          overallBand: true,
          scoreSnapshot: true,
          completedAt: true,
        },
      },
      practiceResult: {
        select: {
          id: true,
          scoreSnapshot: true,
          completedAt: true,
        },
      },
    },
  });

  if (!attempt) {
    throw createServiceError(
      "Attempt not found.",
      404,
      "ATTEMPT_NOT_FOUND"
    );
  }
  if (!["SUBMITTED", "AUTO_SUBMITTED"].includes(attempt.status)) {
    throw createServiceError(
      "Attempt must be submitted before its result can be viewed.",
      400,
      "ATTEMPT_NOT_SUBMITTED"
    );
  }

  const result =
    attempt.usageType === "FULL_MOCK"
      ? attempt.mockScore
      : attempt.practiceResult;


  if (!result) {
    throw createServiceError(
      "Result is not available yet. Evaluation may still be pending.",
      409,
      "RESULT_NOT_AVAILABLE"
    );
  }

return {
  attemptId: attempt.id,
  usageType: attempt.usageType,
  source: attempt.source,
  status: attempt.status,
  submittedAt: attempt.submittedAt,
  result,
};
}



async function getAttemptPartAudio({
  userId,
  attemptId,
  partId,
  rangeHeader,
}) {
  if (!userId) {
    throw createServiceError(
      "Authentication is required.",
      401,
      "UNAUTHORIZED"
    );
  }

  // 1. Verify attempt ownership and retrieve its scope.
  const attempt = await prisma.attempt.findFirst({
    where: {
      id: attemptId,
      userId,
    },
    select: {
      id: true,
      testVersionId: true,
      usageType: true,
      moduleId: true,
      partId: true,
      status: true,
      deadlineAt: true,
    },
  });

  if (!attempt) {
    throw createServiceError(
      "Attempt not found.",
      404,
      "ATTEMPT_NOT_FOUND"
    );
  }

  if (attempt.status !== "IN_PROGRESS") {
    throw createServiceError(
      "Audio is available only during an active attempt.",
      403,
      "ATTEMPT_NOT_ACTIVE"
    );
  }

  if (
    attempt.deadlineAt &&
    new Date() >= attempt.deadlineAt
  ) {
    throw createServiceError(
      "The attempt deadline has passed.",
      403,
      "ATTEMPT_DEADLINE_PASSED"
    );
  }

  // 2. Verify that the requested part belongs to this test version.
  const part = await prisma.testPart.findFirst({
    where: {
      id: partId,
      testModule: {
        testVersionId: attempt.testVersionId,
        section: "LISTENING",
      },
    },
    select: {
      id: true,
      audioAssetKey: true,
      testModule: {
        select: {
          id: true,
        },
      },
    },
  });

  if (!part) {
    throw createServiceError(
      "Listening part does not belong to this attempt.",
      403,
      "PART_NOT_IN_ATTEMPT_SCOPE"
    );
  }

  // 3. Restrict practice attempts to their selected module or part.
  if (attempt.usageType === "PRACTICE") {
    const matchesSelectedScope =
      (attempt.partId && attempt.partId === part.id) ||
      (attempt.moduleId &&
        attempt.moduleId === part.testModule.id);

    if (!matchesSelectedScope) {
      throw createServiceError(
        "This audio is outside the selected practice scope.",
        403,
        "PART_NOT_IN_ATTEMPT_SCOPE"
      );
    }
  }

  if (!part.audioAssetKey) {
    throw createServiceError(
      "Listening audio is not available.",
      404,
      "AUDIO_NOT_FOUND"
    );
  }

  // 4. Resolve private storage metadata.
  const { filePath, fileSize } = await getAudioFileInfo({
    storageKey: part.audioAssetKey,
  });

  const extension = part.audioAssetKey
    .split(".")
    .pop()
    .toLowerCase();

  const mimeTypes = {
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    wav: "audio/wav",
    ogg: "audio/ogg",
    aac: "audio/aac",
    flac: "audio/flac",
    webm: "audio/webm",
  };

  const contentType = mimeTypes[extension] || "application/octet-stream";

  const headers = {
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };

  // 5. Handle normal playback without a Range header.
  if (!rangeHeader) {
    return {
      stream: createReadStream(filePath),
      statusCode: 200,
      headers: {
        ...headers,
        "Content-Length": fileSize,
      },
    };
  }

  // 6. Parse and validate a single byte range.
  const rangeMatch = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);

  if (!rangeMatch) {
    throw createServiceError(
      "Invalid audio byte range.",
      416,
      "INVALID_AUDIO_RANGE"
    );
  }

  const start = rangeMatch[1] === ""
    ? null
    : Number(rangeMatch[1]);

  const requestedEnd = rangeMatch[2] === ""
    ? null
    : Number(rangeMatch[2]);

  let rangeStart;
  let rangeEnd;

  if (start === null) {
    const suffixLength = requestedEnd;

    if (
      !Number.isSafeInteger(suffixLength) ||
      suffixLength <= 0
    ) {
      throw createServiceError(
        "Invalid audio byte range.",
        416,
        "INVALID_AUDIO_RANGE"
      );
    }

    rangeStart = Math.max(fileSize - suffixLength, 0);
    rangeEnd = fileSize - 1;
  } else {
    rangeStart = start;
    rangeEnd = requestedEnd === null
      ? fileSize - 1
      : requestedEnd;
  }

  if (
    !Number.isSafeInteger(rangeStart) ||
    !Number.isSafeInteger(rangeEnd) ||
    rangeStart < 0 ||
    rangeStart >= fileSize ||
    rangeEnd < rangeStart ||
    rangeEnd >= fileSize
  ) {
    throw createServiceError(
      "Requested audio range is not satisfiable.",
      416,
      "INVALID_AUDIO_RANGE"
    );
  }

  // 7. Return partial audio content.
  return {
    stream: createReadStream(filePath, {
      start: rangeStart,
      end: rangeEnd,
    }),
    statusCode: 206,
    headers: {
      ...headers,
      "Content-Length": rangeEnd - rangeStart + 1,
      "Content-Range": `bytes ${rangeStart}-${rangeEnd}/${fileSize}`,
    },
  };
}


module.exports = {
  startAttempt,
  saveAnswer,
  getMyAttempts,
  getAttemptById,
  submitAttempt,
  getAttemptAnswers,
  getAttemptQuestions,
  getAttemptResult,
  getAttemptPartAudio,
};
