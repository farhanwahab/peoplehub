import { auth } from "@/lib/auth";

export default async function HRDashboardPage() {
  const session = await auth();
  const permissions = session?.user?.permissions ?? {};

  const canViewEmployees = permissions.view_employees === true;
  const canManageLeaveRequests =
    permissions.manage_leave_requests === true;

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
          PeopleHub / HR Workspace
        </p>

        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
          HR Dashboard
        </h1>

        <p className="mt-2 text-slate-500">
          Manage employee records, review leave requests, and manage your own leave applications.
        </p>
      </header>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {canViewEmployees && (
          <a
            href="/dashboard"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-300 hover:shadow-md"
          >
            <div className="text-2xl" aria-hidden="true">
              👥
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              Employees
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              View and manage employee records according to your HR permissions.
            </p>
            <p className="mt-4 text-sm font-semibold text-blue-600">
              Open Employees →
            </p>
          </a>
        )}

        {canManageLeaveRequests && (
          <a
            href="/leave-requests"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-300 hover:shadow-md"
          >
            <div className="text-2xl" aria-hidden="true">
              📋
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              Employee Leave Requests
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Review employee leave applications and manage their status.
            </p>
            <p className="mt-4 text-sm font-semibold text-blue-600">
              Open Leave Requests →
            </p>
          </a>
        )}

        <a
          href="/hr/my-leave"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-300 hover:shadow-md"
        >
          <div className="text-2xl" aria-hidden="true">
            🗓️
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            My Leave
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Apply for leave as an HR staff member and track your own requests.
          </p>
          <p className="mt-4 text-sm font-semibold text-blue-600">
            Apply for Leave →
          </p>
        </a>
      </section>
    </div>
  );
}
