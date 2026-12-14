
"use client";
import Link from "next/link";

import { useCallback, useEffect, useState } from "react";


type Department = {
  id: number;
  name: string;
  is_active: boolean;
};

type Designation = {
  id: number;
  department_id: number;
  name: string;
  is_active: boolean;
};

export default function DesignationsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);

  const [selectedDepartmentId, setSelectedDepartmentId] = useState("");
  const [filterDepartmentId, setFilterDepartmentId] = useState("");

  const [designationName, setDesignationName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] =
    useState<number | null>(null);

  const [editingDesignationId, setEditingDesignationId] =
    useState<number | null>(null);
  const [editDesignationName, setEditDesignationName] = useState("");
  const [editDesignationError, setEditDesignationError] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Fetch departments belonging to the active organization
  const fetchDepartments = useCallback(async () => {
    const response = await fetch("/api/departments");
    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || "Unable to load departments.");
    }

    setDepartments(data.departments ?? []);
  }, []);

  // Fetch designations, optionally filtered by department
  const fetchDesignations = useCallback(async () => {
    const params = new URLSearchParams();

    if (filterDepartmentId) {
      params.set("departmentId", filterDepartmentId);
    }

    const response = await fetch(
      `/api/department-designations?${params.toString()}`
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || "Unable to load designations.");
    }

    setDesignations(data.designations ?? []);
  }, [filterDepartmentId]);

  // Initial loading and department-filter changes
  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        setLoading(true);
        setError("");

        await fetchDepartments();
        await fetchDesignations();
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadData();

    return () => {
      cancelled = true;
    };
  }, [fetchDepartments, fetchDesignations]);

  // Add a designation
  const handleAddDesignation = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const name = designationName.trim();

    if (!selectedDepartmentId) {
      setError("Please select a department.");
      return;
    }

    if (name.length < 2) {
      setError("Designation name must contain at least 2 characters.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await fetch("/api/department-designations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          department_id: Number(selectedDepartmentId),
          name,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to add designation.");
      }

      setDesignationName("");
      setFilterDepartmentId(selectedDepartmentId);
      setSuccess("Designation added successfully.");

      // Refresh the list for the newly selected department
      if (filterDepartmentId === selectedDepartmentId) {
        await fetchDesignations();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  };

  // Search by designation name or ID
  const filteredDesignations = designations.filter((designation) => {
    const query = searchQuery.trim().toLowerCase();

    if (!query) return true;

    return (
      designation.name.toLowerCase().includes(query) ||
      String(designation.id).includes(query)
    );
  });

  // Start editing
  const handleStartEdit = (designation: Designation) => {
    setEditingDesignationId(designation.id);
    setEditDesignationName(designation.name);
    setEditDesignationError("");
    setError("");
    setSuccess("");
  };

  // Cancel editing
  const handleCancelEdit = () => {
    setEditingDesignationId(null);
    setEditDesignationName("");
    setEditDesignationError("");
    setError("");
  };

  // Save edited designation
  const handleSaveEdit = async (designationId: number) => {
    const name = editDesignationName.trim();

    if (name.length < 2) {
      setEditDesignationError(
        "Designation name must contain at least 2 characters."
      );
      return;
    }

    setEditDesignationError("");

    try {
      setUpdating(true);
      setError("");
      setSuccess("");

      const response = await fetch("/api/department-designations", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: designationId,
          name,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update designation.");
      }

      setEditingDesignationId(null);
      setEditDesignationName("");
      setEditDesignationError("");
      setSuccess("Designation renamed successfully.");

      await fetchDesignations();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setUpdating(false);
    }
  };

  // Deactivate or reactivate a designation
  const handleToggleDesignationStatus = async (
    designation: Designation
  ) => {
    const newStatus = !designation.is_active;
    const action = newStatus ? "reactivate" : "deactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} the ${designation.name} designation?`
    );

    if (!confirmed) return;

    try {
      setUpdatingStatusId(designation.id);
      setError("");
      setSuccess("");

      const response = await fetch("/api/department-designations", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: designation.id,
          is_active: newStatus,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || `Unable to ${action} designation.`
        );
      }

      setSuccess(
        `Designation ${newStatus ? "reactivated" : "deactivated"} successfully.`
      );

      await fetchDesignations();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-5xl">

        {/* Page heading */}
       <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
  <div>
    <h1 className="text-2xl font-bold text-gray-900">
      Designation Management
    </h1>
    <p className="mt-2 text-sm text-gray-600">
      Create and manage designations within your departments.
    </p>
  </div>

  <Link
    href="/dashboard"
    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
  >
    Back to Dashboard
  </Link>
</div>
        {/* Global error */}
        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Success message */}
        {success && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {success}
          </div>
        )}

        {/* Add designation */}
        <section className="mb-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Add Designation
          </h2>

          <form
            onSubmit={handleAddDesignation}
            className="flex flex-col gap-3"
          >
            <select
              value={selectedDepartmentId}
              onChange={(event) => {
                setSelectedDepartmentId(event.target.value);
                setError("");
                setSuccess("");
              }}
              className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Select department</option>

              {departments
                .filter((department) => department.is_active)
                .map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
            </select>

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={designationName}
                onChange={(event) =>
                  setDesignationName(event.target.value)
                }
                placeholder="Enter designation name"
                maxLength={100}
                className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />

              <button
                type="submit"
                disabled={
                  saving ||
                  !selectedDepartmentId ||
                  !designationName.trim()
                }
                className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Adding..." : "Add Designation"}
              </button>
            </div>
          </form>
        </section>

        {/* Designation directory */}
        <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">

          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-gray-900">
              Existing Designations
            </h2>

            <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-600">
              {designations.length} total
            </span>
          </div>

          {/* Department filter */}
          <div className="mb-4">
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Filter by department
            </label>

            <select
              value={filterDepartmentId}
              onChange={(event) => {
                setFilterDepartmentId(event.target.value);
                setEditingDesignationId(null);
                setEditDesignationError("");
                setError("");
                setSuccess("");
              }}
              className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">All departments</option>

              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                  {!department.is_active ? " (Inactive)" : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Search */}
          <div className="mb-5">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search by designation name or ID..."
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
              Search using a designation name or its ID.
            </p>
          </div>

          {/* List */}
          {loading ? (
            <p className="py-8 text-center text-sm text-gray-500">
              Loading designations...
            </p>
          ) : filteredDesignations.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">
              No designations found.
            </p>
          ) : (
            <div className="divide-y divide-gray-100">

              {filteredDesignations.map((designation) => {
                const department = departments.find(
                  (item) => item.id === designation.department_id
                );

                return (
                  <div
                    key={designation.id}
                    className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                  >

                    {/* Designation information */}
                    <div className="flex-1">

                      {editingDesignationId === designation.id ? (
                        <div className="w-full max-w-md">
                          <input
                            type="text"
                            value={editDesignationName}
                            onChange={(event) => {
                              setEditDesignationName(event.target.value);
                              setEditDesignationError("");
                            }}
                            maxLength={100}
                            autoFocus
                            aria-invalid={!!editDesignationError}
                            className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 ${
                              editDesignationError
                                ? "border-red-500 focus:border-red-500 focus:ring-red-100"
                                : "border-gray-300 focus:border-blue-500 focus:ring-blue-100"
                            }`}
                          />

                          {editDesignationError && (
                            <p className="mt-1 text-xs text-red-600">
                              {editDesignationError}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="font-medium text-gray-900">
                          {designation.name}
                        </p>
                      )}

                      <p className="mt-1 text-xs text-gray-500">
                        Department: {department?.name ?? "Unknown"}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        Designation ID: {designation.id}
                      </p>
                    </div>

                    {/* Status and actions */}
                    <div className="flex flex-wrap items-center gap-2">

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          designation.is_active
                            ? "bg-green-100 text-green-700"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {designation.is_active
                          ? "Designation Active"
                          : "Designation Inactive"}
                      </span>

                      {department && !department.is_active && (
                        <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-medium text-orange-700">
                          Department Inactive
                        </span>
                      )}

                      {editingDesignationId === designation.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleSaveEdit(designation.id)
                            }
                            disabled={
                              updating ||
                              !editDesignationName.trim()
                            }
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
                            onClick={() =>
                              handleStartEdit(designation)
                            }
                            disabled={
                              editingDesignationId !== null ||
                              updatingStatusId !== null
                            }
                            className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleToggleDesignationStatus(designation)
                            }
                            disabled={
                              editingDesignationId !== null ||
                              updatingStatusId !== null
                            }
                            className={`rounded-lg px-3 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50 ${
                              designation.is_active
                                ? "border border-red-200 text-red-600 hover:bg-red-50"
                                : "border border-green-200 text-green-700 hover:bg-green-50"
                            }`}
                          >
                            {updatingStatusId === designation.id
                              ? "Updating..."
                              : designation.is_active
                                ? "Deactivate"
                                : "Reactivate"}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
