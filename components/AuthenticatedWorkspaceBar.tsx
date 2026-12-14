
"use client";

import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import OrganizationSwitcher from "@/components/OrganizationSwitcher";

export default function AuthenticatedWorkspaceBar() {
  const { status } = useSession();
  const pathname = usePathname();

  // Hide workspace navigation on public pages.
  if (
    status !== "authenticated" ||
    pathname === "/" ||
    pathname === "/signup" ||
    pathname === "/signin"
  ) {
    return null;
  }

  return <OrganizationSwitcher />;
}
