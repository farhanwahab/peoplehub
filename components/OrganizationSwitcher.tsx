
"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
type Organization = {
  organizationId: string;
  organizationName: string;
  slug: string;
  role: string;
  isCurrent: boolean;
};

export default function OrganizationSwitcher() {
  const { data: session, update } = useSession();
  const pathname = usePathname();
  const router = useRouter();

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchOrganizations() {
      try {
        const response = await fetch("/api/organizations", {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Unable to load organizations."
          );
        }

        if (!cancelled) {
          setOrganizations(data.organizations);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load organizations."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchOrganizations();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleOrganizationChange(organizationId: string) {
    if (
      !organizationId ||
      organizationId === String(session?.user?.activeOrganizationId ?? "")
    ) {
      return;
    }

    setSwitching(true);
    setError("");

    try {
      const response = await fetch("/api/organizations/switch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ organizationId }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to switch organization."
        );
      }

      const updatedSession = await update({
        refreshOrganization: true,
      });

      if (!updatedSession?.user?.activeOrganizationId) {
        throw new Error(
          "Organization changed, but the session could not be refreshed. Please sign in again."
        );
      }

      setSwitching(false);

      const newRole = updatedSession.user.organizationRole;

      // Choose a destination that is valid for the role in the
      // organization the user just switched to.
      let destination = pathname === "/" ? "/dashboard" : pathname;

      if (newRole === "employee") {
        destination = "/employee";
      } else if (newRole === "hr") {
        if (
          pathname.startsWith("/admin") ||
          pathname.startsWith("/settings")
        ) {
          destination = "/hr";
        } else if (pathname === "/change-password") {
          destination = "/dashboard";
        }
      } else {
        // Owners and Admins share administrative pages, but cannot
        // remain on HR-only or employee-only pages.
        if (
          pathname === "/employee" ||
          pathname.startsWith("/employee/") ||
          pathname.startsWith("/hr") ||
          pathname === "/change-password"
        ) {
          destination = "/dashboard";
        }
      }

      router.replace(destination);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while switching."
      );

      setSwitching(false);
    }
  }

  if (loading || organizations.length <= 1) {
    return null;
  }

  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-4 border-b border-[#D9DFF0] bg-[#EEF1FF] px-6 py-3 shadow-sm">
      {/* Workspace information */}
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#3730A3] text-sm font-bold text-white shadow-sm">
          P
        </div>

        <div className="flex flex-col">
          <span className="text-sm font-semibold tracking-wide text-[#1E293B]">
            PeopleHub
          </span>
          <span className="text-xs text-[#64748B]">
            Organization workspace
          </span>
        </div>
      </div>

      {/* Organization selector */}
      <div className="flex flex-col gap-1">
        <label
          htmlFor="organization-switcher"
          className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
        >
          Current organization
        </label>

        <select
          id="organization-switcher"
          value={String(
            session?.user?.activeOrganizationId ?? ""
          )}
          disabled={switching}
          onChange={(event) =>
            handleOrganizationChange(event.target.value)
          }
          className="min-w-[240px] rounded-lg border border-[#D7DCEF] bg-white px-4 py-2.5 text-sm font-semibold text-[#25304B] shadow-sm outline-none transition hover:border-[#818CF8] focus:border-[#6366F1] focus:ring-2 focus:ring-[#C7D2FE] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {organizations.map((organization) => (
            <option
              key={organization.organizationId}
              value={organization.organizationId}
            >
              {organization.organizationName} ({organization.role})
            </option>
          ))}
        </select>

        {switching && (
          <p className="text-xs font-medium text-[#4338CA]">
            Switching organization...
          </p>
        )}

        {error && (
          <p className="text-xs font-medium text-red-600">
            {error}
          </p>
        )}
      </div>
    </div>
  );

}
