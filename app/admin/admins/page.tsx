"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { type FormEvent, useCallback, useEffect, useState } from "react";

type AdminAccount = {
  membership_id: string;
  user_id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  created_at: string;
};

export default function AdminAccountsPage() {
  const { data: session, status: sessionStatus } = useSession();
  const organizationRole = (
    session?.user as { organizationRole?: string } | undefined
  )?.organizationRole;
  const isOwner = organizationRole === "owner";

  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/admins", {
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load Admin accounts.");
      }

      setAdmins(data.admins);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load Admin accounts."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (sessionStatus === "authenticated" && isOwner) {
        void loadAdmins();
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [isOwner, loadAdmins, sessionStatus]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setCreating(true);

    try {
      const response = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password }),
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to create the Admin account.");
      }

      setMessage(data.message);
      setFullName("");
      setEmail("");
      setPassword("");
      await loadAdmins();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create the Admin account."
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleStatusChange(admin: AdminAccount) {
    const action = admin.is_active ? "deactivate" : "reactivate";

    if (
      !window.confirm(
        `Are you sure you want to ${action} the Admin account for ${admin.email}?`
      )
    ) {
      return;
    }

    setMessage("");
    setError("");
    setUpdatingId(admin.membership_id);

    try {
      const response = await fetch("/api/admin/admins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipId: admin.membership_id,
          isActive: !admin.is_active,
        }),
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update the Admin account.");
      }

      setMessage(data.message);
      await loadAdmins();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update the Admin account."
      );
    } finally {
      setUpdatingId(null);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

  if (sessionStatus === "loading") {
    return (
      <main className="min-h-screen bg-slate-50 px-4 pb-10 pt-24">
        <p className="mx-auto max-w-5xl text-sm text-slate-500">
          Loading Admin accounts...
        </p>
      </main>
    );
  }

  if (!isOwner) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 pb-10 pt-24">
        <div className="mx-auto max-w-5xl rounded-2xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Access Restricted</h1>
          <p className="mt-2 text-sm text-slate-600">
            Only the organization Owner can manage Admin accounts.
          </p>
          <Link
            href="/dashboard"
            className="mt-6 inline-flex rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Back to dashboard
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-10 pt-24">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-4">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
          >
            <span aria-hidden="true">←</span>
            Back to dashboard
          </Link>

          <div>
            <h1 className="text-3xl font-bold text-slate-900">
              Admin Accounts
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Give trusted people organization-wide administrative access. Admin
              accounts can manage employees, HR accounts, departments and
              organization settings.
            </p>
          </div>
        </header>

        {message && (
          <p
            role="status"
            className="rounded-lg bg-green-50 p-3 text-sm text-green-700"
          >
            {message}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold text-slate-900">
            Create Admin Account
          </h2>

          <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-3">
            <div>
              <label
                htmlFor="adminFullName"
                className="mb-2 block text-sm font-medium"
              >
                Full name
              </label>
              <input
                id="adminFullName"
                className={inputClass}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                maxLength={100}
                autoComplete="name"
                required
              />
            </div>

            <div>
              <label
                htmlFor="adminEmail"
                className="mb-2 block text-sm font-medium"
              >
                Email address
              </label>
              <input
                id="adminEmail"
                type="email"
                className={inputClass}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={150}
                autoComplete="email"
                required
              />
            </div>

            <div>
              <label
                htmlFor="adminPassword"
                className="mb-2 block text-sm font-medium"
              >
                Temporary password
              </label>
              <input
                id="adminPassword"
                type="password"
                className={inputClass}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
                required
              />
              <p className="mt-1 text-xs text-slate-500">
                Use 12–72 characters. The Admin must change it at first
                sign-in.
              </p>
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating ? "Creating..." : "Create Admin Account"}
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                Existing Admin Accounts
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {admins.length} account{admins.length === 1 ? "" : "s"} found
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadAdmins()}
              disabled={loading}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Loading Admin accounts...
            </p>
          ) : admins.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No Admin accounts have been created yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Name</th>
                    <th className="px-5 py-4 font-semibold">Email</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {admins.map((admin) => (
                    <tr
                      key={admin.membership_id}
                      className="transition hover:bg-slate-50"
                    >
                      <td className="px-5 py-4 font-medium text-slate-900">
                        {admin.full_name}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {admin.email}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            admin.is_active
                              ? "bg-green-50 text-green-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {admin.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => void handleStatusChange(admin)}
                          disabled={updatingId === admin.membership_id}
                          className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-60 ${
                            admin.is_active
                              ? "bg-red-50 text-red-700 hover:bg-red-100"
                              : "bg-green-50 text-green-700 hover:bg-green-100"
                          }`}
                        >
                          {updatingId === admin.membership_id
                            ? "Updating..."
                            : admin.is_active
                              ? "Deactivate"
                              : "Reactivate"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
