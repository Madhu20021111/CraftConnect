// routes/products.js
const express = require("express");
const router = express.Router();
const {
  getProducts,
  addProduct,
  getProductsByArtisan,
  getMyArtworks,
  updateProduct,
  deleteProduct,
  getProductById,
} = require("../controllers/productController");
const authMiddleware = require("../middleware/auth");
const { upload } = require("../middleware/upload");

router.get("/", getProducts);
router.post("/", authMiddleware, upload.single("image"), addProduct);
router.get("/my-artworks", authMiddleware, getMyArtworks);
router.get("/artisan/:artisanId", getProductsByArtisan);
router.get("/:id", getProductById);
router.put("/:id", authMiddleware, upload.single("image"), updateProduct);
router.delete("/:id", authMiddleware, deleteProduct);

module.exports = router;
