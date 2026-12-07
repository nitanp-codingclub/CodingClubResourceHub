import { Prisma } from "@prisma/client";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { db } from "@/lib/db";

const ALLOWED_EMAIL_DOMAINS = new Set(["student.nitandhra.ac.in"]);

export function parseAllowedEmail(
  rawEmail?: string | null,
): { email: string; rollNumber: string } | null {
  const email = (rawEmail ?? "").trim().toLowerCase();
  const parts = email.split("@");
  if (parts.length !== 2) {
    return null;
  }

  const [rollNumber, domain] = parts;
  if (!rollNumber || !ALLOWED_EMAIL_DOMAINS.has(domain)) {
    return null;
  }

  return { email, rollNumber };
}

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

      const parsed = parseAllowedEmail(profile.email);
      if (!parsed) {
        return false;
      }

      const { email, rollNumber } = parsed;
      const userData = {
        name: profile?.name?.trim() || rollNumber,
        avatar_url: profile?.picture || "",
        oauth_provider: "google",
        roll_number: rollNumber,
      };

      try {
        await db.users.upsert({
          where: { email },
          update: userData,
          create: {
            email,
            ...userData,
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          try {
            await db.users.update({
              where: { email },
              data: userData,
            });
            return true;
          } catch (retryError) {
            console.error(
              "Database user sync retry error during sign-in:",
              retryError,
            );
            return false;
          }
        }
        console.error("Database user sync error during sign-in:", error);
        return false;
      }

      return true;
    },
    async session({ session, token }) {
      const invalidateSession = () => {
        delete (session as { user?: unknown }).user;
        return session;
      };

      if (!session.user || !token.sub) {
        return invalidateSession();
      }

      const parsed = parseAllowedEmail(session.user.email);
      if (!parsed) {
        return invalidateSession();
      }

      try {
        const dbUser = await db.users.findUnique({
          where: { email: parsed.email },
          select: { user_id: true },
        });
        if (!dbUser) {
          return invalidateSession();
        }
        session.user.id = dbUser.user_id;
        return session;
      } catch (error) {
        console.error("Session user validation error:", error);
        return invalidateSession();
      }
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
