import NextAuth, { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

const isProd = process.env.NODE_ENV === "production";

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
  ],
  pages: {
    signIn: "/auth/signin",
  },
  callbacks: {
    async jwt({ token, user, account, profile }) {
      if (user) {
        token.id = user.id;
      }

      // Exchange verified Google login for a backend JWT via shared internal secret
      if (account?.provider === "google" && user?.email) {
        const internalSecret = (process.env.INTERNAL_AUTH_SECRET || "").trim();
        const emailVerified =
          (profile as { email_verified?: boolean } | undefined)
            ?.email_verified === true;

        if (internalSecret && emailVerified) {
          try {
            const res = await fetch(`${API_BASE_URL}/auth/oauth-google`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-internal-auth-secret": internalSecret,
              },
              body: JSON.stringify({
                email: user.email,
                name: user.name,
                emailVerified,
              }),
            });

            if (res.ok) {
              const data = await res.json();
              token.backendToken = data.token;
              token.role = data.user?.role;
              token.artisanId = data.user?.artisanId ?? null;
            } else {
              const errText = await res.text();
              console.error(
                "[NextAuth] Backend OAuth sync failed:",
                res.status,
                errText
              );
            }
          } catch (err) {
            console.error("[NextAuth] Backend OAuth sync error:", err);
          }
        } else if (!internalSecret) {
          console.warn(
            "[NextAuth] INTERNAL_AUTH_SECRET is not set; Google users will not receive a backend JWT."
          );
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.artisanId = token.artisanId ?? null;
      }
      if (token.backendToken) {
        session.backendToken = token.backendToken;
      }
      return session;
    },
  },
  secret:
    process.env.NEXTAUTH_SECRET ||
    (!isProd ? "dev-only-nextauth-secret-change-in-production" : undefined),
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
