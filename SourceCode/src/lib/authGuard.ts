import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";

export const getServerSession = cache(async () => auth());

export async function requireAuthenticatedSession() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/login");
  }
  return session;
}
