
const { prisma } = require("../../../config/database");

const {
  saveAudio,
  deleteAudio,
  createAudioReadStream
} = require("../storage/audio.storage");

 

async function uploadAudioToTestPart({ partId, file }) {
  const part = await prisma.testPart.findUnique({
    where: { id: partId },
    select: {
      id: true,
      audioAssetKey: true,
      testModule: {
        select: {
          section: true,
          testVersion: {
            select: {
              status: true,
            },
          },
        },
      },
    },
  });

  if (!part) {
    const error = new Error("The requested test part was not found.");
    error.code = "TEST_PART_NOT_FOUND";
    throw error;
  }

  if (part.testModule.section !== "LISTENING") {
    const error = new Error(
      "Audio can only be uploaded to Listening test parts."
    );
    error.code = "AUDIO_LISTENING_ONLY";
    throw error;
  }

  if (part.testModule.testVersion.status !== "DRAFT") {
    const error = new Error(
      "Audio can only be changed in draft test versions."
    );
    error.code = "TEST_VERSION_NOT_DRAFT";
    throw error;
  }

  const storedFile = await saveAudio({ file });

  try {
    await prisma.testPart.update({
      where: { id: partId },
      data: {
        audioAssetKey: storedFile.storageKey,
      },
    });
  } catch (error) {
    await deleteAudio({
      storageKey: storedFile.storageKey,
    }).catch(() => {});

    throw error;
  }

  if (part.audioAssetKey) {
    await deleteAudio({
      storageKey: part.audioAssetKey,
    }).catch((error) => {
      console.error("[CMS AUDIO] Old audio cleanup failed:", error);
    });
  }

  return {
    partId,
    storageKey: storedFile.storageKey,
    mimeType: storedFile.mimeType,
    fileSizeBytes: storedFile.fileSizeBytes,
  };
}

async function deleteAudioFromTestPart(partId) {
  const part = await prisma.testPart.findUnique({
    where: { id: partId },
    select: {
      id: true,
      audioAssetKey: true,
      testModule: {
        select: {
          section: true,
          testVersion: {
            select: {
              status: true,
            },
          },
        },
      },
    },
  });

  if (!part) {
    const error = new Error("The requested test part was not found.");
    error.code = "TEST_PART_NOT_FOUND";
    throw error;
  }

  if (part.testModule.section !== "LISTENING") {
    const error = new Error(
      "Audio can only be deleted from Listening test parts."
    );
    error.code = "AUDIO_LISTENING_ONLY";
    throw error;
  }

  if (part.testModule.testVersion.status !== "DRAFT") {
    const error = new Error(
      "Audio can only be changed in draft test versions."
    );
    error.code = "TEST_VERSION_NOT_DRAFT";
    throw error;
  }

  if (!part.audioAssetKey) {
    const error = new Error("No audio file is attached to this test part.");
    error.code = "AUDIO_NOT_FOUND";
    throw error;
  }

  await prisma.testPart.update({
    where: { id: partId },
    data: {
      audioAssetKey: null,
    },
  });

  await deleteAudio({
    storageKey: part.audioAssetKey,
  });

  return {
    partId,
    deleted: true,
  };
}

async function getAudioFromTestPart(partId) {
  const part = await prisma.testPart.findUnique({
    where: { id: partId },
    select: {
      id: true,
      audioAssetKey: true,
      testModule: {
        select: {
          section: true,
        },
      },
    },
  });

  if (!part) {
    const error = new Error("The requested test part was not found.");
    error.code = "TEST_PART_NOT_FOUND";
    throw error;
  }

  if (part.testModule.section !== "LISTENING") {
    const error = new Error(
      "Audio is only available for Listening test parts."
    );
    error.code = "AUDIO_LISTENING_ONLY";
    throw error;
  }

  if (!part.audioAssetKey) {
    const error = new Error("No audio file is attached to this test part.");
    error.code = "AUDIO_NOT_FOUND";
    throw error;
  }

  const stream = await createAudioReadStream({
    storageKey: part.audioAssetKey,
  });

  return {
    partId: part.id,
    storageKey: part.audioAssetKey,
    stream,
  };
}

module.exports = {
  uploadAudioToTestPart,
  deleteAudioFromTestPart,
  getAudioFromTestPart,
};
