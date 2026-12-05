
const path = require("node:path");
const { prisma } = require("../../../config/database");

const {
  saveMaterialPdf,
  deleteMaterialPdf,
  createMaterialPdfReadStream,
} = require("../storage/material.storage");

// =====================================================
// SERVICE ERROR
// =====================================================

class MaterialServiceError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.name = "MaterialServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function throwError(statusCode, code, message) {
  throw new MaterialServiceError(statusCode, code, message);
}

// =====================================================
// COMMON HELPERS
// =====================================================

function sanitizeFileName(fileName) {
  const normalized = String(fileName || "material.pdf")
    .replace(/\\/g, "/");

  const baseName = path.posix.basename(normalized);

  return (
    baseName
      .replace(/[\r\n"]/g, "")
      .trim()
      .slice(0, 200) || "material.pdf"
  );
}

function materialOrder(sort) {
  if (sort === "oldest") return { createdAt: "asc" };
  if (sort === "title") return { title: "asc" };

  return { createdAt: "desc" };
}

function isSuperAdmin(user) {
  return user?.platformRole === "SUPER_ADMIN";
}

// =====================================================
// MEMBERSHIP HELPERS
// =====================================================

function getActiveMemberships(user) {
  return (user?.memberships || []).filter(
    (membership) =>
      membership.status === "ACTIVE" &&
      membership.instituteId &&
      membership.institute?.status === "ACTIVE"
  );
}

function getMembershipsByRole(user, roles) {
  return getActiveMemberships(user).filter(
    (membership) => roles.includes(membership.role)
  );
}

function resolveSingleInstitute(user, roles) {
  const memberships = getMembershipsByRole(user, roles);

  if (memberships.length === 0) {
    throwError(
      403,
      "INSTITUTE_MEMBERSHIP_REQUIRED",
      "You need an active institute membership to perform this action."
    );
  }

  if (memberships.length > 1) {
    throwError(
      409,
      "INSTITUTE_SELECTION_REQUIRED",
      "You have multiple active institute memberships. Select an institute before continuing."
    );
  }

  return memberships[0];
}

// =====================================================
// MATERIAL MANAGEMENT PERMISSIONS
// =====================================================

function ensureCanManageMaterial(user, material) {
  if (isSuperAdmin(user)) return;

  if (!material.instituteId) {
    throwError(
      403,
      "MATERIAL_ACCESS_DENIED",
      "You cannot manage global materials."
    );
  }

  const membership = getMembershipsByRole(user, [
    "INSTITUTE_ADMIN",
    "TRAINER",
  ]).find(
    (item) => item.instituteId === material.instituteId
  );

  if (!membership) {
    throwError(
      403,
      "MATERIAL_ACCESS_DENIED",
      "You do not have permission to manage materials for this institute."
    );
  }

  if (membership.role === "INSTITUTE_ADMIN") return;

  if (
    membership.role === "TRAINER" &&
    material.createdByUserId === user.id
  ) {
    return;
  }

  throwError(
    403,
    "MATERIAL_ACCESS_DENIED",
    "You can only manage materials created by you."
  );
}

// =====================================================
// MATERIAL LOOKUP
// =====================================================

async function findMaterialById(id) {
  const material = await prisma.studyMaterial.findUnique({
    where: { id },
  });

  if (!material) {
    throwError(
      404,
      "MATERIAL_NOT_FOUND",
      "Material not found."
    );
  }

  return material;
}

// =====================================================
// STUDENT MATERIAL VISIBILITY
// =====================================================

/**
 * GLOBAL MATERIAL:
 *   instituteId = null
 *   Uploaded by Super Admin.
 *   Visible to all students.
 *
 * INSTITUTE MATERIAL:
 *   instituteId = institute UUID.
 *   Uploaded by Institute Admin or Trainer.
 *   Visible only to active students of that institute.
 *
 * Individual students:
 *   Global materials only.
 *
 * Institute students:
 *   Global + their active institute materials.
 */

function studentMaterialVisibilityWhere(user) {
  if (!user) {
    throwError(
      401,
      "AUTHENTICATION_REQUIRED",
      "Please log in to continue."
    );
  }

  // Super Admin can access all published materials.
  if (isSuperAdmin(user)) {
    return {};
  }

  // Only active INSTITUTE_STUDENT memberships grant
  // access to institute-specific student materials.
  const instituteIds = [
    ...new Set(
      getMembershipsByRole(user, [
        "INSTITUTE_STUDENT",
      ]).map((membership) => membership.instituteId)
    ),
  ];

  return {
    OR: [
      // Global materials.
      { instituteId: null },

      // Materials belonging to the student's institutes.
      ...(instituteIds.length > 0
        ? [
            {
              instituteId: {
                in: instituteIds,
              },
            },
          ]
        : []),
    ],
  };
}

// =====================================================
// PRISMA FILTER HELPER
// =====================================================

function combineFilters(...filters) {
  const validFilters = filters.filter(
    (filter) =>
      filter &&
      typeof filter === "object" &&
      Object.keys(filter).length > 0
  );

  if (validFilters.length === 0) return {};
  if (validFilters.length === 1) return validFilters[0];

  return {
    AND: validFilters,
  };
}

// =====================================================
// STUDENT MATERIAL FILTER
// =====================================================

function materialFilter(query, user) {
  const filters = [
    { status: "PUBLISHED" },
    studentMaterialVisibilityWhere(user),
  ];

  if (query.category && query.category !== "All") {
    filters.push({ category: query.category });
  }

  if (query.type && query.type !== "All") {
    filters.push({ type: query.type });
  }

  if (query.level && query.level !== "All") {
    filters.push({ level: query.level });
  }

  if (query.search?.trim()) {
    const search = query.search.trim();

    filters.push({
      OR: [
        {
          title: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          description: {
            contains: search,
            mode: "insensitive",
          },
        },
      ],
    });
  }

  return combineFilters(...filters);
}

// =====================================================
// ADMIN CMS FILTER
// =====================================================

function adminMaterialFilter(query, user) {
  const filters = [];

  if (!isSuperAdmin(user)) {
    const membership = resolveSingleInstitute(user, [
      "INSTITUTE_ADMIN",
      "TRAINER",
    ]);

    filters.push({
      instituteId: membership.instituteId,
    });

    // Trainers see only their own uploaded materials.
    if (membership.role === "TRAINER") {
      filters.push({
        createdByUserId: user.id,
      });
    }
  }

  if (query.status && query.status !== "ALL") {
    filters.push({ status: query.status });
  }

  if (query.category && query.category !== "All") {
    filters.push({ category: query.category });
  }

  if (query.type && query.type !== "All") {
    filters.push({ type: query.type });
  }

  if (query.level && query.level !== "All") {
    filters.push({ level: query.level });
  }

  if (query.search?.trim()) {
    const search = query.search.trim();

    filters.push({
      OR: [
        {
          title: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          description: {
            contains: search,
            mode: "insensitive",
          },
        },
      ],
    });
  }

  return combineFilters(...filters);
}

// =====================================================
// STUDENT: LIST PUBLISHED MATERIALS
// =====================================================

async function listMaterials(query, user) {
  const where = materialFilter(query, user);

  const [materials, total] = await prisma.$transaction([
    prisma.studyMaterial.findMany({
      where,
      orderBy: materialOrder(query.sort),
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),

    prisma.studyMaterial.count({ where }),
  ]);

  return {
    materials,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

// =====================================================
// STUDENT: MATERIAL DETAILS
// =====================================================

async function getMaterial(id, user) {
  const where = combineFilters(
    {
      id,
      status: "PUBLISHED",
    },
    studentMaterialVisibilityWhere(user)
  );

  const material = await prisma.studyMaterial.findFirst({
    where,
  });

  if (!material) {
    throwError(
      404,
      "MATERIAL_NOT_FOUND",
      "Material not found."
    );
  }

  return material;
}

// =====================================================
// ADMIN: LIST MATERIALS
// =====================================================

async function listAdminMaterials(query, user) {
  const where = adminMaterialFilter(query, user);

  const [materials, total] = await prisma.$transaction([
    prisma.studyMaterial.findMany({
      where,
      orderBy: materialOrder(query.sort),
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),

    prisma.studyMaterial.count({ where }),
  ]);

  return {
    materials,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

// =====================================================
// CREATE MATERIAL
// =====================================================

async function createMaterial(data, user) {
  let instituteId = null;

  // Super Admin creates global materials.
  if (!isSuperAdmin(user)) {
    const membership = resolveSingleInstitute(user, [
      "INSTITUTE_ADMIN",
      "TRAINER",
    ]);

    instituteId = membership.instituteId;
  }

  // Never accept ownership or institute scope from request data.
  const {
    instituteId: ignoredInstituteId,
    createdByUserId: ignoredCreatorId,
    ...safeData
  } = data;

  return prisma.studyMaterial.create({
    data: {
      ...safeData,
      instituteId,
      createdByUserId: user.id,
    },
  });
}

// =====================================================
// UPDATE MATERIAL
// =====================================================

async function updateMaterial(id, data, user) {
  const existing = await findMaterialById(id);

  ensureCanManageMaterial(user, existing);

  const {
    instituteId: ignoredInstituteId,
    createdByUserId: ignoredCreatorId,
    ...safeData
  } = data;

  return prisma.studyMaterial.update({
    where: { id },
    data: safeData,
  });
}

// =====================================================
// UPLOAD / REPLACE PDF
// =====================================================

async function uploadMaterialPdf(id, file, user) {
  if (!file) {
    throwError(
      400,
      "PDF_REQUIRED",
      "Please select a PDF file."
    );
  }

  const existing = await findMaterialById(id);

  ensureCanManageMaterial(user, existing);

  let uploadedFile = null;

  try {
    uploadedFile = await saveMaterialPdf({ file });

    const material = await prisma.studyMaterial.update({
      where: { id },
      data: {
        fileKey: uploadedFile.storageKey,
        fileName: sanitizeFileName(file.originalname),
        fileMimeType: uploadedFile.mimeType,
        fileSizeBytes: uploadedFile.fileSizeBytes,
        fileUploadedAt: new Date(),
      },
    });

    if (existing.fileKey) {
      try {
        await deleteMaterialPdf({
          storageKey: existing.fileKey,
        });
      } catch (cleanupError) {
        console.error(
          "Old material PDF cleanup failed:",
          cleanupError.message
        );
      }
    }

    return material;
  } catch (error) {
    if (uploadedFile?.storageKey) {
      try {
        await deleteMaterialPdf({
          storageKey: uploadedFile.storageKey,
        });
      } catch (cleanupError) {
        console.error(
          "New material PDF cleanup failed:",
          cleanupError.message
        );
      }
    }

    throw error;
  }
}

// =====================================================
// PUBLISH MATERIAL
// =====================================================

async function publishMaterial(id, user) {
  const existing = await findMaterialById(id);

  ensureCanManageMaterial(user, existing);

  if (
    !existing.content &&
    !existing.resourceUrl &&
    !existing.fileKey
  ) {
    throwError(
      400,
      "CONTENT_REQUIRED",
      "Add content, a resource URL, or a PDF before publishing."
    );
  }

  return prisma.studyMaterial.update({
    where: { id },
    data: {
      status: "PUBLISHED",
      publishedAt: existing.publishedAt || new Date(),
    },
  });
}

// =====================================================
// ARCHIVE MATERIAL
// =====================================================

async function archiveMaterial(id, user) {
  const existing = await findMaterialById(id);

  ensureCanManageMaterial(user, existing);

  return prisma.studyMaterial.update({
    where: { id },
    data: {
      status: "ARCHIVED",
    },
  });
}

// =====================================================
// STUDENT: PDF PREVIEW / DOWNLOAD
// =====================================================

async function getMaterialPdf(id, disposition, user) {
  const where = combineFilters(
    {
      id,
      status: "PUBLISHED",
    },
    studentMaterialVisibilityWhere(user)
  );

  const material = await prisma.studyMaterial.findFirst({
    where,
    select: {
      id: true,
      instituteId: true,
      fileKey: true,
      fileName: true,
      fileSizeBytes: true,
      allowDownload: true,
    },
  });

  if (!material || !material.fileKey) {
    throwError(
      404,
      "PDF_NOT_FOUND",
      "PDF file not found."
    );
  }

  if (
    disposition === "attachment" &&
    !material.allowDownload
  ) {
    throwError(
      403,
      "DOWNLOAD_NOT_ALLOWED",
      "Downloading this PDF is not allowed."
    );
  }

  const stream = await createMaterialPdfReadStream({
    storageKey: material.fileKey,
  });

  return {
    material,
    stream,
    disposition,
  };
}

// =====================================================
// STUDENT: LIST BOOKMARKS
// =====================================================

async function listBookmarks(userId, user) {
  const materialWhere = combineFilters(
    { status: "PUBLISHED" },
    studentMaterialVisibilityWhere(user)
  );

  const bookmarks = await prisma.studyMaterialBookmark.findMany({
    where: {
      userId,
      material: {
        is: materialWhere,
      },
    },
    include: {
      material: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return bookmarks.map(
    (bookmark) => bookmark.material
  );
}

// =====================================================
// STUDENT: ADD BOOKMARK
// =====================================================

async function addBookmark(materialId, userId, user) {
  const where = combineFilters(
    {
      id: materialId,
      status: "PUBLISHED",
    },
    studentMaterialVisibilityWhere(user)
  );

  const material = await prisma.studyMaterial.findFirst({
    where,
    select: {
      id: true,
    },
  });

  if (!material) {
    throwError(
      404,
      "MATERIAL_NOT_FOUND",
      "Material not found."
    );
  }

  return prisma.studyMaterialBookmark.upsert({
    where: {
      userId_materialId: {
        userId,
        materialId,
      },
    },
    create: {
      userId,
      materialId,
    },
    update: {},
  });
}

// =====================================================
// STUDENT: REMOVE BOOKMARK
// =====================================================

async function removeBookmark(materialId, userId) {
  return prisma.studyMaterialBookmark.deleteMany({
    where: {
      userId,
      materialId,
    },
  });
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
  MaterialServiceError,

  listMaterials,
  listAdminMaterials,
  getMaterial,

  createMaterial,
  updateMaterial,
  uploadMaterialPdf,

  publishMaterial,
  archiveMaterial,

  getMaterialPdf,

  listBookmarks,
  addBookmark,
  removeBookmark,
};
