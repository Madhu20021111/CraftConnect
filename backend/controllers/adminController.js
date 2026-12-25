const dbPromise = require("../config/db");
const env = require("../config/env");
const { deleteCloudinaryImage } = require("../config/cloudinary");

// Get all profiles (Registered Users + Standalone Artisans)
const getAllUsers = async (req, res) => {
  try {
    const db = await dbPromise;
    const profiles = await db.all(`
      SELECT 
        'user' AS profile_type,
        u.id AS user_id, 
        a.id AS artisan_id,
        u.name, 
        u.email, 
        u.role
      FROM users u
      LEFT JOIN artisans a ON u.id = a.user_id
      
      UNION
      
      SELECT 
        'artisan' AS profile_type,
        NULL AS user_id, 
        a.id AS artisan_id,
        a.name, 
        a.email, 
        'artisan_only' AS role
      FROM artisans a
      WHERE a.user_id IS NULL
      
      ORDER BY profile_type DESC, user_id DESC, artisan_id DESC
    `);
    res.json(profiles);
  } catch (err) {
    console.error("Get All Users Error:", err);
    res.status(500).json({ error: "Failed to fetch profiles." });
  }
};

// Delete profile entirely (either a user or a standalone artisan) and purge Cloudinary assets
const deleteUser = async (req, res) => {
  const { type, id } = req.params; // type is 'user' or 'artisan'
  const publicIdsToDelete = [];

  try {
    const db = await dbPromise;

    if (type === "user") {
      // Prevent deleting the primary admin account
      const targetUser = await db.get(
        "SELECT email, role FROM users WHERE id = ?",
        [id]
      );
      if (
        targetUser &&
        (targetUser.role === "admin" ||
          (env.ADMIN_EMAIL &&
            targetUser.email &&
            targetUser.email.toLowerCase() === env.ADMIN_EMAIL))
      ) {
        return res.status(400).json({
          error: "Cannot delete an administrator account.",
        });
      }

      // 1. Get the artisan profile for this user (if they have one)
      const artisan = await db.get(
        "SELECT id, image_public_id FROM artisans WHERE user_id = ?",
        [id]
      );

      if (artisan) {
        if (artisan.image_public_id) {
          publicIdsToDelete.push(artisan.image_public_id);
        }

        // Collect all product Cloudinary asset IDs
        const products = await db.all(
          "SELECT image_public_id FROM products WHERE artisan_id = ? AND image_public_id IS NOT NULL",
          [artisan.id]
        );
        for (const p of products) {
          if (p.image_public_id) publicIdsToDelete.push(p.image_public_id);
        }

        // 2. Delete all products belonging to this artisan
        await db.run("DELETE FROM products WHERE artisan_id = ?", [artisan.id]);

        // 3. Delete the artisan profile
        await db.run("DELETE FROM artisans WHERE id = ?", [artisan.id]);
      }

      // 4. Delete the user record itself
      const result = await db.run("DELETE FROM users WHERE id = ?", [id]);
      if (result.changes === 0) {
        return res.status(404).json({ error: "User not found" });
      }
    } else if (type === "artisan") {
      const artisan = await db.get(
        "SELECT id, image_public_id FROM artisans WHERE id = ?",
        [id]
      );
      if (!artisan) {
        return res.status(404).json({ error: "Artisan not found" });
      }
      if (artisan.image_public_id) {
        publicIdsToDelete.push(artisan.image_public_id);
      }

      const products = await db.all(
        "SELECT image_public_id FROM products WHERE artisan_id = ? AND image_public_id IS NOT NULL",
        [id]
      );
      for (const p of products) {
        if (p.image_public_id) publicIdsToDelete.push(p.image_public_id);
      }

      // Delete standalone artisan and their products
      await db.run("DELETE FROM products WHERE artisan_id = ?", [id]);
      await db.run("DELETE FROM artisans WHERE id = ?", [id]);
    } else {
      return res.status(400).json({ error: "Invalid profile type" });
    }

    // Best-effort cleanup of Cloudinary assets after DB delete succeeds
    if (publicIdsToDelete.length > 0) {
      await Promise.allSettled(
        publicIdsToDelete.map((publicId) => deleteCloudinaryImage(publicId))
      );
    }

    res.json({ success: true, message: "Profile successfully deleted" });
  } catch (err) {
    console.error("Delete User Error:", err);
    res.status(500).json({ error: "Failed to delete profile." });
  }
};

module.exports = {
  getAllUsers,
  deleteUser,
};
