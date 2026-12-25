const bcrypt = require("bcryptjs");
const dbPromise = require("./config/db");
const env = require("./config/env");

async function restoreAdmin() {
  const adminEmail = env.ADMIN_EMAIL;
  const adminPassword = (process.env.ADMIN_PASSWORD || "").trim();
  const adminName = (process.env.ADMIN_NAME || "CraftConnect Admin").trim();

  if (!adminEmail) {
    throw new Error("Please set ADMIN_EMAIL in your environment before running restore_admin.js.");
  }

  if (!adminPassword || adminPassword.length < 8) {
    throw new Error(
      "Please set ADMIN_PASSWORD (at least 8 characters) in your environment before running restore_admin.js."
    );
  }

  const db = await dbPromise;
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(adminPassword, salt);

  const existingUser = await db.get(
    "SELECT id FROM users WHERE LOWER(email) = LOWER(?)",
    [adminEmail]
  );

  let userId;
  if (existingUser) {
    await db.run(
      "UPDATE users SET password = ?, role = 'admin', name = ?, auth_provider = 'local' WHERE id = ?",
      [hashedPassword, adminName, existingUser.id]
    );
    userId = existingUser.id;
    console.log(`Updated existing admin user ID: ${userId}`);
  } else {
    const result = await db.run(
      "INSERT INTO users (name, email, password, role, auth_provider) VALUES (?, ?, ?, 'admin', 'local')",
      [adminName, adminEmail, hashedPassword]
    );
    userId = result.lastID;
    console.log(`Created new admin user ID: ${userId}`);
  }

  const existingArtisan = await db.get(
    "SELECT id FROM artisans WHERE LOWER(email) = LOWER(?)",
    [adminEmail]
  );
  if (existingArtisan) {
    await db.run("UPDATE artisans SET user_id = ? WHERE id = ?", [
      userId,
      existingArtisan.id,
    ]);
    console.log(`Linked existing artisan ID: ${existingArtisan.id}`);
  } else {
    const artResult = await db.run(
      "INSERT INTO artisans (user_id, name, email, craft_type, village) VALUES (?, ?, ?, ?, ?)",
      [userId, adminName, adminEmail, "Platform Admin", "Headquarters"]
    );
    console.log(`Created new admin artisan profile ID: ${artResult.lastID}`);
  }

  const user = await db.get(
    "SELECT id, name, email, role FROM users WHERE id = ?",
    [userId]
  );
  console.log("Admin profile ready:", user);
}

restoreAdmin()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Failed to seed admin:", err.message);
    process.exit(1);
  });
