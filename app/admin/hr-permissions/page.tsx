
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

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

const PERMISSION_OPTIONS: {
  key: keyof HRPermissions;
  label: string;
  description: string;
}[] = [
  {
    key: "view_employees",
    label: "View employees",
    description: "View assigned employee records",
  },
  {
    key: "create_employees",
    label: "Create employees",
    description: "Add new employee records",
  },
  {
    key: "edit_employees",
    label: "Edit employees",
    description: "Modify assigned employee details",
  },
  {
    key: "delete_employees",
    label: "Delete employees",
    description: "Delete assigned employee records",
  },
  {
    key: "manage_employee_documents",
    label: "Manage documents",
    description: "Upload and manage employee documents",
  },
  {
    key: "manage_employee_permissions",
    label: "Manage employee permissions",
    description: "Control actions employees may perform",
  },
  {
    key: "manage_leave_requests",
    label: "Manage leave requests",
    description: "Review and decide leave applications",
  },
];

const DEFAULT_PERMISSIONS: HRPermissions = {
  view_employees: false,
  create_employees: false,
  edit_employees: false,
  delete_employees: false,
  manage_employee_documents: false,
  manage_employee_permissions: false,
  manage_leave_requests: false,
};

function normalizePermissions(
  permissions?: Partial<HRPermissions> | null
): HRPermissions {
  return {
    ...DEFAULT_PERMISSIONS,
    ...(permissions ?? {}),
  };
}

export default function HRPermissionsPage() {
  const [users, setUsers] = useState<HRUser[]>([]);
  const [drafts, setDrafts] = useState<
    Record<number, HRPermissions>
  >({});

  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [confirmUser, setConfirmUser] =
    useState<HRUser | null>(null);

  const [searchTerm, setSearchTerm] = useState("");

  // This stores the HR membership ID, not the global user ID.
  const [expandedMembershipId, setExpandedMembershipId] =
    useState<number | null>(null);
const [selectedMembershipId, setSelectedMembershipId] =
  useState<number | null>(null);
  // Load HR accounts belonging to the active organization.
  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/hr-users");
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load HR accounts."
        );
      }

      const loadedUsers: HRUser[] = data.users ?? [];

      setUsers(loadedUsers);
      setDrafts({});

      // Read the selected membership ID from the URL.
      const params = new URLSearchParams(window.location.search);
const membershipIdParam = params.get("membershipId");

if (membershipIdParam) {
  const requestedMembershipId = Number(membershipIdParam);

  if (
    Number.isSafeInteger(requestedMembershipId) &&
    requestedMembershipId > 0
  ) {
    const selectedAccount = loadedUsers.find(
      (user) =>
        user.membership_id === requestedMembershipId
    );

    if (selectedAccount) {
      setSelectedMembershipId(requestedMembershipId);
      setExpandedMembershipId(requestedMembershipId);
    } else {
      setSelectedMembershipId(null);
      setExpandedMembershipId(null);
      setError(
        "The selected HR account was not found in this organization."
      );
    }
  } else {
    setSelectedMembershipId(null);
    setExpandedMembershipId(null);
    setError("Invalid HR membership ID.");
  }
} else {
  setSelectedMembershipId(null);
  setExpandedMembershipId(null);
}
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load HR accounts."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadUsers();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadUsers]);

  // Return the current draft permissions or saved permissions.
  function getPermissions(user: HRUser): HRPermissions {
    return (
      drafts[user.membership_id] ??
      normalizePermissions(user.permissions)
    );
  }

  // Check whether the user has modified any permission.
  function hasChanges(user: HRUser): boolean {
    const current = normalizePermissions(user.permissions);
    const draft = getPermissions(user);

    return PERMISSION_OPTIONS.some(
      (option) => current[option.key] !== draft[option.key]
    );
  }

  // Update a permission checkbox.
  function updatePermission(
    user: HRUser,
    key: keyof HRPermissions,
    checked: boolean
  ) {
    setDrafts((current) => ({
      ...current,
      [user.membership_id]: {
        ...getPermissions(user),
        [key]: checked,
      },
    }));

    setMessage("");
    setError("");
  }

  // Save permissions using the HR membership ID.
  async function savePermissions(user: HRUser) {
    const permissions = getPermissions(user);

    setSavingId(user.membership_id);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/hr-users", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          membershipId: user.membership_id,
          permissions,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to save permissions."
        );
      }

      setMessage(
        `Permissions updated for ${user.full_name}.`
      );

      setConfirmUser(null);

      // Reload saved permissions.
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save permissions."
      );
    } finally {
      setSavingId(null);
    }
  }

  // Discard unsaved permission changes.
  function cancelChanges(user: HRUser) {
    setDrafts((current) => {
      const next = { ...current };
      delete next[user.membership_id];
      return next;
    });

    setConfirmUser(null);
    setError("");
  }

  // Search HR accounts.
  const filteredUsers = users.filter((user) => {
  const query = searchTerm.trim().toLowerCase();

  const matchesSearch =
    user.full_name.toLowerCase().includes(query) ||
    user.email.toLowerCase().includes(query) ||
    user.role.toLowerCase().includes(query);

  const matchesSelectedAccount =
    selectedMembershipId === null ||
    user.membership_id === selectedMembershipId;

  return matchesSearch && matchesSelectedAccount;
});

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">

        {/* Page heading */}
        <div className="mb-6 pt-14">
          <Link
            href="/"
            className="fixed left-4 top-4 z-50 inline-flex rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-md transition hover:bg-slate-100"
          >
            ← Back to PeopleHub
          </Link>

          <h1 className="text-2xl font-bold text-slate-900">
            HR Permissions
          </h1>

          <p className="mt-2 text-sm text-slate-600">
            Control what each HR account is allowed to do.
            Changes are not saved until you review and confirm them.
          </p>
        </div>

        {/* Success message */}
        {message && (
          <p
            role="status"
            className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
          >
            {message}
          </p>
        )}

        {/* Error message */}
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {error}
          </p>
        )}

        {/* Refresh button */}
        <div className="mb-5 flex justify-end">
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading || savingId !== null}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            Refresh accounts
          </button>
        </div>

        {/* Search */}
        <div className="mb-5">
          <input
            type="search"
            value={searchTerm}
            onChange={(event) =>
              setSearchTerm(event.target.value)
            }
            placeholder="Search HR accounts by name, email, or role..."
            aria-label="Search HR accounts"
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {/* HR account list */}
        {loading ? (
          <p className="rounded-xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
            Loading HR accounts...
          </p>
        ) : filteredUsers.length === 0 ? (
          <p className="rounded-xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
            {users.length === 0
              ? "No HR accounts found."
              : "No HR accounts match your search."}
          </p>
        ) : (
          <div className="space-y-4">
            {filteredUsers.map((user) => {
              const permissions = getPermissions(user);
              const changed = hasChanges(user);

              const isExpanded =
                expandedMembershipId === user.membership_id;

              return (
                <section
                  key={user.membership_id}
                  className={`rounded-xl border bg-white p-5 shadow-sm ${
                    isExpanded
                      ? "border-blue-300 ring-1 ring-blue-100"
                      : "border-slate-200"
                  }`}
                >
                  {/* Account information */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-semibold text-slate-900">
                        {user.full_name}
                      </h2>

                      <p className="text-sm text-slate-500">
                        {user.email}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="inline-flex rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700">
                          HR ACCOUNT
                        </span>

                        <span
                          className={`text-xs font-medium ${
                            user.is_active
                              ? "text-green-700"
                              : "text-red-600"
                          }`}
                        >
                          {user.is_active ? "Active" : "Inactive"}
                        </span>
                      </div>

                      {changed && (
                        <span className="mt-2 inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                          Unsaved changes
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedMembershipId(
                          isExpanded
                            ? null
                            : user.membership_id
                        )
                      }
                      aria-expanded={isExpanded}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      {isExpanded
                        ? "Hide Permissions"
                        : "Manage Permissions"}
                    </button>
                  </div>

                  {/* Permission controls */}
                  {isExpanded && (
                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <h3 className="font-medium text-slate-900">
                        Manage Permissions
                      </h3>

                      <p className="mt-1 text-sm text-slate-500">
                        Select permissions, then review and confirm
                        your changes.
                      </p>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {PERMISSION_OPTIONS.map((option) => (
                          <label
                            key={option.key}
                            className={`flex items-start gap-3 rounded-lg border border-slate-200 p-3 ${
                              !user.is_active
                                ? "cursor-not-allowed opacity-60"
                                : "cursor-pointer hover:bg-slate-50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(
                                permissions[option.key]
                              )}
                              disabled={
                                !user.is_active ||
                                savingId !== null
                              }
                              onChange={(event) =>
                                updatePermission(
                                  user,
                                  option.key,
                                  event.target.checked
                                )
                              }
                              className="mt-1 h-4 w-4 rounded border-slate-300"
                            />

                            <span>
                              <span className="block text-sm font-medium text-slate-800">
                                {option.label}
                              </span>

                              <span className="mt-1 block text-xs text-slate-500">
                                {option.description}
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>

                      {/* Save and discard */}
                      {changed && (
                        <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                          <button
                            type="button"
                            onClick={() => cancelChanges(user)}
                            disabled={savingId !== null}
                            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Discard changes
                          </button>

                          <button
                            type="button"
                            onClick={() => setConfirmUser(user)}
                            disabled={savingId !== null}
                            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                          >
                            Save Changes
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation modal */}
      {confirmUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-permissions-title"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2
              id="confirm-permissions-title"
              className="text-xl font-bold text-slate-900"
            >
              Confirm permission changes
            </h2>

            <p className="mt-2 text-sm text-slate-600">
              Review the changes for{" "}
              <strong>{confirmUser.full_name}</strong> before
              saving them.
            </p>

            <div className="mt-4 space-y-4">
              {(["grant", "revoke"] as const).map((action) => {
                const changes = PERMISSION_OPTIONS.filter(
                  (option) => {
                    const wasAllowed = Boolean(
                      normalizePermissions(
                        confirmUser.permissions
                      )[option.key]
                    );

                    const willBeAllowed = Boolean(
                      getPermissions(confirmUser)[option.key]
                    );

                    return action === "grant"
                      ? !wasAllowed && willBeAllowed
                      : wasAllowed && !willBeAllowed;
                  }
                );

                if (changes.length === 0) return null;

                return (
                  <div key={action}>
                    <h3
                      className={`text-sm font-semibold ${
                        action === "grant"
                          ? "text-green-700"
                          : "text-red-700"
                      }`}
                    >
                      {action === "grant"
                        ? "Permissions to grant"
                        : "Permissions to revoke"}
                    </h3>

                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                      {changes.map((option) => (
                        <li key={option.key}>
                          {option.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>

            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              These changes will take effect after you confirm
              and save.
            </p>

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmUser(null)}
                disabled={savingId !== null}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Go Back
              </button>

              <button
                type="button"
                onClick={() => void savePermissions(confirmUser)}
                disabled={savingId !== null}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {savingId === confirmUser.membership_id
                  ? "Saving..."
                  : "Confirm and Save"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
