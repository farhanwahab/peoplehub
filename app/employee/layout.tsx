
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useEffect, useState } from "react";
type EmployeePermissions = {
  view_profile: boolean;
  edit_profile: boolean;
  apply_leave: boolean;
  view_leave_requests: boolean;
};


const menuItems = [
  {
    label: "Dashboard",
    href: "/employee",
    icon: "▦",
  },
  {
    label: "My Profile",
    href: "/employee/profile",
    icon: "♙",
    permission: "view_profile",
  },
  {
    label: "Leave Management",
    href: "/employee/leave",
    icon: "▣",
    permission: "leave",
  },
  {
    label: "My Documents",
    href: "/employee/documents",
    icon: "▤",
    permission: "documents",
  },
];


export default function EmployeeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [permissions, setPermissions] =
  useState<EmployeePermissions | null>(null);

useEffect(() => {
  let active = true;

  async function loadPermissions() {
    try {
      const response = await fetch("/api/employee/permissions", {
        cache: "no-store",
      });

      if (!response.ok) return;

      const data = await response.json();

      if (active) {
        setPermissions(data.permissions);
      }
    } catch (error) {
      console.error("Unable to load employee permissions:", error);
    }
  }

  void loadPermissions();

  return () => {
    active = false;
  };
}, []);
const visibleMenuItems = menuItems.filter((item) => {
  if (!item.permission) return true;

  if (item.permission === "view_profile") {
    return permissions?.view_profile === true;
  }

  if (item.permission === "leave") {
    return (
      permissions?.apply_leave === true ||
      permissions?.view_leave_requests === true
    );
  }

  if (item.permission === "documents") {
    return true;
  }

  return false;
});
  

  return (
    <div className="flex min-h-screen bg-[#f4f7fb] text-slate-800">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col bg-[#111827] px-5 py-7 text-white lg:flex">
        <Link href="/employee" className="flex items-center gap-3 px-2">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-xl font-bold shadow-lg">
            P
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">PeopleHub</p>
            <p className="text-xs text-slate-400">Employee workspace</p>
          </div>
        </Link>

        <div className="mt-12">
          <p className="px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
            My Workspace
          </p>

          <nav className="mt-4 space-y-2">
            {visibleMenuItems.map((item) => {
              const active =
                item.href === "/employee"
                  ? pathname === "/employee"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                    active
                      ? "bg-blue-600/20 text-blue-200 ring-1 ring-inset ring-blue-500/30"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <span className="w-5 text-center text-lg" aria-hidden="true">
                    {item.icon}
                  </span>
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => signOut({ redirectTo: "/signin" })}
          className="mt-auto flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <span className="w-5 text-center text-lg" aria-hidden="true">
            ↪
          </span>
          Logout
        </button>

        <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-800/70 p-4">
          <p className="text-sm font-semibold">Your workspace</p>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            View your profile, manage leave requests, and access your documents.
          </p>
        </div>
      </aside>

      {/* Mobile navigation */}
      <div className="min-w-0 flex-1">
        <div className="border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <Link href="/employee" className="font-bold text-slate-900">
              PeopleHub
            </Link>
            <button
              type="button"
              onClick={() => signOut({ redirectTo: "/signin" })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium"
            >
              Logout
            </button>
          </div>

          <nav className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {visibleMenuItems.map((item) => {
              const active =
                item.href === "/employee"
                  ? pathname === "/employee"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium ${
                    active
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
