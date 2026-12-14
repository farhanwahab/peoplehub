
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";


type HRPermissions = {
  view_employees: boolean;
  create_employees: boolean;
  edit_employees: boolean;
  delete_employees: boolean;
  manage_employee_documents: boolean;
  manage_employee_permissions: boolean;
  manage_leave_requests: boolean;
};

type HRUser = {
  user_id: number;
  membership_id: number;
  legacy_hr_id: number | null;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
  permissions: HRPermissions;
  created_at: string;
};

export default function HRUsersPage() {
  const [users, setUsers] = useState<HRUser[]>([]);
  const [fullName, setFullName] = useState("");
const [email, setEmail] = useState("");
const [password, setPassword] = useState("");

const [phone, setPhone] = useState("");
const [designation, setDesignation] = useState("HR Executive");
const [salary, setSalary] = useState("");
const [joiningDate, setJoiningDate] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/hr-users");
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load HR accounts.");
      }

      setUsers(data.users);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load HR accounts."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
  let cancelled = false;

  async function fetchUsers() {
    setError("");

    try {
      const response = await fetch("/api/admin/hr-users");
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load HR accounts.");
      }

      if (!cancelled) {
        setUsers(data.users);
      }
    } catch (err) {
      if (!cancelled) {
        setError(
          err instanceof Error ? err.message : "Unable to load HR accounts."
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void fetchUsers();

  return () => {
    cancelled = true;
  };
}, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setSaving(true);

    try {
      const response = await fetch("/api/admin/hr-users/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
  fullName,
  email,
  password,
  phone,
  designation,
  salary,
  joiningDate,
}),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to create account.");
      }

      setMessage("HR account created successfully.");
      setFullName("");
setEmail("");
setPassword("");
setPhone("");
setDesignation("HR Executive");
setSalary("");
setJoiningDate("");
await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create account."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(user: HRUser) {
    const action = user.is_active ? "deactivate" : "reactivate";

    if (!window.confirm(`Are you sure you want to ${action} ${user.email}?`)) {
      return;
    }

    setMessage("");
    setError("");
    setUpdatingId(user.membership_id);

    try {
      const response = await fetch("/api/admin/hr-users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipId: user.membership_id,
          isActive: !user.is_active,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update account.");
      }

      setMessage(`Account ${action}d successfully.`);
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update account."
      );
    } finally {
      setUpdatingId(null);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";
const filteredUsers = users.filter((user) => {
  const query = searchTerm.trim().toLowerCase();

  return (
    user.full_name.toLowerCase().includes(query) ||
    user.email.toLowerCase().includes(query) ||
    user.role.toLowerCase().includes(query)
  );
});
  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-10 pt-24">
      <div className="mx-auto max-w-6xl space-y-8">

<header className="space-y-4">
  <Link
    href="/"

className="fixed left-4 top-4 z-50 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-lg backdrop-blur transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
  >
    <span aria-hidden="true">←</span>
    Back to PeopleHub
  </Link>

  <div>
    <h1 className="text-3xl font-bold text-slate-900">
      HR Account Management
    </h1>
    <p className="mt-2 text-sm text-slate-500">
      Create accounts and manage HR access to PeopleHub.
    </p>
  </div>
</header>


        {message && (
          <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
            {message}
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold text-slate-900">
            Create HR Account
          </h2>

          <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="fullName" className="mb-2 block text-sm font-medium">
                Full name
              </label>
              <input
                id="fullName"
                className={inputClass}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                maxLength={100}
                autoComplete="name"
                required
              />
            </div>

            <div>
              <label htmlFor="email" className="mb-2 block text-sm font-medium">
                Email address
              </label>
              <input
                id="email"
                type="email"
                className={inputClass}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={255}
                autoComplete="email"
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-2 block text-sm font-medium">
                Temporary password
              </label>
              <input
                id="password"
                type="password"
                className={inputClass}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={10}
                maxLength={72}
                autoComplete="new-password"
                required
              />
              <p className="mt-1 text-xs text-slate-500">
                Use 10–72 characters.
              </p>
            </div>


<div>
  <label htmlFor="phone" className="mb-2 block text-sm font-medium">
    Phone number
  </label>
  <input
    id="phone"
    type="tel"
    inputMode="numeric"
    className={inputClass}
    value={phone}
    onChange={(event) =>
      setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))
    }
    maxLength={10}
    pattern="[0-9]{10}"
    autoComplete="tel"
    placeholder="Enter 10-digit phone number"
    required
  />
</div>


<div>
  <label htmlFor="designation" className="mb-2 block text-sm font-medium">
    Designation
  </label>
  <input
    id="designation"
    className={inputClass}
    value={designation}
    onChange={(event) => setDesignation(event.target.value)}
    maxLength={100}
    required
  />
</div>


<div>
  <label htmlFor="salary" className="mb-2 block text-sm font-medium">
    Salary
  </label>
  <input
    id="salary"
    type="text"
    inputMode="decimal"
    className={inputClass}
    value={salary}
    onChange={(event) => {
      const value = event.target.value;

      if (/^\d*\.?\d{0,2}$/.test(value)) {
        setSalary(value);
      }
    }}
    placeholder="Enter salary"
    required
  />
</div>


<div>
  <label htmlFor="joiningDate" className="mb-2 block text-sm font-medium">
    Joining date
  </label>
  <input
    id="joiningDate"
    type="date"
    className={inputClass}
    value={joiningDate}
    onChange={(event) => setJoiningDate(event.target.value)}
    required
  />
</div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? "Creating..." : "Create HR Account"}
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                Existing HR Accounts
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {users.length} account{users.length === 1 ? "" : "s"} registered
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadUsers()}
              disabled={loading}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
            >
              Refresh
            </button>
          </div>


<div className="mb-5">
  <input
    type="search"
    value={searchTerm}
    onChange={(event) => setSearchTerm(event.target.value)}
    placeholder="Search by name, email, or role..."
    aria-label="Search HR accounts by name, email, or role"
    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
  />
</div>

{loading ? (
  <p className="py-8 text-center text-sm text-slate-500">
    Loading HR accounts...
  </p>
) : filteredUsers.length === 0 ? (
  <p className="py-8 text-center text-sm text-slate-500">
    {users.length === 0
      ? "No HR accounts found."
      : "No HR accounts match your search."}
  </p>
) : (
  <div className="overflow-x-auto rounded-xl border border-slate-200">
    <table className="w-full min-w-[700px] text-left text-sm">
      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
        <tr>
          <th className="px-5 py-4 font-semibold">Name</th>
          <th className="px-5 py-4 font-semibold">Email</th>
          <th className="px-5 py-4 font-semibold">Role</th>
          <th className="px-5 py-4 font-semibold">Status</th>
          <th className="px-5 py-4 text-right font-semibold">Actions</th>
        </tr>
      </thead>

      <tbody className="divide-y divide-slate-100">
        {filteredUsers.map((user) => (
          <tr key={user.membership_id} className="transition hover:bg-slate-50">
            <td className="px-5 py-4 font-medium text-slate-900">
              {user.full_name}
            </td>

            <td className="px-5 py-4 text-slate-600">
              {user.email}
            </td>

            <td className="px-5 py-4 capitalize text-slate-600">
              {user.role}
            </td>

            <td className="px-5 py-4">
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                  user.is_active
                    ? "bg-green-50 text-green-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {user.is_active ? "Active" : "Inactive"}
              </span>
            </td>

            <td className="px-5 py-4 text-right">
              <button
                type="button"
                onClick={() => void handleStatusChange(user)}
                disabled={updatingId === user.membership_id}
                className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-60 ${
                  user.is_active
                    ? "bg-red-50 text-red-700 hover:bg-red-100"
                    : "bg-green-50 text-green-700 hover:bg-green-100"
                }`}
              >
                {updatingId === user.membership_id
                  ? "Updating..."
                  : user.is_active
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
