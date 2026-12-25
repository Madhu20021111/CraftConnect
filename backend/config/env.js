const dotenv = require("dotenv");

dotenv.config();

const IS_PROD =
  process.env.NODE_ENV === "production" || process.env.VERCEL === "1";

const rawTursoUrl = (process.env.TURSO_DATABASE_URL || "").trim();
const rawTursoToken = (process.env.TURSO_AUTH_TOKEN || "").trim();
const rawJwtSecret = (process.env.JWT_SECRET || "").trim();

if (IS_PROD && !rawJwtSecret) {
  throw new Error(
    "Missing required environment variable JWT_SECRET in production."
  );
}

if (IS_PROD && !rawTursoUrl) {
  throw new Error(
    "Missing required environment variable TURSO_DATABASE_URL in production."
  );
}

if (
  rawTursoUrl &&
  (rawTursoUrl.startsWith("libsql://") || rawTursoUrl.startsWith("https://")) &&
  !rawTursoToken
) {
  throw new Error(
    "Missing required environment variable TURSO_AUTH_TOKEN for remote Turso database."
  );
}

if (!IS_PROD && !rawJwtSecret) {
  console.warn(
    "[config/env] JWT_SECRET is not set. Using a temporary development-only secret."
  );
}

const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

if (!IS_PROD && !allowedOrigins.includes("http://localhost:3000")) {
  allowedOrigins.push("http://localhost:3000");
}

module.exports = {
  IS_PROD,
  PORT: Number(process.env.PORT) || 5000,
  TURSO_DATABASE_URL: rawTursoUrl,
  TURSO_AUTH_TOKEN: rawTursoToken,
  JWT_SECRET: rawJwtSecret || "dev_only_local_secret_change_in_production",
  INTERNAL_AUTH_SECRET: (process.env.INTERNAL_AUTH_SECRET || "").trim(),
  ADMIN_EMAIL: (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
  ALLOWED_ORIGINS: allowedOrigins,
  CLOUDINARY_CLOUD_NAME: (process.env.CLOUDINARY_CLOUD_NAME || "").trim(),
  CLOUDINARY_API_KEY: (process.env.CLOUDINARY_API_KEY || "").trim(),
  CLOUDINARY_API_SECRET: (process.env.CLOUDINARY_API_SECRET || "").trim(),
};
