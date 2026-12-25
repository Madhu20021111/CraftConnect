export const MAX_IMAGE_SIZE_MB = 4;
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

function getApiOrigin(): string {
  const apiUrl = (
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
  ).trim();
  return apiUrl.replace(/\/api\/?$/i, "").replace(/\/+$/, "");
}

function isLocalOrigin(origin: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

/**
 * Resolves a stored image URL (Cloudinary HTTPS, external URL, or legacy local filename)
 * into a browser-loadable URL without ever blindly prepending localhost in production.
 */
export function resolveImageUrl(
  url?: string | null,
  fallback?: string
): string | undefined {
  if (!url || !url.trim()) return fallback;
  const trimmed = url.trim();

  // Remote URLs (Cloudinary, Unsplash, etc.) and local previews
  if (/^(https?:\/\/|blob:|data:)/i.test(trimmed)) {
    // If a legacy DB row still contains localhost:5000 in production, fall back cleanly
    const origin = getApiOrigin();
    if (
      /^https?:\/\/localhost(?::\d+)?\//i.test(trimmed) &&
      !isLocalOrigin(origin)
    ) {
      return fallback;
    }
    return trimmed;
  }

  // Known static files served from frontend/public/
  const staticFiles = [
    "/artisan-weaving.png",
    "/artician.png",
    "/shop-banner.png",
    "/cc logo.png",
  ];
  if (staticFiles.includes(trimmed)) {
    return trimmed;
  }

  // Legacy local disk uploads stored as "/<filename>" or "/uploads/<filename>"
  const origin = getApiOrigin();
  if (isLocalOrigin(origin)) {
    const normalizedPath = trimmed.startsWith("/uploads/")
      ? trimmed
      : `/uploads${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
    return `${origin}${normalizedPath}`;
  }

  return fallback;
}

/**
 * Client-side validation matching backend Multer rules (<= 4 MB for Vercel payload limit).
 */
export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return "Invalid file type. Please upload a JPG, PNG, WEBP, or GIF image.";
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return `File too large. Maximum allowed size is ${MAX_IMAGE_SIZE_MB}MB.`;
  }
  return null;
}
