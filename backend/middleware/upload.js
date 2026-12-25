const multer = require("multer");
const path = require("path");

// Keep safely under Vercel's 4.5 MB serverless request payload limit
const MAX_FILE_SIZE_MB = 4;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const ALLOWED_EXTENSIONS = /^\.(jpeg|jpg|png|webp|gif)$/i;
const ALLOWED_MIME_TYPES = /^image\/(jpeg|png|webp|gif)$/i;

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const isExtValid = ALLOWED_EXTENSIONS.test(ext);
  const isMimeValid = ALLOWED_MIME_TYPES.test(file.mimetype);

  if (isExtValid && isMimeValid) {
    return cb(null, true);
  }

  cb(
    new Error(
      "Invalid file type. Only JPG, PNG, WEBP, and GIF image files are allowed."
    )
  );
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter,
});

module.exports = {
  upload,
  MAX_FILE_SIZE_MB,
  MAX_FILE_SIZE_BYTES,
};
