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
            }),
          });
        } catch (error) {
          console.error("Failed to save user in backend", error);
        }

        return true;
      }
      return true;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
});
