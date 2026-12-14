
"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Department = {
  id: number;
  name: string;
  is_active: boolean;
};

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [departmentName, setDepartmentName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [editingDepartmentId, setEditingDepartmentId] = useState<number | null>(null);
  const [editDepartmentName, setEditDepartmentName] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchDepartments = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/departments");
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load departments.");
      }

      setDepartments(data.departments ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Defer the initial fetch so the effect body itself does not call
    // setState synchronously.
    const timeoutId = window.setTimeout(() => {
      void fetchDepartments();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [fetchDepartments]);

  const handleAddDepartment = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const name = departmentName.trim();

    if (name.length < 2) {
      setError("Department name must contain at least 2 characters.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await fetch("/api/departments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to add department.");
      }

      setDepartmentName("");
      setSuccess("Department added successfully.");

      await fetchDepartments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStartEdit = (department: Department) => {
    setEditingDepartmentId(department.id);
    setEditDepartmentName(department.name);
    setError("");
    setSuccess("");
  };

  const handleCancelEdit = () => {
    setEditingDepartmentId(null);
    setEditDepartmentName("");
    setError("");
  };

  const handleSaveEdit = async (departmentId: number) => {
    const name = editDepartmentName.trim();

    if (name.length < 2) {
      setError("Department name must contain at least 2 characters.");
      return;
    }

    try {
      setUpdating(true);
      setError("");
      setSuccess("");

      const response = await fetch("/api/departments", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: departmentId,
          name,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update department.");
      }

      setEditingDepartmentId(null);
      setEditDepartmentName("");
      setSuccess("Department renamed successfully.");

      await fetchDepartments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setUpdating(false);
    }
  };


const handleToggleDepartmentStatus = async (department: Department) => {
  const newStatus = !department.is_active;

  const action = newStatus ? "reactivate" : "deactivate";

  const confirmed = window.confirm(
    `Are you sure you want to ${action} the ${department.name} department?`
  );

  if (!confirmed) return;

  try {
    setUpdatingStatusId(department.id);
    setError("");
    setSuccess("");

    const response = await fetch("/api/departments", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: department.id,
        is_active: newStatus,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || `Unable to ${action} department.`);
    }

    setSuccess(
      `Department ${newStatus ? "reactivated" : "deactivated"} successfully.`
    );

    await fetchDepartments();
  } catch (err) {
    setError(
      err instanceof Error ? err.message : "Something went wrong."
    );
  } finally {
    setUpdatingStatusId(null);
  }
};
const filteredDepartments = departments.filter((department) => {
  const query = searchQuery.trim().toLowerCase();

  if (!query) return true;

  return (
    department.name.toLowerCase().includes(query) ||
    String(department.id).includes(query)
  );
});


  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
  <div>
    <h1 className="text-2xl font-bold text-gray-900">
      Department Management
    </h1>
    <p className="mt-2 text-sm text-gray-600">
      Create and manage the departments in your organization.
    </p>
  </div>

  <Link
    href="/dashboard"
    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
  >
    Back to Dashboard
  </Link>
</div>

        <section className="mb-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Add Department
          </h2>

          <form
            onSubmit={handleAddDepartment}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <input
              type="text"
              value={departmentName}
              onChange={(event) => setDepartmentName(event.target.value)}
              placeholder="Enter department name"
              maxLength={100}
              className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            <button
              type="submit"
              disabled={saving || !departmentName.trim()}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Adding..." : "Add Department"}
            </button>
          </form>
        </section>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {success}
          </div>
        )}

        <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">
              Departments
            </h2>

            <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-600">
              {departments.length} total
            </span>
          </div>


<div className="mb-5">
  <div className="relative">
    <input
      type="text"
      value={searchQuery}
      onChange={(event) => setSearchQuery(event.target.value)}
      placeholder="Search by department name or ID..."
      className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
    />

    {searchQuery && (
      <button
        type="button"
        onClick={() => setSearchQuery("")}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500 hover:text-gray-800"
      >
        Clear
      </button>
    )}
  </div>

  <p className="mt-2 text-xs text-gray-500">
    Search using a department name or its ID.
  </p>
</div>


          {loading ? (
            <p className="py-8 text-center text-sm text-gray-500">
              Loading departments...
            </p>
         ) : filteredDepartments.length === 0 ? (
  <p className="py-8 text-center text-sm text-gray-500">
    No departments found matching &quot;{searchQuery}&quot;.
  </p>
) : (
  <div className="divide-y divide-gray-100">
              {filteredDepartments.map((department) => (
                <div
                  key={department.id}
                  className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                >
                  <div className="flex-1">
                    {editingDepartmentId === department.id ? (
                      <input
                        type="text"
                        value={editDepartmentName}
                        onChange={(event) =>
                          setEditDepartmentName(event.target.value)
                        }
                        maxLength={100}
                        autoFocus
                        className="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    ) : (
                      <p className="font-medium text-gray-900">
                        {department.name}
                      </p>
                    )}

                    <p className="mt-1 text-xs text-gray-500">
                      Department ID: {department.id}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        department.is_active
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {department.is_active ? "Active" : "Inactive"}
                    </span>

                    {editingDepartmentId === department.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(department.id)}
                          disabled={updating || !editDepartmentName.trim()}
                          className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {updating ? "Saving..." : "Save"}
                        </button>

                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          disabled={updating}
                          className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      
<>
  <button
    type="button"
    onClick={() => handleStartEdit(department)}
    disabled={editingDepartmentId !== null || updatingStatusId !== null}
    className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
  >
    Edit
  </button>

  <button
    type="button"
    onClick={() => handleToggleDepartmentStatus(department)}
    disabled={
      editingDepartmentId !== null ||
      updatingStatusId !== null
    }
    className={`rounded-lg px-3 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50 ${
      department.is_active
        ? "border border-red-200 text-red-600 hover:bg-red-50"
        : "border border-green-200 text-green-700 hover:bg-green-50"
    }`}
  >
    {updatingStatusId === department.id
      ? "Updating..."
      : department.is_active
        ? "Deactivate"
        : "Reactivate"}
  </button>
</>

                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
