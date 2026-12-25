const path = require("path");
const { createClient } = require("@libsql/client");
const env = require("./env");

const databaseUrl =
  env.TURSO_DATABASE_URL ||
  `file:${path.resolve(__dirname, "../database.sqlite").replace(/\\/g, "/")}`;

const client = createClient({
  url: databaseUrl,
  ...(env.TURSO_AUTH_TOKEN ? { authToken: env.TURSO_AUTH_TOKEN } : {}),
});

const normalizeArgs = (params) => {
  if (!Array.isArray(params)) return [];
  return params.map((value) => (value === undefined ? null : value));
};

const toPlainRow = (row) => {
  if (!row) return undefined;
  return { ...row };
};

const db = {
  client,
  async get(sql, params = []) {
    const result = await client.execute({
      sql,
      args: normalizeArgs(params),
    });
    return toPlainRow(result.rows[0]);
  },
  async all(sql, params = []) {
    const result = await client.execute({
      sql,
      args: normalizeArgs(params),
    });
    return result.rows.map(toPlainRow);
  },
  async run(sql, params = []) {
    const result = await client.execute({
      sql,
      args: normalizeArgs(params),
    });
    return {
      lastID:
        result.lastInsertRowid !== undefined && result.lastInsertRowid !== null
          ? Number(result.lastInsertRowid)
          : null,
      changes: Number(result.rowsAffected || 0),
    };
  },
  async exec(sql) {
    await client.executeMultiple(sql);
  },
};

const dbPromise = (async () => {
  // Enforce foreign key constraints
  await client.execute("PRAGMA foreign_keys = ON;");
  return db;
})();

module.exports = dbPromise;
