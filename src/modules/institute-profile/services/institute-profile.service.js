
const { prisma } = require("../../../config/database");

const {
  saveInstituteLogo,
  deleteInstituteLogo: deleteLogoFile,
} = require("./institute-logo.storage");

// =====================================================
// INSTITUTE PROFILE SELECT
// =====================================================

const INSTITUTE_PROFILE_SELECT = {
  id: true,
  name: true,
  slug: true,
  code: true,
  email: true,
  phone: true,
  website: true,
  address: true,
  description: true,
  logoUrl: true,
  status: true,
  createdAt: true,
  updatedAt: true,
};

// =====================================================
// GET INSTITUTE PROFILE
// =====================================================

async function getInstituteProfile(instituteId) {
  return prisma.institute.findUnique({
    where: {
      id: instituteId,
    },
    select: INSTITUTE_PROFILE_SELECT,
  });
}

// =====================================================
// UPDATE INSTITUTE PROFILE
// =====================================================

async function updateInstituteProfile(instituteId, data) {
  return prisma.institute.update({
    where: {
      id: instituteId,
    },
    data,
    select: INSTITUTE_PROFILE_SELECT,
  });
}

// =====================================================
// UPLOAD / UPDATE INSTITUTE LOGO
// =====================================================

async function updateInstituteLogo(instituteId, file) {
  // Save the new logo in private storage first.
  const uploadedLogo = await saveInstituteLogo({ file });

  try {
    // Fetch current logo before replacing it.
    const existingInstitute = await prisma.institute.findUnique({
      where: {
        id: instituteId,
      },
      select: {
        logoUrl: true,
      },
    });

    if (!existingInstitute) {
      throw Object.assign(
        new Error("Institute profile not found."),
        {
          code: "P2025",
        }
      );
    }

    // Update database with the new storage key.
    const institute = await prisma.institute.update({
      where: {
        id: instituteId,
      },
      data: {
        logoUrl: uploadedLogo.storageKey,
      },
      select: INSTITUTE_PROFILE_SELECT,
    });

    // Delete the previous logo only after successful DB update.
    if (
      existingInstitute.logoUrl &&
      existingInstitute.logoUrl !== uploadedLogo.storageKey
    ) {
      try {
        await deleteLogoFile({
          storageKey: existingInstitute.logoUrl,
        });
      } catch (cleanupError) {
        // The new logo is already saved in the database.
        // Log cleanup failure for later reconciliation.
        console.error(
          "[INSTITUTE LOGO CLEANUP ERROR]",
          cleanupError
        );
      }
    }

    return institute;
  } catch (error) {
    // Database update failed: remove newly uploaded file.
    try {
      await deleteLogoFile({
        storageKey: uploadedLogo.storageKey,
      });
    } catch (cleanupError) {
      console.error(
        "[INSTITUTE LOGO ROLLBACK CLEANUP ERROR]",
        cleanupError
      );
    }

    throw error;
  }
}

// =====================================================
// DELETE INSTITUTE LOGO
// =====================================================

async function deleteInstituteLogo(instituteId) {
  // Read existing logo before removing its database reference.
  const existingInstitute = await prisma.institute.findUnique({
    where: {
      id: instituteId,
    },
    select: {
      logoUrl: true,
    },
  });

  if (!existingInstitute) {
    return null;
  }

  if (!existingInstitute.logoUrl) {
    return prisma.institute.findUnique({
      where: {
        id: instituteId,
      },
      select: INSTITUTE_PROFILE_SELECT,
    });
  }

  // Remove logo reference from database first.
  const institute = await prisma.institute.update({
    where: {
      id: instituteId,
    },
    data: {
      logoUrl: null,
    },
    select: INSTITUTE_PROFILE_SELECT,
  });

  // Delete the physical file after successful DB update.
  try {
    await deleteLogoFile({
      storageKey: existingInstitute.logoUrl,
    });
  } catch (cleanupError) {
    console.error(
      "[INSTITUTE LOGO DELETE CLEANUP ERROR]",
      cleanupError
    );
  }

  return institute;
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
  getInstituteProfile,
  updateInstituteProfile,
  updateInstituteLogo,
  deleteInstituteLogo,
};
