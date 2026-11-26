import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { db } from "@/lib/db";

const ALLOWED_EMAIL_DOMAINS = new Set(["student.nitandhra.ac.in"]);

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") {
        return false;
      }

      if (profile?.email_verified !== true) {
        return false;
      }

      const email = (profile.email ?? "").trim().toLowerCase();
      const parts = email.split("@");
      if (parts.length !== 2) {
        return false;
      }

      const [rollNumber, domain] = parts;
      if (!rollNumber || !ALLOWED_EMAIL_DOMAINS.has(domain)) {
        return false;
      }

      try {
        await db.users.upsert({
          where: { email },
          update: {
            name: profile?.name || "",
            avatar_url: profile?.picture || "",
            oauth_provider: "google",
            roll_number: rollNumber,
          },
          create: {
            email,
            name: profile?.name || "",
            avatar_url: profile?.picture || "",
            oauth_provider: "google",
            roll_number: rollNumber,
          },
        });
      } catch (error) {
        console.error("Database user sync error during sign-in:", error);
      }

      return true;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        const dbUser = await db.users.findUnique({
          where: { email: session.user.email },
        });
        if (dbUser) {
          session.user.id = dbUser.user_id;
        }
      }
      return session;
    },
    async redirect({ baseUrl, url }) {
      if (url.startsWith("/") && !url.startsWith("//")) {
        return `${baseUrl}${url}`;
      }

      try {
        const requestedUrl = new URL(url);
        if (requestedUrl.origin === new URL(baseUrl).origin) {
          return requestedUrl.toString();
        }
      } catch {
      }

      return baseUrl;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
});