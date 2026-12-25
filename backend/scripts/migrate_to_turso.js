const fs = require("fs");
const path = require("path");
const { createClient } = require("@libsql/client");
const env = require("../config/env");
const { initSchema } = require("./init_turso");
const dbPromise = require("../config/db");
const {
  isCloudinaryConfigured,
  uploadImageBuffer,
} = require("../config/cloudinary");

const LOCAL_DB_PATH = path.resolve(__dirname, "../database.sqlite");
const UPLOADS_DIR = path.resolve(__dirname, "../uploads");

function extractLocalFilename(imageUrl) {
  if (!imageUrl || typeof imageUrl !== "string") return null;
  const trimmed = imageUrl.trim();
  if (/^https?:\/\/localhost(?::\d+)?\/uploads\//i.test(trimmed)) {
    return path.basename(trimmed.split("?")[0]);
  }
  if (/^\/uploads\//i.test(trimmed)) {
    return path.basename(trimmed.split("?")[0]);
  }
  if (/^\/[^/]+$/.test(trimmed)) {
    return path.basename(trimmed);
  }
  return null;
}

async function migrateImage(imageUrl, folder) {
  if (!imageUrl) {
    return { url: null, publicId: null };
  }

  // Already a hosted remote URL (non-localhost)
  if (
    /^https?:\/\//i.test(imageUrl) &&
    !/^https?:\/\/localhost(?::\d+)?\//i.test(imageUrl)
  ) {
    return { url: imageUrl, publicId: null };
  }

  const filename = extractLocalFilename(imageUrl);
  if (!filename) {
    console.warn(`[migrate] Unrecognized image URL skipped: ${imageUrl}`);
    return { url: null, publicId: null };
  }

  const localPath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(localPath)) {
    console.warn(`[migrate] Local image file missing, skipped: ${localPath}`);
    return { url: null, publicId: null };
  }

  if (!isCloudinaryConfigured()) {
    console.warn(
      `[migrate] Cloudinary not configured; skipping upload for ${filename}`
    );
    return { url: null, publicId: null };
  }

  const buffer = fs.readFileSync(localPath);
  const uploaded = await uploadImageBuffer(buffer, folder);
  console.log(`[migrate] Uploaded ${filename} -> ${uploaded.url}`);
  return uploaded;
}

async function run() {
  if (!env.TURSO_DATABASE_URL || !env.TURSO_DATABASE_URL.startsWith("libsql://") && !env.TURSO_DATABASE_URL.startsWith("https://")) {
    throw new Error(
      "TURSO_DATABASE_URL must point to your remote Turso database (libsql://... or https://...)."
    );
  }

  if (!fs.existsSync(LOCAL_DB_PATH)) {
    throw new Error(`Local SQLite file not found at ${LOCAL_DB_PATH}`);
  }

  const sourceClient = createClient({
    url: `file:${LOCAL_DB_PATH.replace(/\\/g, "/")}`,
  });

  const targetDb = await dbPromise;
  await initSchema(targetDb);

  const usersRes = await sourceClient.execute("SELECT * FROM users ORDER BY id ASC");
  const artisansRes = await sourceClient.execute("SELECT * FROM artisans ORDER BY id ASC");
  const productsRes = await sourceClient.execute("SELECT * FROM products ORDER BY id ASC");

  console.log(
    `Found ${usersRes.rows.length} users, ${artisansRes.rows.length} artisans, ${productsRes.rows.length} products in local SQLite.`
  );

  for (const row of usersRes.rows) {
    const u = { ...row };
    await targetDb.run(
      `INSERT OR IGNORE INTO users (id, email, password, name, role, auth_provider)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        Number(u.id),
        u.email ? String(u.email).trim().toLowerCase() : null,
        u.password ?? null,
        u.name ?? null,
        u.role ?? "artisan",
        u.auth_provider ?? (u.password ? "local" : "google"),
      ]
    );
  }

  for (const row of artisansRes.rows) {
    const a = { ...row };
    const existing = await targetDb.get("SELECT id, image_url FROM artisans WHERE id = ?", [
      Number(a.id),
    ]);
    if (existing) {
      console.log(`[migrate] Artisan ID ${a.id} already exists in Turso, skipping.`);
      continue;
    }

    const media = await migrateImage(a.image_url, "craftconnect/avatars");
    await targetDb.run(
      `INSERT INTO artisans (id, user_id, name, village, craft_type, years_experience, contact_number, email, image_url, image_public_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(a.id),
        a.user_id !== null && a.user_id !== undefined ? Number(a.user_id) : null,
        a.name,
        a.village ?? null,
        a.craft_type ?? null,
        a.years_experience !== null && a.years_experience !== undefined
          ? Number(a.years_experience)
          : null,
        a.contact_number ?? null,
        a.email ?? null,
        media.url,
        media.publicId,
      ]
    );
  }

  for (const row of productsRes.rows) {
    const p = { ...row };
    const existing = await targetDb.get("SELECT id FROM products WHERE id = ?", [
      Number(p.id),
    ]);
    if (existing) {
      console.log(`[migrate] Product ID ${p.id} already exists in Turso, skipping.`);
      continue;
    }

    const media = await migrateImage(p.image_url, "craftconnect/products");
    await targetDb.run(
      `INSERT INTO products (id, artisan_id, name, description, category, material, color, size, price, image_url, image_public_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(p.id),
        p.artisan_id !== null && p.artisan_id !== undefined
          ? Number(p.artisan_id)
          : null,
        p.name ?? null,
        p.description ?? null,
        p.category ?? null,
        p.material ?? null,
        p.color ?? null,
        p.size ?? null,
        p.price !== null && p.price !== undefined ? Number(p.price) : 0,
        media.url,
        media.publicId,
      ]
    );
  }

  // Keep AUTOINCREMENT sequence in sync with migrated IDs
  for (const table of ["users", "artisans", "products"]) {
    const maxRow = await targetDb.get(`SELECT MAX(id) AS maxId FROM ${table}`);
    if (maxRow && maxRow.maxId !== null && maxRow.maxId !== undefined) {
      const seqRow = await targetDb.get(
        "SELECT name FROM sqlite_sequence WHERE name = ?",
        [table]
      );
      if (seqRow) {
        await targetDb.run("UPDATE sqlite_sequence SET seq = ? WHERE name = ?", [
          Number(maxRow.maxId),
          table,
        ]);
      } else {
        await targetDb.run(
          "INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)",
          [table, Number(maxRow.maxId)]
        );
      }
    }
  }

  console.log("Migration to Turso completed successfully.");
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
  });
