import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { db } from "@/lib/db";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider === "google") {
        const email = (profile?.email || "").trim().toLowerCase();
        const isValidDomain = email.endsWith(".nitandhra.ac.in");

        if (!isValidDomain) return false;

        const localPart = email.split("@")[0]?.trim() || "";
        const rollNumber = localPart || null;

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
      }
      return true;
    },
    async session({ session, token }) {
      if (session.user?.email && token.sub) {
        const dbUser = await db.users.findUnique({
          where: { email: session.user.email.toLowerCase() },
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
      } catch {}

      return baseUrl;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
});
