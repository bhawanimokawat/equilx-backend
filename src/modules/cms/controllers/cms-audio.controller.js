
const {
  uploadAudioToTestPart,
  deleteAudioFromTestPart,
  getAudioFromTestPart
} = require("../services/cms-audio.service");

async function uploadAudioToTestPartHandler(req, res, next) {
  try {
    const result = await uploadAudioToTestPart({
      partId: req.params.partId,
      file: req.file,
    });

    return res.status(201).json({
      success: true,
      message: "Listening audio uploaded successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteAudioFromTestPartHandler(req, res, next) {
  try {
    const result = await deleteAudioFromTestPart(req.params.partId);

    return res.status(200).json({
      success: true,
      message: "Listening audio deleted successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function getAudioFromTestPartHandler(req, res, next) {
  try {
    const result = await getAudioFromTestPart(req.params.partId);

    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    result.stream.on("error", (error) => {
      if (!res.headersSent) {
        return next(error);
      }

      res.destroy(error);
    });

    return result.stream.pipe(res);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  uploadAudioToTestPartHandler,
  deleteAudioFromTestPartHandler,
  getAudioFromTestPartHandler,
};
