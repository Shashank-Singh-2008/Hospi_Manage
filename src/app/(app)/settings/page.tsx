import { SettingsClient } from "@/components/features/settings/SettingsClient";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function SettingsPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  return <SettingsClient currentUser={user} />;
}
