const { z } = require("zod");

const createTrainerInvitationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Trainer name is required.")
    .max(120, "Trainer name must not exceed 120 characters."),

  email: z
    .string()
    .trim()
    .email("Please provide a valid email address.")
    .max(254)
    .transform((email) => email.toLowerCase()),

  phone: z
    .string()
    .trim()
    .min(7, "Phone number must contain at least 7 characters.")
    .max(20, "Phone number must not exceed 20 characters.")
    .regex(/^\+?[0-9\s().-]+$/, "Invalid phone number."),
}).strict();

const setupTrainerAccountSchema = z.object({
  token: z.string().trim().min(64).max(128),

  password: z
    .string()
    .min(8, "Password must contain at least 8 characters.")
    .max(128, "Password must not exceed 128 characters."),
}).strict();

module.exports = {
  createTrainerInvitationSchema,
  setupTrainerAccountSchema,
};
