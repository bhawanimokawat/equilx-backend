
const { prisma } = require("../../../config/database");
const paymentService = require("../../payments/services/payment.service");

const PAGE_SIZE = 20;

function createServiceError(statusCode, code, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function validateInstituteId(instituteId) {
  if (!instituteId) {
    throw createServiceError(
      400,
      "INSTITUTE_ID_REQUIRED",
      "Institute ID is required."
    );
  }
}

function validatePagination(page, limit = 10) {
  const currentPage = Number(page);
  const currentLimit = Number(limit);

  if (
    !Number.isInteger(currentPage) ||
    currentPage < 1 ||
    !Number.isInteger(currentLimit) ||
    currentLimit < 1 ||
    currentLimit > 50
  ) {
    throw createServiceError(
      400,
      "INVALID_PAGINATION",
      "Invalid pagination parameters."
    );
  }

  return {
    page: currentPage,
    limit: currentLimit,
    skip: (currentPage - 1) * currentLimit,
  };
}

// =====================================================
// GET CURRENT INSTITUTE SUBSCRIPTION
// =====================================================

async function getCurrentSubscription({ instituteId } = {}) {
  validateInstituteId(instituteId);

  const now = new Date();

  return prisma.subscription.findFirst({
    where: {
      instituteId,
      userId: null,
      status: "ACTIVE",
      startsAt: {
        lte: now,
      },
      endsAt: {
        gt: now,
      },
    },
    include: {
      plan: true,
      planVersion: true,
    },
    orderBy: {
      endsAt: "desc",
    },
  });
}

// =====================================================
// GET INSTITUTE SUBSCRIPTION HISTORY
// =====================================================

async function getSubscriptionHistory({
  instituteId,
  page = 1,
  limit = 10,
} = {}) {
  validateInstituteId(instituteId);

  const pagination = validatePagination(page, limit);

  const where = {
    instituteId,
    userId: null,
  };

  const [subscriptions, total] = await prisma.$transaction([
    prisma.subscription.findMany({
      where,
      include: {
        plan: true,
        planVersion: true,
        payments: {
          orderBy: {
            createdAt: "desc",
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      skip: pagination.skip,
      take: pagination.limit,
    }),

    prisma.subscription.count({ where }),
  ]);

  return {
    subscriptions,
    pagination: {
      currentPage: pagination.page,
      pageSize: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

// =====================================================
// CREATE INSTITUTE PAYMENT ORDER
// =====================================================

async function createPaymentOrder({
  instituteId,
  planVersionId,
  idempotencyKey,
} = {}) {
  validateInstituteId(instituteId);

  if (!planVersionId) {
    throw createServiceError(
      400,
      "PLAN_VERSION_REQUIRED",
      "Plan version ID is required."
    );
  }

  const normalizedKey =
    typeof idempotencyKey === "string"
      ? idempotencyKey.trim()
      : "";

  if (normalizedKey.length < 16 || normalizedKey.length > 128) {
    throw createServiceError(
      400,
      "INVALID_IDEMPOTENCY_KEY",
      "Idempotency key must be between 16 and 128 characters."
    );
  }

  return paymentService.createOrder({
    planVersionId,
    instituteId,
    idempotencyKey: normalizedKey,
  });
}

// =====================================================
// GET INSTITUTE INVOICES
// =====================================================

async function getInvoices({
  instituteId,
  page = 1,
} = {}) {
  validateInstituteId(instituteId);

  const pagination = validatePagination(page, PAGE_SIZE);

  const where = {
    subscription: {
      is: {
        instituteId,
        userId: null,
      },
    },
  };

  const [invoices, total] = await prisma.$transaction([
    prisma.invoice.findMany({
      where,
      orderBy: {
        issuedAt: "desc",
      },
      skip: pagination.skip,
      take: pagination.limit,
      select: {
        id: true,
        invoiceNumber: true,
        status: true,
        currency: true,
        subtotal: true,
        gstRate: true,
        cgstAmount: true,
        sgstAmount: true,
        igstAmount: true,
        totalAmount: true,
        issuedAt: true,
        buyerName: true,
        buyerEmail: true,
      },
    }),

    prisma.invoice.count({ where }),
  ]);

  return {
    invoices,
    pagination: {
      currentPage: pagination.page,
      pageSize: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

// =====================================================
// GET INSTITUTE INVOICE BY ID
// =====================================================

async function getInvoiceById({
  instituteId,
  invoiceId,
} = {}) {
  validateInstituteId(instituteId);

  if (!invoiceId) {
    throw createServiceError(
      400,
      "INVOICE_ID_REQUIRED",
      "Invoice ID is required."
    );
  }

  return prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      subscription: {
        is: {
          instituteId,
          userId: null,
        },
      },
    },
    select: {
      id: true,
      invoiceNumber: true,
      status: true,
      currency: true,
      subtotal: true,
      gstRate: true,
      cgstAmount: true,
      sgstAmount: true,
      igstAmount: true,
      totalAmount: true,
      buyerName: true,
      buyerEmail: true,
      buyerGstin: true,
      placeOfSupply: true,
      issuedAt: true,
      createdAt: true,

      subscription: {
        select: {
          id: true,
          status: true,
          startsAt: true,
          endsAt: true,
          plan: {
            select: {
              code: true,
              name: true,
            },
          },
        },
      },

      payment: {
        select: {
          id: true,
          status: true,
          provider: true,
          providerPaymentId: true,
          paidAt: true,
        },
      },
    },
  });
}

module.exports = {
  getCurrentSubscription,
  getSubscriptionHistory,
  createPaymentOrder,
  getInvoices,
  getInvoiceById,
};
