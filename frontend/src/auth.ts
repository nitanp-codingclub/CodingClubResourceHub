import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  callbacks: {
    async signIn({ account, profile, user: _user }) {
      if (account?.provider === "google") {
        const email = profile?.email || "";
        const isValidDomain = email.endsWith(".nitandhra.ac.in");

        if (!isValidDomain) return false;

        // Extract roll number from email (e.g. 424157@student.nitandhra.ac.in → 424157)
        const rollNumber = email.split("@")[0] || "";

        // Call the backend to store the user and access token in PostgreSQL
        try {
          await fetch("http://localhost:4000/api/users/upsert", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email,
              name: profile?.name || "",
              avatar_url: profile?.picture || "",
              access_token: account.access_token,
              oauth_provider: "google",
              roll_number: rollNumber,
            }),
          });
        } catch {
          // Silently fail — user can still sign in even if backend sync fails
        }

        return true;
      }
      return true;
    },
    async redirect({ baseUrl, url }) {
      if (url === "/login" || url === `${baseUrl}/login`) {
        return `${baseUrl}/login`;
      }

      // Keep the default post-sign-in destination on the home page.
      return `${baseUrl}/home`;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
});
