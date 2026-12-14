import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/require-active-user";
export const instant = false;
export default async function HRLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  
  const access = await requireActiveUser();

  if (!access.user) {
    redirect("/signin");
  }

  if (access.user.role !== "hr") {
    redirect("/dashboard");
  }

  return <>{children}</>;
}