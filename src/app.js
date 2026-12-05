const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const env = require("./config/env");

// Auth and user modules
const authRoutes = require("./modules/auth/routes/auth.routes");
const userRoutes = require("./modules/users/routes/user.routes");
const organizationRoutes = require("./modules/organizations/routes/organization.routes");
const membershipRoutes = require("./modules/memberships/routes/membership.routes");
const studentInvitationAcceptanceRoutes = require("./modules/memberships/routes/student-invitation-acceptance.routes");
const trainerInvitationAcceptanceRoutes = require("./modules/memberships/routes/trainer-invitation-acceptance.routes");

// Documentation
const docsRoutes = require("./routes/docs.routes");

// CRM and CMS
const crmRoutes = require("./modules/crm/routes/crm.routes");
const cmsRoutes = require("./modules/cms/routes/cms.routes");

// IELTS modules
const attemptRoutes = require("./modules/attempts/routes/attempt.routes");
const mockRoutes = require("./modules/mock/routes/mock.routes");
const practiceRoutes = require("./modules/practice/routes/practice.routes");
const resultRoutes = require("./modules/results/routes/result.routes");

// Marketing
const marketingRoutes = require("./modules/marketing/routes/marketing.routes");

// Payments and subscriptions
const paymentRoutes = require("./modules/payments/routes/payment.routes");
const paymentController = require("./modules/payments/controllers/payment.controller");
const subscriptionRoutes = require("./modules/subscriptions/routes/subscription.routes");
const planRoutes = require("./modules/plans/routes/plan.routes");
const invoiceRoutes = require("./modules/invoices/routes/invoice.routes");

// Institute modules
const assignmentRoutes = require("./modules/assignments/routes/assignment.routes");
const batchRoutes = require("./modules/batches/routes/batch.routes");
const chatRoutes = require("./modules/chat/routes/chat.routes");
const instituteProfileRoutes = require("./modules/institute-profile/routes/institute-profile.routes")

// Support chat
const supportChatRoutes = require("./modules/support-chat/routes/support-chat.routes");

// Learning modules
const writingRoutes = require("./modules/writing/routes/writing.routes");
const speakingRoutes = require("./modules/speaking/routes/speaking.routes");
const studyMaterialRoutes = require("./modules/materials/routes/material.routes");


//ai
const aiAdminRoutes = require("./modules/admin/ai/routes/ai-admin.routes");

// institute-billing
const instituteBillingRoutes = require("./modules/institute-billing/routes/institute-billing.routes")

// Middleware
const {
  apiLimiter,
} = require("./middleware/rate-limit.middleware");

const {
  notFoundHandler,
  errorHandler,
} = require("./middleware/error.middleware");

// Express app
const app = express();

app.disable("x-powered-by");

// Security
app.use(helmet());

// CORS
const allowedOrigins = env.FRONTEND_URL
  .split(",")
  .map((url) => url.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(
        new Error("Origin not allowed by CORS")
      );
    },
    credentials: true,
  })
);

// API rate limiting
app.use("/api", apiLimiter);

// Razorpay webhook
app.post(
  "/api/v1/payments/webhook",
  express.raw({
    type: "application/json",
    limit: "100kb",
  }),
  paymentController.handleWebhook
);

// Request body parsing
app.use(
  express.json({
    limit: "100kb",
  })
);

app.use(
  express.urlencoded({
    extended: false,
    limit: "20kb",
  })
);

app.use(cookieParser());

// Health check
app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Equilx IELTS API is running",
  });
});

// Documentation
app.use("/api/v1/docs", docsRoutes);

// Authentication and users
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/organizations", organizationRoutes);
app.use("/api/v1/institutes", membershipRoutes);

app.use( "/api/v1/trainer-invitations",trainerInvitationAcceptanceRoutes);

app.use("/api/v1/student-invitations", studentInvitationAcceptanceRoutes);

// CRM and CMS
app.use(
  "/api/v1/institutes/:instituteId/crm",
  crmRoutes
);

app.use("/api/v1/cms", cmsRoutes);

// IELTS attempts, mocks, practice and results
app.use("/api/v1/attempts", attemptRoutes);
app.use("/api/v1/mock", mockRoutes);
app.use("/api/v1/practice", practiceRoutes);
app.use("/api/v1/results", resultRoutes);

// Marketing
app.use("/api/v1/marketing", marketingRoutes);

// Payments and subscriptions
app.use("/api/v1/payments", paymentRoutes);
app.use("/api/v1/subscriptions", subscriptionRoutes);
app.use("/api/v1/plans", planRoutes);
app.use("/api/v1/invoices", invoiceRoutes);

// Support chat
app.use("/api/v1/support-chat", supportChatRoutes);

// Institute routes
app.use("/api/v1", assignmentRoutes);
app.use("/api/v1", batchRoutes);
app.use("/api/v1", chatRoutes);


// Learning modules
app.use("/api/v1/writing", writingRoutes);
app.use("/api/v1/speaking", speakingRoutes);
app.use("/api/v1/materials", studyMaterialRoutes);



//ai

app.use("/api/v1/admin/ai", aiAdminRoutes);

// institute-billing 
app.use(  "/api/v1/institutes/:instituteId/billing",instituteBillingRoutes);


// institue-profile
app.use("/api/v1/institute-profile", instituteProfileRoutes);

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;