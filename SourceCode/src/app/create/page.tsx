import { requireAuthenticatedSession } from "@/lib/authGuard";
import CreateContent from "./CreateContent";

export default async function CreatePage() {
  await requireAuthenticatedSession();
  return <CreateContent />;
}

