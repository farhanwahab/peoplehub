
"use client";

import { useEffect, useState, type FormEvent } from "react";

type Employee = {
  id: number;
  employee_code?: string;
  name?: string;
  email?: string;
  phone?: string | null;
  department?: string;
  designation?: string;
  joining_date?: string;
  has_photo?: boolean;
};

type EmployeePermissions = {
  view_profile: boolean;
  edit_profile: boolean;
  apply_leave: boolean;
  view_leave_requests: boolean;
};

export default function EmployeeProfilePage() {
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [permissions, setPermissions] =
    useState<EmployeePermissions | null>(null);
  const [phone, setPhone] = useState("");
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const response = await fetch("/api/employee/profile", {
          cache: "no-store",
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to load your profile.");
        }

        if (active) {
          setEmployee(data.employee);
          setPermissions(data.permissions);
          setPhone(data.employee.phone ?? "");
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load your profile."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, []);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setSaveError("");

    try {
      const response = await fetch("/api/employee/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to save your profile.");
      }

      setEmployee(data.employee);
      setPhone(data.employee.phone ?? "");
      setEditing(false);
      setMessage(data.message || "Profile updated successfully.");
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Unable to save your profile."
      );
    } finally {
      setSaving(false);
    }
  }

  function displayValue(value: unknown) {
    return value === null || value === undefined || value === ""
      ? "Not provided"
      : String(value);
  }

  if (loading) {
    return <main className="p-8 text-slate-600">Loading your profile...</main>;
  }

  if (error || !employee) {
    return (
      <main className="p-8">
        <section className="rounded-xl border border-red-200 bg-white p-6">
          <h1 className="text-xl font-bold text-slate-900">
            Unable to load profile
          </h1>
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error || "Your employee profile could not be found."}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-white"
          >
            Try again
          </button>
        </section>
      </main>
    );
  }

  if (!permissions?.view_profile) {
    return (
      <main className="p-8">
        <section className="rounded-xl border border-amber-200 bg-white p-6">
          <h1 className="text-xl font-bold text-slate-900">Access restricted</h1>
          <p className="mt-2 text-sm text-slate-600">
            You do not have permission to view your profile.
          </p>
        </section>
      </main>
    );
  }

  const fields: [string, unknown][] = [
    ["Employee ID", employee.employee_code ?? employee.id],
    ["Full Name", employee.name],
    ["Email", employee.email],
    ["Phone", employee.phone],
    ["Department", employee.department],
    ["Designation", employee.designation],
    [
      "Joining Date",
      employee.joining_date
        ? String(employee.joining_date).slice(0, 10)
        : undefined,
    ],
  ];

  return (
    <main className="min-h-screen px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8">
          <p className="text-sm font-semibold text-blue-600">
            Employee Workspace
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">My Profile</h1>
          <p className="mt-2 text-sm text-slate-500">
            View your personal and employment details.
          </p>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-blue-100 text-2xl font-bold text-blue-700">
              {(employee.name?.trim().charAt(0) || "E").toUpperCase()}
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {displayValue(employee.name)}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {displayValue(employee.designation)}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {displayValue(employee.employee_code ?? employee.id)}
              </p>
            </div>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Personal & Employment Details
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {permissions.edit_profile
                  ? "You can update your phone number. Employment details are read-only."
                  : "Your profile is currently read-only."}
              </p>
            </div>

            {permissions.edit_profile && !editing && (
              <button
                type="button"
                onClick={() => {
                  setPhone(employee.phone ?? "");
                  setMessage("");
                  setSaveError("");
                  setEditing(true);
                }}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Edit Profile
              </button>
            )}
          </div>

          {message && (
            <p role="status" className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
              {message}
            </p>
          )}

          {saveError && (
            <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {saveError}
            </p>
          )}

          {editing && permissions.edit_profile ? (
            <form onSubmit={saveProfile} className="mt-5 space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                {fields.map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-slate-50 p-4">
                    <p className="text-sm text-slate-500">{label}</p>
                    {label === "Phone" ? (
                      <input
                        type="tel"
                        inputMode="numeric"
                        value={phone}
                        onChange={(event) =>
                          setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))
                        }
                        maxLength={10}
                        pattern="[0-9]{10}"
                        required
                        autoComplete="tel"
                        placeholder="Enter 10-digit phone number"
                        className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    ) : (
                      <p className="mt-1 break-words font-semibold text-slate-900">
                        {displayValue(value)}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhone(employee.phone ?? "");
                    setEditing(false);
                    setMessage("");
                    setSaveError("");
                  }}
                  disabled={saving}
                  className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <dl className="mt-5 grid gap-5 sm:grid-cols-2">
              {fields.map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-4">
                  <dt className="text-sm text-slate-500">{label}</dt>
                  <dd className="mt-1 break-words font-semibold text-slate-900">
                    {displayValue(value)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
    </main>
  );
}
