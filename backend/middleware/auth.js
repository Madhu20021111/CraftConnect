const jwt = require("jsonwebtoken");
const env = require("../config/env");

const authMiddleware = (req, res, next) => {
  const authHeader = req.header("Authorization");

  if (!authHeader) {
    return res
      .status(401)
      .json({ error: "No authorization token provided. Access denied." });
  }

  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : authHeader.trim();

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    req.user = decoded; // { userId, artisanId, email, role }
    next();
  } catch (err) {
    return res.status(401).json({ error: "Token is invalid or has expired." });
  }
};

const requireAdmin = (req, res, next) => {
  const userEmail = (req.user?.email || "").toLowerCase();
  const matchesAdminEmail = !env.ADMIN_EMAIL || userEmail === env.ADMIN_EMAIL;

  if (!req.user || req.user.role !== "admin" || !matchesAdminEmail) {
    return res.status(403).json({
      error:
        "Forbidden: Unauthorized access. Admin dashboard access is strictly restricted.",
    });
  }
  next();
};

authMiddleware.authMiddleware = authMiddleware;
authMiddleware.requireAdmin = requireAdmin;

module.exports = authMiddleware;
