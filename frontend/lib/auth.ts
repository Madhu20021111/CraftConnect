export const TOKEN_KEY = "craftconnect_token";
export const EMAIL_KEY = "craftconnect_user_email";
export const ROLE_KEY = "craftconnect_user_role";

export const ADMIN_EMAIL = (process.env.NEXT_PUBLIC_ADMIN_EMAIL || "")
  .trim()
  .toLowerCase();

export function isAdminUser(
  email?: string | null,
  role?: string | null
): boolean {
  if ((role || "").toLowerCase() === "admin") return true;
  if (!ADMIN_EMAIL) return false;
  return (email || "").trim().toLowerCase() === ADMIN_EMAIL;
}

export function saveAuthSession({
  token,
  email,
  role,
}: {
  token: string;
  email?: string | null;
  role?: string | null;
}) {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
  if (email) {
    localStorage.setItem(EMAIL_KEY, email.trim().toLowerCase());
  }
  if (role) {
    localStorage.setItem(ROLE_KEY, role);
  }
  window.dispatchEvent(new Event("authUpdated"));
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EMAIL_KEY);
  localStorage.removeItem(ROLE_KEY);
  window.dispatchEvent(new Event("authUpdated"));
}
