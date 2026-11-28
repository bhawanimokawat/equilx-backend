
const billingService = require("../services/institute-billing.service");

const {
  subscriptionHistoryQuerySchema,
  invoiceListQuerySchema,
  createPaymentOrderSchema,
  invoiceIdParamsSchema,
} = require("../validation/institute-billing.validation");

const invoicePdfService = require("../../invoices/services/invoice-pdf.service");

// =====================================================
// GET CURRENT INSTITUTE SUBSCRIPTION
// =====================================================

async function getCurrentSubscription(req, res, next) {
  try {
    const instituteId = req.membershipScope.instituteId;

    const subscription = await billingService.getCurrentSubscription({
      instituteId,
    });

    return res.status(200).json({
      success: true,
      message: "Institute subscription retrieved successfully.",
      data: subscription,
    });
  } catch (error) {
    next(error);
  }
}

// =====================================================
// GET INSTITUTE SUBSCRIPTION HISTORY
// =====================================================

async function getSubscriptionHistory(req, res, next) {
  try {
    const validation = subscriptionHistoryQuerySchema.safeParse(
      req.query
    );

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Invalid subscription history filters.",
        errors: validation.error.issues,
      });
    }

    const result = await billingService.getSubscriptionHistory({
      instituteId: req.membershipScope.instituteId,
      page: validation.data.page,
      limit: validation.data.limit,
    });

    return res.status(200).json({
      success: true,
      message: "Institute subscription history retrieved successfully.",
      data: result.subscriptions,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

// =====================================================
// CREATE INSTITUTE PAYMENT ORDER
// =====================================================

async function createPaymentOrder(req, res, next) {
  try {
    const validation = createPaymentOrderSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Please provide valid payment details.",
        errors: validation.error.issues,
      });
    }

    const idempotencyKey = req.headers["idempotency-key"];

    if (
      typeof idempotencyKey !== "string" ||
      idempotencyKey.trim().length < 16 ||
      idempotencyKey.trim().length > 128
    ) {
      return res.status(400).json({
        success: false,
        code: "INVALID_IDEMPOTENCY_KEY",
        message: "A valid idempotency key is required.",
      });
    }

    const result = await billingService.createPaymentOrder({
      instituteId: req.membershipScope.instituteId,
      planVersionId: validation.data.planVersionId,
      idempotencyKey,
    });

    return res.status(201).json({
      success: true,
      message: "Institute payment order created successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

// =====================================================
// GET INSTITUTE INVOICES
// =====================================================

async function getInvoices(req, res, next) {
  try {
    const validation = invoiceListQuerySchema.safeParse(req.query);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Invalid invoice filters.",
        errors: validation.error.issues,
      });
    }

    const result = await billingService.getInvoices({
      instituteId: req.membershipScope.instituteId,
      page: validation.data.page,
    });

    return res.status(200).json({
      success: true,
      message: "Institute invoices retrieved successfully.",
      data: result.invoices,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

// =====================================================
// GET INSTITUTE INVOICE BY ID
// =====================================================

async function getInvoiceById(req, res, next) {
  try {
    const validation = invoiceIdParamsSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Invalid invoice ID.",
        errors: validation.error.issues,
      });
    }

    const invoice = await billingService.getInvoiceById({
      instituteId: req.membershipScope.instituteId,
      invoiceId: validation.data.invoiceId,
    });

    if (!invoice) {
      return res.status(404).json({
        success: false,
        code: "INVOICE_NOT_FOUND",
        message: "Invoice not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Institute invoice retrieved successfully.",
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
}

// =====================================================
// DOWNLOAD INSTITUTE INVOICE PDF
// =====================================================

async function downloadInvoice(req, res, next) {
  try {
    const validation = invoiceIdParamsSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Invalid invoice ID.",
        errors: validation.error.issues,
      });
    }

    const invoice = await billingService.getInvoiceById({
      instituteId: req.membershipScope.instituteId,
      invoiceId: validation.data.invoiceId,
    });

    if (!invoice) {
      return res.status(404).json({
        success: false,
        code: "INVOICE_NOT_FOUND",
        message: "Invoice not found.",
      });
    }

    return invoicePdfService.generateInvoicePdf(invoice, res);
  } catch (error) {
    if (res.headersSent) {
      return res.destroy(error);
    }

    next(error);
  }
}

module.exports = {
  getCurrentSubscription,
  getSubscriptionHistory,
  createPaymentOrder,
  getInvoices,
  getInvoiceById,
  downloadInvoice,
};
