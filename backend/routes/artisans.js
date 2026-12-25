// routes/artisans.js
const express = require("express");
const router = express.Router();
const {
  getArtisans,
  getArtisanById,
  getMyProfile,
  addArtisan,
  updateArtisan,
  uploadProfileImage,
} = require("../controllers/artisanController");
const { authMiddleware, requireAdmin } = require("../middleware/auth");
const { upload } = require("../middleware/upload");

router.get("/my-profile", authMiddleware, getMyProfile);
router.get("/", getArtisans);
router.get("/:id", getArtisanById);
router.post("/", authMiddleware, requireAdmin, addArtisan);
router.put("/:id", authMiddleware, updateArtisan);
router.post(
  "/:id/upload",
  authMiddleware,
  upload.single("profileImage"),
  uploadProfileImage
);

module.exports = router;
