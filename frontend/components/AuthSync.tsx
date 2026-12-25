"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { TOKEN_KEY, saveAuthSession } from "@/lib/auth";

export default function AuthSync() {
  const { data: session, status } = useSession();

  useEffect(() => {
    if (status !== "authenticated" || !session?.backendToken) return;

    const existingToken = localStorage.getItem(TOKEN_KEY);
    if (existingToken !== session.backendToken) {
      saveAuthSession({
        token: session.backendToken,
        email: session.user?.email,
        role: session.user?.role,
      });
    }
  }, [session, status]);

  return null;
}
