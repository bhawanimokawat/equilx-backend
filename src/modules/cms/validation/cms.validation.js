
const { z } = require("zod");
const {
  acceptedAnswersSchema,
} = require("../../results/validation/marking.validation");
// ======================================================
// REUSABLE ENUMS
// ======================================================

const testCategorySchema = z.enum([
  "ACADEMIC",
  "GENERAL_TRAINING",
]);

const testTypeSchema = z.enum([
  "PRACTICE",
  "MOCK",
]);

const contentStatusSchema = z.enum([
  "DRAFT",
  "IN_REVIEW",
  "PUBLISHED",
  "ARCHIVED",
]);

const editableVersionStatusSchema = z.enum([
  "DRAFT",
  "IN_REVIEW",
]);

const sectionSchema = z.enum([
  "LISTENING",
  "READING",
  "WRITING",
  "SPEAKING",
]);

const questionTypeSchema = z.enum([
  "MULTIPLE_CHOICE",
  "MULTIPLE_SELECT",
  "TRUE_FALSE_NOT_GIVEN",
  "YES_NO_NOT_GIVEN",
  "SHORT_ANSWER",
  "SENTENCE_COMPLETION",
  "SUMMARY_COMPLETION",
  "NOTE_COMPLETION",
  "FORM_COMPLETION",
  "TABLE_COMPLETION",
  "MATCHING",
  "MATCHING_HEADINGS",
  "MATCHING_INFORMATION",
  "MATCHING_FEATURES",
  "MAP_LABELING",
  "DIAGRAM_LABELING",
  "FLOW_CHART_COMPLETION",
  "GAP_FILL",
  "ESSAY",
  "LETTER",
  "REPORT",
  "SPEAKING_RESPONSE",
]);

// ======================================================
// REUSABLE VALIDATION HELPERS
// ======================================================

const uuidSchema = z.string().uuid();

const positiveIntegerSchema = z.number().int().positive();

const instructionsSchema = z
  .record(z.string(), z.unknown())
  .nullable()
  .optional();

const passageSchema = z
  .record(z.string(), z.unknown())
  .nullable()
  .optional();

const nonEmptyUpdate = (schema) =>
  schema.refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one field must be provided.",
    }
  );

// ======================================================
// BOOK SCHEMAS
// ======================================================

const createBookSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    bookNumber: positiveIntegerSchema.optional(),
    publisher: z.string().trim().min(1).max(150).optional(),
    category: testCategorySchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const updateBookSchema = nonEmptyUpdate(
  z
    .object({
      title: z.string().trim().min(2).max(200).optional(),
      bookNumber: positiveIntegerSchema.nullable().optional(),
      publisher: z.string().trim().min(1).max(150).nullable().optional(),
      category: testCategorySchema.nullable().optional(),
      isActive: z.boolean().optional(),
    })
    .strict()
);

const bookIdParamSchema = z
  .object({
    bookId: uuidSchema,
  })
  .strict();

const listBooksQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    category: testCategorySchema.optional(),
    isActive: z.enum(["true", "false"]).optional(),
  })
  .strict();

// ======================================================
// TEST SCHEMAS
// ======================================================

const createTestSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    testNumber: positiveIntegerSchema,
    category: testCategorySchema,
    testType: testTypeSchema.default("PRACTICE"),
  })
  .strict();

const updateTestSchema = nonEmptyUpdate(
  z
    .object({
      title: z.string().trim().min(2).max(200).optional(),
      testNumber: positiveIntegerSchema.optional(),
      category: testCategorySchema.optional(),
      testType: testTypeSchema.optional(),
      status: contentStatusSchema.optional(),
    })
    .strict()
);

const testIdParamSchema = z
  .object({
    testId: uuidSchema,
  })
  .strict();

const listTestsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    category: testCategorySchema.optional(),
    status: contentStatusSchema.optional(),
  })
  .strict();

// ======================================================
// TEST VERSION SCHEMAS
// ======================================================

const createTestVersionSchema = z
  .object({
    testId: uuidSchema,
  })
  .strict();

const testVersionIdParamSchema = z
  .object({
    versionId: uuidSchema,
  })
  .strict();

const updateTestVersionSchema = z
  .object({
    status: editableVersionStatusSchema,
  })
  .strict();

// ======================================================
// TEST MODULE SCHEMAS
// ======================================================

const createTestModuleSchema = z
  .object({
    testVersionId: uuidSchema,
    section: sectionSchema,
    position: positiveIntegerSchema,
    durationSeconds: positiveIntegerSchema,
    instructions: z
      .record(z.string(), z.unknown())
      .optional(),
  })
  .strict();

const updateTestModuleSchema = nonEmptyUpdate(
  z
    .object({
      position: positiveIntegerSchema.optional(),
      durationSeconds: positiveIntegerSchema.optional(),
      instructions: instructionsSchema,
    })
    .strict()
);

const moduleIdParamSchema = z
  .object({
    moduleId: uuidSchema,
  })
  .strict();

// ======================================================
// TEST PART SCHEMAS
// ======================================================

const createTestPartSchema = z
  .object({
    testModuleId: uuidSchema,
    title: z.string().trim().min(1).max(200),
    position: positiveIntegerSchema,
    instructions: instructionsSchema,
    audioAssetKey: z.string().trim().min(1).max(500).nullable().optional(),
  })
  .strict();

const testPartIdParamSchema = z
  .object({
    partId: uuidSchema,
  })
  .strict();

const updateTestPartSchema = nonEmptyUpdate(
  z
    .object({
      title: z.string().trim().min(1).max(200).optional(),
      position: positiveIntegerSchema.optional(),
      instructions: instructionsSchema,
      audioAssetKey: z.string().trim().min(1).max(500).nullable().optional(),
    })
    .strict()
);

// ======================================================
// QUESTION GROUP SCHEMAS
// ======================================================

const createQuestionGroupSchema = z
  .object({
    testPartId: uuidSchema,
    title: z.string().trim().min(1).max(200).nullable().optional(),
    instructions: instructionsSchema,
    passage: passageSchema,
    position: positiveIntegerSchema,
  })
  .strict();

const questionGroupIdParamSchema = z
  .object({
    groupId: uuidSchema,
  })
  .strict();

const updateQuestionGroupSchema = nonEmptyUpdate(
  z
    .object({
      title: z.string().trim().min(1).max(200).nullable().optional(),
      instructions: instructionsSchema,
      passage: passageSchema,
      position: positiveIntegerSchema.optional(),
    })
    .strict()
);

// ======================================================
// QUESTION SCHEMAS
// ======================================================

const createQuestionSchema = z
  .object({
    testPartId: uuidSchema,
    questionGroupId: uuidSchema.nullable().optional(),
    questionNumber: positiveIntegerSchema,
    questionType: questionTypeSchema,
    content: z.record(z.string(), z.unknown()),
    marks: z.number().positive().max(999.99).optional(),
    position: positiveIntegerSchema,
  })
  .strict();

const questionIdParamSchema = z
  .object({
    questionId: uuidSchema,
  })
  .strict();

const updateQuestionSchema = nonEmptyUpdate(
  z
    .object({
      questionGroupId: uuidSchema.nullable().optional(),
      questionNumber: positiveIntegerSchema.optional(),
      questionType: questionTypeSchema.optional(),
      content: z.record(z.string(), z.unknown()).optional(),
      marks: z.number().positive().max(999.99).optional(),
      position: positiveIntegerSchema.optional(),
    })
    .strict()
);

// ======================================================
// ANSWER KEY SCHEMAS
// ======================================================

const createAnswerKeySchema = z
  .object({
    questionId: uuidSchema,
   acceptedAnswers: acceptedAnswersSchema,
    explanation: z
      .record(z.string(), z.unknown())
      .nullable()
      .optional(),
    markingRules: z
      .record(z.string(), z.unknown())
      .nullable()
      .optional(),
  })
  .strict()
  .refine(
    (data) => data.acceptedAnswers !== undefined,
    {
      message: "Accepted answers are required.",
      path: ["acceptedAnswers"],
    }
  );

const answerKeyIdParamSchema = z
  .object({
    answerKeyId: uuidSchema,
  })
  .strict();

const updateAnswerKeySchema = nonEmptyUpdate(
  z
    .object({
      acceptedAnswers: acceptedAnswersSchema.optional(),
      explanation: z
        .record(z.string(), z.unknown())
        .nullable()
        .optional(),
      markingRules: z
        .record(z.string(), z.unknown())
        .nullable()
        .optional(),
    })
    .strict()
);

// ======================================================
// BAND CONVERSION SCHEMAS
// ======================================================

const createBandConversionSchema = z
  .object({
    testVersionId: uuidSchema,
    section: sectionSchema,
    version: positiveIntegerSchema,
    conversionTable: z.record(z.string(), z.unknown()),
  })
  .strict();

const bandConversionIdParamSchema = z
  .object({
    conversionId: uuidSchema,
  })
  .strict();

// ======================================================
// BULK IMPORT SCHEMAS
// ======================================================

const bulkImportAnswerKeySchema = z
  .object({
   acceptedAnswers: acceptedAnswersSchema,
    explanation: z
      .record(z.string(), z.unknown())
      .nullable()
      .optional(),
    markingRules: z
      .record(z.string(), z.unknown())
      .nullable()
      .optional(),
  })
  .strict()
  .refine(
    (data) => data.acceptedAnswers !== undefined,
    {
      message: "Accepted answers are required.",
      path: ["acceptedAnswers"],
    }
  );

const bulkImportQuestionSchema = z
  .object({
    questionNumber: positiveIntegerSchema,
    questionType: questionTypeSchema,
    content: z.record(z.string(), z.unknown()),
    marks: z.number().positive().max(999.99).optional(),
    position: positiveIntegerSchema,
    answerKey: bulkImportAnswerKeySchema.optional(),
  })
  .strict();

const bulkImportGroupSchema = z
  .object({
    title: z.string().trim().min(1).max(200).nullable().optional(),
    position: positiveIntegerSchema,
    instructions: instructionsSchema,
    passage: passageSchema,
    questions: z
      .array(bulkImportQuestionSchema)
      .min(1)
      .max(200),
  })
  .strict();

const bulkImportPartSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    position: positiveIntegerSchema,
    instructions: instructionsSchema,
    audioAssetKey: z.string().trim().min(1).max(500).nullable().optional(),
    groups: z
      .array(bulkImportGroupSchema)
      .max(50),
  })
  .strict();

const bulkImportModuleSchema = z
  .object({
    section: sectionSchema,
    position: positiveIntegerSchema,
    durationSeconds: positiveIntegerSchema,
    instructions: instructionsSchema,
    parts: z
      .array(bulkImportPartSchema)
      .min(1)
      .max(50),
  })
  .strict();

const bulkImportTestSchema = z
  .object({
    testVersionId: uuidSchema,
    modules: z
      .array(bulkImportModuleSchema)
      .min(1)
      .max(4),
  })
  .strict();

// ======================================================
// EXPORTS
// ======================================================

module.exports = {
  // Reusable enums
  testCategorySchema,
  testTypeSchema,
  contentStatusSchema,
  editableVersionStatusSchema,
  sectionSchema,
  questionTypeSchema,

  // Books
  createBookSchema,
  updateBookSchema,
  bookIdParamSchema,
  listBooksQuerySchema,

  // Tests
  createTestSchema,
  updateTestSchema,
  testIdParamSchema,
  listTestsQuerySchema,

  // Test versions
  createTestVersionSchema,
  testVersionIdParamSchema,
  updateTestVersionSchema,

  // Modules
  createTestModuleSchema,
  updateTestModuleSchema,
  moduleIdParamSchema,

  // Parts
  createTestPartSchema,
  testPartIdParamSchema,
  updateTestPartSchema,

  // Question groups
  createQuestionGroupSchema,
  questionGroupIdParamSchema,
  updateQuestionGroupSchema,

  // Questions
  createQuestionSchema,
  questionIdParamSchema,
  updateQuestionSchema,

  // Answer keys
  createAnswerKeySchema,
  answerKeyIdParamSchema,
  updateAnswerKeySchema,

  // Band conversions
  createBandConversionSchema,
  bandConversionIdParamSchema,

  // Bulk import
  bulkImportTestSchema,
};
