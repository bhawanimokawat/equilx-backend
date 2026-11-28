
const { z } = require("zod");

const subscriptionHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
}).strict();

const invoiceListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
}).strict();

const createPaymentOrderSchema = z.object({
  planVersionId: z.string().uuid("Invalid plan version ID"),
}).strict();

const invoiceIdParamsSchema = z.object({
  invoiceId: z.string().uuid("Invalid invoice ID"),
}).strict();

module.exports = {
  subscriptionHistoryQuerySchema,
  invoiceListQuerySchema,
  createPaymentOrderSchema,
  invoiceIdParamsSchema,
};
