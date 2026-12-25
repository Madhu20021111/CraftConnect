"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { EMAIL_KEY, ROLE_KEY, isAdminUser } from "@/lib/auth";

export default function DashboardPage() {
  const router = useRouter();

  useEffect(() => {
    const email = localStorage.getItem(EMAIL_KEY);
    const role = localStorage.getItem(ROLE_KEY);
    if (isAdminUser(email, role)) {
      router.replace("/admin/dashboard");
    } else {
      router.replace("/dashboard/profile");
    }
  }, [router]);

  return (
    <div className="min-h-screen bg-craft-bg flex items-center justify-center text-craft-brown animate-pulse">
      Routing to your dashboard...
    </div>
  );
}
