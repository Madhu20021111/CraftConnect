// server.js
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const env = require("./config/env");
const dbPromise = require("./config/db");
const { isCloudinaryConfigured } = require("./config/cloudinary");
const { MAX_FILE_SIZE_MB } = require("./middleware/upload");

const app = express();

// CORS configured from FRONTEND_URL (supports comma-separated origins)
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser / server-to-server requests with no Origin header
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, "");
      if (env.ALLOWED_ORIGINS.includes(normalized)) {
        return callback(null, true);
      }
      const corsError = new Error(`Origin ${origin} is not allowed by CORS.`);
      corsError.statusCode = 403;
      return callback(corsError);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-internal-auth-secret"],
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// Root & Health Check Endpoints
app.get("/", (req, res) => {
  res.json({
    service: "CraftConnect API",
    status: "running",
    health: "/api/health",
  });
});

app.get("/api/health", async (req, res) => {
  try {
    const db = await dbPromise;
    await db.get("SELECT 1 AS ok");
    res.json({
      status: "ok",
      database: "connected",
      cloudinaryConfigured: isCloudinaryConfigured(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Health Check Error:", err);
    res.status(503).json({
      status: "error",
      database: "disconnected",
      cloudinaryConfigured: isCloudinaryConfigured(),
    });
  }
});

// Routes
const productRoutes = require("./routes/products");
const artisanRoutes = require("./routes/artisans");
const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");

app.use("/api/products", productRoutes);
app.use("/api/artisans", artisanRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ error: "API route not found." });
});

// Global Error Handler (handles Multer errors, CORS errors, etc.)
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        error: `File too large. Maximum allowed size is ${MAX_FILE_SIZE_MB}MB.`,
      });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }

  if (err) {
    const statusCode = err.statusCode || 400;
    const message =
      statusCode >= 500 && env.IS_PROD
        ? "An unexpected server error occurred."
        : err.message || "An unexpected error occurred.";
    return res.status(statusCode).json({ error: message });
  }

  next();
});

// Only bind a port when executed directly (local dev); Vercel imports the exported app
if (require.main === module) {
  app.listen(env.PORT, () =>
    console.log(`Server running on port ${env.PORT}`)
  );
}

module.exports = app;
