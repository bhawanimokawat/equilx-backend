
function requireInstituteAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: {
        code: "AUTHENTICATION_REQUIRED",
        message: "Please log in to continue.",
      },
    });
  }

  const adminMemberships = (req.user.memberships || []).filter(
    (membership) =>
      membership.role === "INSTITUTE_ADMIN" &&
      membership.status === "ACTIVE"
  );

  if (adminMemberships.length === 0) {
    return res.status(403).json({
      success: false,
      error: {
        code: "INSTITUTE_ADMIN_REQUIRED",
        message: "Only an active Institute Admin can perform this action.",
      },
    });
  }

  if (adminMemberships.length > 1) {
    return res.status(403).json({
      success: false,
      error: {
        code: "MULTIPLE_INSTITUTE_MEMBERSHIPS",
        message:
          "You have multiple institute admin memberships. Institute selection is required.",
      },
    });
  }

  const membership = adminMemberships[0];

  if (membership.institute?.status !== "ACTIVE") {
    return res.status(403).json({
      success: false,
      error: {
        code: "INSTITUTE_UNAVAILABLE",
        message: "This institute is currently unavailable.",
      },
    });
  }

  // Resolve institute from authenticated membership.
  // Never trust an institute ID supplied by the client.
  req.instituteId = membership.instituteId;

  return next();
}

module.exports = {
  requireInstituteAdmin,
};
