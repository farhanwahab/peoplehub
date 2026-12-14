
"use client";
import Link from "next/link";
import { useSession } from "next-auth/react";
const dashboardItems = [
  {
    title: "My Profile",
    description:
      "View your personal and employment details and update your contact number.",
    href: "/employee/profile",
    icon: "♙",
    color: "bg-blue-50 text-blue-700",
  },
  {
    title: "Leave Management",
    description:
      "Submit leave requests and review their current status and history.",
    href: "/employee/leave",
    icon: "▣",
    color: "bg-amber-50 text-amber-700",
  },
  {
    title: "My Documents",
    description:
      "Access and download documents associated with your employee account.",
    href: "/employee/documents",
    icon: "▤",
    color: "bg-emerald-50 text-emerald-700",
  },
];

export default function EmployeeDashboardPage() {
  const { data: session } = useSession();

  return (
    <main className="min-h-screen bg-[#f4f7fb] px-4 py-8 sm:px-8 lg:px-10">
      <div className="mx-auto max-w-6xl">
        
<header className="mb-10">
  <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-indigo-600">
    PeopleHub · Employee Portal
  </p>

  <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
    Welcome to your workspace
  </h1>

  {session?.user && (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <span className="text-sm font-semibold text-slate-700">
        {session.user.name}
      </span>

      <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
        Employee
      </span>
    </div>
  )}

  <p className="mt-3 max-w-3xl text-base text-slate-600">
    Manage your profile, submit leave requests, and access your employee documents from one place.
  </p>
</header>


        <section className="mb-8 rounded-2xl bg-gradient-to-r from-indigo-700 to-blue-600 p-6 text-white shadow-sm sm:p-8">
          <p className="text-sm font-medium text-indigo-100">
            YOUR EMPLOYEE WORKSPACE
          </p>

          <h2 className="mt-3 text-2xl font-bold">
            Everything you need, in one place.
          </h2>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-indigo-100">
            Use the sections below to manage your employee information and
            access the services available to your account.
          </p>
        </section>

        <section>
          <div className="mb-5">
            <h2 className="text-xl font-bold text-slate-900">
              Quick access
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Choose a section to get started.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {dashboardItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl text-2xl ${item.color}`}
                >
                  {item.icon}
                </div>

                <h3 className="mt-5 text-lg font-bold text-slate-900 transition group-hover:text-indigo-700">
                  {item.title}
                </h3>

                <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">
                  {item.description}
                </p>

                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-indigo-700">
                  Open section
                  <span aria-hidden="true">→</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <footer className="mt-10 border-t border-slate-200 pt-5 text-sm text-slate-500">
          PeopleHub Employee Portal
        </footer>
      </div>
    </main>
  );
}
