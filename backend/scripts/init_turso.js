const dbPromise = require("../config/db");

async function ensureColumn(db, tableName, columnName, definition) {
  const columns = await db.all(`PRAGMA table_info(${tableName});`);
  const exists = columns.some((col) => col.name === columnName);
  if (!exists) {
    await db.run(
      `ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition};`
    );
    console.log(`Added column ${tableName}.${columnName}`);
  }
}

async function initSchema(db) {
  await db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password TEXT,
      name TEXT,
      role TEXT DEFAULT 'artisan',
      auth_provider TEXT DEFAULT 'local'
    );

    CREATE TABLE IF NOT EXISTS artisans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      name TEXT NOT NULL,
      village TEXT,
      craft_type TEXT,
      years_experience INTEGER,
      contact_number TEXT,
      email TEXT,
      image_url TEXT,
      image_public_id TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      artisan_id INTEGER,
      name TEXT,
      description TEXT,
      category TEXT,
      material TEXT,
      color TEXT,
      size TEXT,
      price REAL,
      image_url TEXT,
      image_public_id TEXT,
      FOREIGN KEY (artisan_id) REFERENCES artisans(id) ON DELETE CASCADE
    );
  `);

  // Ensure newer columns exist when running against an older database
  await ensureColumn(db, "users", "password", "TEXT");
  await ensureColumn(db, "users", "auth_provider", "TEXT DEFAULT 'local'");
  await ensureColumn(db, "artisans", "user_id", "INTEGER");
  await ensureColumn(db, "artisans", "image_url", "TEXT");
  await ensureColumn(db, "artisans", "image_public_id", "TEXT");
  await ensureColumn(db, "products", "image_public_id", "TEXT");

  // Helpful indexes for common lookups
  await db.exec(`
    CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));
    CREATE INDEX IF NOT EXISTS idx_artisans_user_id ON artisans (user_id);
    CREATE INDEX IF NOT EXISTS idx_artisans_email ON artisans (LOWER(email));
    CREATE INDEX IF NOT EXISTS idx_products_artisan_id ON products (artisan_id);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products (category);
  `);
}

async function run() {
  const db = await dbPromise;
  await initSchema(db);
  console.log("Database schema and indexes initialized successfully.");
}

if (require.main === module) {
  run()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Database initialization failed:", err);
      process.exit(1);
    });
}

module.exports = { initSchema };
