const express = require("express");

const { requireAuth } = require("../../../middleware/auth.middleware");

const {
  requireInstituteAdminOnly,
} = require("../../memberships/middleware/membership.middleware");

const billingController = require("../controllers/institute-billing.controller");


const router = express.Router({ mergeParams: true });

// All institute billing routes require authentication.
router.use(requireAuth);

// Every billing route must verify active Institute Admin membership.
router.use(requireInstituteAdminOnly);

// Current subscription
router.get(
  "/subscription",
  billingController.getCurrentSubscription
);

// Subscription history
router.get(
  "/subscription/history",
  billingController.getSubscriptionHistory
);

// Create Razorpay payment order
router.post(
  "/payments/orders",
  billingController.createPaymentOrder
);

// Invoice list
router.get(
  "/invoices",
  billingController.getInvoices
);

// Invoice PDF download - keep before dynamic invoice ID route.
router.get(
  "/invoices/:invoiceId/download",
  billingController.downloadInvoice
);

// Invoice details
router.get(
  "/invoices/:invoiceId",
  billingController.getInvoiceById
);

module.exports = router;
