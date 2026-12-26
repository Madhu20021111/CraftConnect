// controllers/artisanController.js
const dbPromise = require("../config/db");
const env = require("../config/env");
const {
  uploadImageBuffer,
  deleteCloudinaryImage,
} = require("../config/cloudinary");

const resolveArtisanForUser = async (db, user) => {
  if (!user) return null;
  if (user.artisanId) {
    const byId = await db.get("SELECT * FROM artisans WHERE id = ?", [
      user.artisanId,
    ]);
    if (byId) return byId;
  }
  if (user.userId) {
    const byUser = await db.get("SELECT * FROM artisans WHERE user_id = ?", [
      user.userId,
    ]);
    if (byUser) return byUser;
  }
  if (user.email) {
    const byEmail = await db.get(
      "SELECT * FROM artisans WHERE LOWER(email) = LOWER(?)",
      [user.email]
    );
    if (byEmail) return byEmail;
  }
  return null;
};

const isArtisanOwner = (user, artisan) => {
  if (!user || !artisan) return false;
  return (
    (user.artisanId && String(user.artisanId) === String(artisan.id)) ||
    (artisan.user_id && String(artisan.user_id) === String(user.userId)) ||
    (user.email &&
      artisan.email &&
      user.email.toLowerCase() === artisan.email.toLowerCase())
  );
};

// Get all public artisans (excluding admin accounts)
const getArtisans = async (req, res) => {
  try {
    const db = await dbPromise;
    let query = `
      SELECT a.* 
      FROM artisans a
      LEFT JOIN users u ON a.user_id = u.id
      WHERE (u.role IS NULL OR u.role != 'admin')
    `;
    const params = [];

    if (env.ADMIN_EMAIL) {
      query += ` AND (a.email IS NULL OR LOWER(a.email) != LOWER(?))`;
      params.push(env.ADMIN_EMAIL);
    }

    query += ` ORDER BY a.id DESC`;
    const rows = await db.all(query, params);
    res.json(rows);
  } catch (err) {
    console.error("Get Artisans Error:", err);
    res.status(500).json({ error: "Failed to fetch artisans." });
  }
};

// Get my profile using JWT
const getMyProfile = async (req, res) => {
  try {
    const db = await dbPromise;
    const row = await resolveArtisanForUser(db, req.user);
    if (row) {
      res.json(row);
    } else {
      res
        .status(404)
        .json({ error: "No artisan profile found for this user." });
    }
  } catch (err) {
    console.error("Get My Profile Error:", err);
    res.status(500).json({ error: "Failed to fetch profile." });
  }
};

// Get single artisan by ID
const getArtisanById = async (req, res) => {
  const { id } = req.params;
  try {
    const db = await dbPromise;
    const row = await db.get("SELECT * FROM artisans WHERE id = ?", [id]);
    if (row) {
      res.json(row);
    } else {
      res.status(404).json({ error: "Artisan not found" });
    }
  } catch (err) {
    console.error("Get Artisan By ID Error:", err);
    res.status(500).json({ error: "Failed to fetch artisan." });
  }
};

// Add new artisan (admin only)
const addArtisan = async (req, res) => {
  const { name, village, craft_type, years_experience, phone, email } = req.body;
  if (!name) {
    return res.status(400).json({ error: "Artisan name is required." });
  }
  try {
    const db = await dbPromise;
    const parsedYears =
      years_experience !== undefined && years_experience !== ""
        ? Number(years_experience)
        : null;
    const result = await db.run(
      "INSERT INTO artisans (name, village, craft_type, years_experience, contact_number, email) VALUES (?, ?, ?, ?, ?, ?)",
      [
        name.trim(),
        village ?? null,
        craft_type ?? null,
        Number.isFinite(parsedYears) ? parsedYears : null,
        phone ?? null,
        email ?? null,
      ]
    );
    res.status(201).json({
      id: result.lastID,
      name: name.trim(),
      village: village ?? null,
      craft_type: craft_type ?? null,
      years_experience: Number.isFinite(parsedYears) ? parsedYears : null,
      phone: phone ?? null,
      email: email ?? null,
    });
  } catch (err) {
    console.error("Add Artisan Error:", err);
    res.status(500).json({ error: "Failed to add artisan." });
  }
};

// Update artisan with strict ownership validation
const updateArtisan = async (req, res) => {
  const { id } = req.params;
  const {
    name,
    village,
    craft_type,
    years_experience,
    contact_number,
    email,
    image_url,
    image_public_id,
  } = req.body;

  try {
    const db = await dbPromise;
    const existing =
      id === "my-profile"
        ? await resolveArtisanForUser(db, req.user)
        : await db.get("SELECT * FROM artisans WHERE id = ?", [id]);

    if (!existing) return res.status(404).json({ error: "Artisan not found" });

    const isAdmin = req.user?.role === "admin";
    if (!isArtisanOwner(req.user, existing) && !isAdmin) {
      return res.status(403).json({
        error:
          "Forbidden: You are not authorized to update this artisan profile.",
      });
    }

    const finalImage =
      image_url !== undefined ? image_url || null : existing.image_url;
    let finalImagePublicId = existing.image_public_id || null;
    let oldPublicIdToDelete = null;

    if (image_url === "" || image_url === null) {
      finalImagePublicId = null;
      oldPublicIdToDelete = existing.image_public_id || null;
    } else if (image_public_id !== undefined) {
      finalImagePublicId = image_public_id || null;
      if (
        existing.image_public_id &&
        existing.image_public_id !== finalImagePublicId
      ) {
        oldPublicIdToDelete = existing.image_public_id;
      }
    }

    const finalVillage = village !== undefined ? village : existing.village;
    const finalCraftType =
      craft_type !== undefined ? craft_type : existing.craft_type;
    let finalYears = existing.years_experience;
    if (years_experience !== undefined) {
      if (years_experience === "" || years_experience === null) {
        finalYears = null;
      } else {
        const parsed = Number(years_experience);
        finalYears = Number.isFinite(parsed) ? parsed : existing.years_experience;
      }
    }
    const finalContact =
      contact_number !== undefined ? contact_number : existing.contact_number;

    await db.run(
      "UPDATE artisans SET name=?, village=?, craft_type=?, years_experience=?, contact_number=?, email=?, image_url=?, image_public_id=? WHERE id=?",
      [
        name || existing.name,
        finalVillage,
        finalCraftType,
        finalYears,
        finalContact,
        email || existing.email,
        finalImage,
        finalImagePublicId,
        existing.id,
      ]
    );

    if (oldPublicIdToDelete) {
      await deleteCloudinaryImage(oldPublicIdToDelete);
    }

    res.json({
      success: true,
      id: existing.id,
      image_url: finalImage,
      image_public_id: finalImagePublicId,
    });
  } catch (err) {
    console.error("Update Artisan Error:", err);
    res.status(500).json({ error: "Failed to update artisan profile." });
  }
};

// Upload profile image directly to Cloudinary and persist immediately in DB
const uploadProfileImage = async (req, res) => {
  if (!req.file) {
    return res
      .status(400)
      .json({ error: "No file uploaded or file format rejected." });
  }

  const { id } = req.params;
  let uploaded = null;

  try {
    const db = await dbPromise;
    const existing =
      id === "my-profile"
        ? await resolveArtisanForUser(db, req.user)
        : await db.get("SELECT * FROM artisans WHERE id = ?", [id]);

    if (!existing) {
      return res.status(404).json({ error: "Artisan not found" });
    }

    const isAdmin = req.user?.role === "admin";
    if (!isArtisanOwner(req.user, existing) && !isAdmin) {
      return res.status(403).json({
        error:
          "Forbidden: You are not authorized to upload images for this profile.",
      });
    }

    uploaded = await uploadImageBuffer(
      req.file.buffer,
      "craftconnect/avatars"
    );

    const oldPublicId = existing.image_public_id || null;

    await db.run(
      "UPDATE artisans SET image_url = ?, image_public_id = ? WHERE id = ?",
      [uploaded.url, uploaded.publicId, existing.id]
    );

    if (oldPublicId && oldPublicId !== uploaded.publicId) {
      await deleteCloudinaryImage(oldPublicId);
    }

    res.json({
      imageUrl: uploaded.url,
      publicId: uploaded.publicId,
      saved: true,
    });
  } catch (err) {
    // Roll back Cloudinary upload if DB update failed
    if (uploaded?.publicId) {
      await deleteCloudinaryImage(uploaded.publicId);
    }
    console.error("Upload Profile Image Error:", err);
    res
      .status(500)
      .json({ error: err.message || "Failed to upload profile image." });
  }
};

module.exports = {
  getArtisans,
  getArtisanById,
  getMyProfile,
  addArtisan,
  updateArtisan,
  uploadProfileImage,
};
