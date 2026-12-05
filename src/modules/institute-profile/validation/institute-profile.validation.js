
const { z } = require("zod");

// =====================================================
// COMMON FIELD VALIDATIONS
// =====================================================

const instituteNameSchema = z
  .string()
  .trim()
  .min(2, "Institute name must contain at least 2 characters.")
  .max(150, "Institute name cannot exceed 150 characters.");

const instituteCodeSchema = z
  .string()
  .trim()
  .min(2, "Institute code must contain at least 2 characters.")
  .max(50, "Institute code cannot exceed 50 characters.")
  .regex(
    /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/,
    "Institute code can contain letters, numbers, and single hyphens only."
  )
  .transform((value) => value.toUpperCase());

const instituteEmailSchema = z
  .string()
  .trim()
  .email("Please provide a valid institute email address.")
  .max(255, "Email cannot exceed 255 characters.")
  .optional()
  .nullable();

const institutePhoneSchema = z
  .string()
  .trim()
  .min(7, "Phone number must contain at least 7 characters.")
  .max(20, "Phone number cannot exceed 20 characters.")
  .regex(
    /^[+0-9().\-\s]+$/,
    "Please provide a valid phone number."
  )
  .optional()
  .nullable();

const instituteWebsiteSchema = z
  .string()
  .trim()
  .url("Please provide a valid website URL.")
  .max(255, "Website URL cannot exceed 255 characters.")
  .optional()
  .nullable();

const instituteAddressSchema = z
  .string()
  .trim()
  .max(500, "Address cannot exceed 500 characters.")
  .optional()
  .nullable();

const instituteDescriptionSchema = z
  .string()
  .trim()
  .max(2000, "Description cannot exceed 2000 characters.")
  .optional()
  .nullable();

// =====================================================
// GET INSTITUTE PROFILE
// =====================================================

// No request body validation required.

// =====================================================
// UPDATE INSTITUTE PROFILE
// =====================================================

const updateInstituteProfileSchema = z
  .object({
    name: instituteNameSchema.optional(),
    code: instituteCodeSchema.optional(),
    email: instituteEmailSchema,
    phone: institutePhoneSchema,
    website: instituteWebsiteSchema,
    address: instituteAddressSchema,
    description: instituteDescriptionSchema,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one profile field must be provided.",
  });

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
  updateInstituteProfileSchema,
};
