
const { z } = require("zod");

// =====================================================
// COMMON SCHEMAS
// =====================================================

const uuidSchema = z.string().uuid("Invalid material ID.");

// =====================================================
// CREATE MATERIAL
// =====================================================

const createMaterialSchema = z
  .object({
    title: z.string().trim().min(1).max(200),

    description: z.string().max(5000).nullish(),

    content: z.string().nullish(),

    category: z.string().trim().min(1).max(100),

    type: z.string().trim().min(1).max(100),

    level: z.string().max(100).nullish(),

    imageUrl: z.url().nullish(),

    resourceUrl: z.url().nullish(),

    duration: z.string().max(100).nullish(),

    featured: z.boolean().optional(),

    allowDownload: z.boolean().optional(),
  })
  .strict();

// =====================================================
// UPDATE MATERIAL
// =====================================================

const updateMaterialSchema = createMaterialSchema.partial();

// =====================================================
// PUBLIC MATERIAL LIST
// =====================================================

const listMaterialsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(12),

  search: z.string().max(200).optional(),

  category: z.string().optional(),

  type: z.string().optional(),

  level: z.string().optional(),

  sort: z.enum(["newest", "oldest", "title"]).default("newest"),
});

// =====================================================
// ADMIN MATERIAL LIST
// =====================================================

const adminListMaterialsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(12),

  search: z.string().max(200).optional(),

  category: z.string().optional(),

  type: z.string().optional(),

  level: z.string().optional(),

  status: z
    .enum(["DRAFT", "PUBLISHED", "ARCHIVED", "ALL"])
    .default("ALL"),

  sort: z.enum(["newest", "oldest", "title"]).default("newest"),
});

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
  uuidSchema,
  createMaterialSchema,
  updateMaterialSchema,
  listMaterialsSchema,
  adminListMaterialsSchema,
};
