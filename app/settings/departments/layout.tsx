
import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/require-active-user";


export const instant = false;

export default async function DepartmentsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await requireActiveUser();

  if (!access.user) {
    redirect("/signin");
  }

  // Owner and Admin are allowed; HR and Employee are not.
  if (access.user.role !== "admin") {
    redirect("/dashboard");
  }

  return <>{children}</>;
}
