const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const dbPromise = require("../config/db");
const env = require("../config/env");

const normalizeEmail = (email) => (email || "").trim().toLowerCase();

const signToken = ({ userId, artisanId, email, role }) =>
  jwt.sign({ userId, artisanId, email, role }, env.JWT_SECRET, {
    expiresIn: "7d",
  });

const safeSecretEquals = (provided, expected) => {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const register = async (req, res) => {
  const name = (req.body.name || "").trim();
  const email = normalizeEmail(req.body.email);
  const password = req.body.password || "";

  if (!name || !email || !password) {
    return res
      .status(400)
      .json({ error: "Name, email, and password are required" });
  }

  if (password.length < 6) {
    return res
      .status(400)
      .json({ error: "Password must be at least 6 characters long" });
  }

  try {
    const db = await dbPromise;

    // Check if user already exists (case-insensitive)
    const existingUser = await db.get(
      "SELECT id FROM users WHERE LOWER(email) = LOWER(?)",
      [email]
    );
    if (existingUser) {
      return res
        .status(400)
        .json({ error: "User with this email already exists" });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Insert user
    const result = await db.run(
      "INSERT INTO users (name, email, password, role, auth_provider) VALUES (?, ?, ?, 'artisan', 'local')",
      [name, email, hashedPassword]
    );
    const userId = result.lastID;

    // Create a blank artisan profile for them
    const artisanResult = await db.run(
      "INSERT INTO artisans (user_id, name, email) VALUES (?, ?, ?)",
      [userId, name, email]
    );
    const artisanId = artisanResult.lastID;

    const token = signToken({
      userId,
      artisanId,
      email,
      role: "artisan",
    });

    res.status(201).json({
      message: "User registered successfully",
      token,
      user: { id: userId, artisanId, name, email, role: "artisan" },
    });
  } catch (err) {
    console.error("Register Error:", err);
    res.status(500).json({ error: "Server error during registration" });
  }
};

const login = async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = req.body.password || "";

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  try {
    const db = await dbPromise;

    // Find user (case-insensitive)
    const user = await db.get(
      "SELECT * FROM users WHERE LOWER(email) = LOWER(?)",
      [email]
    );
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    // Check if they registered via Google and have no password
    if (!user.password) {
      return res.status(401).json({ error: "Please sign in with Google" });
    }

    // Compare password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    // Fetch artisan ID
    const artisan = await db.get(
      "SELECT id FROM artisans WHERE user_id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?)) ORDER BY CASE WHEN user_id = ? THEN 0 ELSE 1 END LIMIT 1",
      [user.id, user.email, user.id]
    );
    const artisanId = artisan ? artisan.id : null;

    const token = signToken({
      userId: user.id,
      artisanId,
      email: user.email,
      role: user.role,
    });

    res.json({
      message: "Login successful",
      token,
      user: {
        id: user.id,
        artisanId,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Login Error:", err);
    res.status(500).json({ error: "Server error during login" });
  }
};

// Server-to-server endpoint called by NextAuth Google callback to mint a backend JWT
const oauthGoogle = async (req, res) => {
  if (!env.INTERNAL_AUTH_SECRET) {
    return res.status(503).json({
      error: "Google OAuth sync is not configured on the backend.",
    });
  }

  const providedSecret = req.header("x-internal-auth-secret");
  if (!safeSecretEquals(providedSecret, env.INTERNAL_AUTH_SECRET)) {
    return res.status(401).json({ error: "Unauthorized internal request." });
  }

  const email = normalizeEmail(req.body.email);
  const name = (req.body.name || email.split("@")[0] || "Artisan").trim();
  const emailVerified = req.body.emailVerified === true;

  if (!email || !emailVerified) {
    return res
      .status(400)
      .json({ error: "A verified Google email address is required." });
  }

  try {
    const db = await dbPromise;
    const isAdminEmail = Boolean(env.ADMIN_EMAIL && email === env.ADMIN_EMAIL);

    let user = await db.get(
      "SELECT * FROM users WHERE LOWER(email) = LOWER(?)",
      [email]
    );

    if (!user) {
      const role = isAdminEmail ? "admin" : "artisan";
      const result = await db.run(
        "INSERT INTO users (name, email, password, role, auth_provider) VALUES (?, ?, NULL, ?, 'google')",
        [name, email, role]
      );
      user = { id: result.lastID, name, email, role };
    } else if (isAdminEmail && user.role !== "admin") {
      await db.run("UPDATE users SET role = 'admin' WHERE id = ?", [user.id]);
      user.role = "admin";
    }

    let artisan = await db.get(
      "SELECT id FROM artisans WHERE user_id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?)) ORDER BY CASE WHEN user_id = ? THEN 0 ELSE 1 END LIMIT 1",
      [user.id, email, user.id]
    );

    if (!artisan) {
      const artisanResult = await db.run(
        "INSERT INTO artisans (user_id, name, email) VALUES (?, ?, ?)",
        [user.id, user.name || name, email]
      );
      artisan = { id: artisanResult.lastID };
    } else {
      await db.run(
        "UPDATE artisans SET user_id = ? WHERE id = ? AND user_id IS NULL",
        [user.id, artisan.id]
      );
    }

    const token = signToken({
      userId: user.id,
      artisanId: artisan.id,
      email: user.email,
      role: user.role,
    });

    res.json({
      message: "OAuth login successful",
      token,
      user: {
        id: user.id,
        artisanId: artisan.id,
        name: user.name || name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("OAuth Google Error:", err);
    res.status(500).json({ error: "Server error during OAuth sign-in" });
  }
};

module.exports = {
  register,
  login,
  oauthGoogle,
};
