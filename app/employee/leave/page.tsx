
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type EmployeePermissions = {
  view_profile: boolean;
  edit_profile: boolean;
  apply_leave: boolean;
  view_leave_requests: boolean;
};

type LeaveRequest = {
  id: number;
  leave_type: "Annual" | "Sick" | "Personal" | "Unpaid";
  start_date: string;
  end_date: string;
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
  reviewer_comment?: string | null;
  created_at: string;
};

type LeaveForm = {
  leave_type: LeaveRequest["leave_type"];
  start_date: string;
  end_date: string;
  reason: string;
};

const EMPTY_LEAVE_FORM: LeaveForm = {
  leave_type: "Annual",
  start_date: "",
  end_date: "",
  reason: "",
};

export default function EmployeeLeavePage() {
  const [permissions, setPermissions] =
    useState<EmployeePermissions | null>(null);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [form, setForm] = useState<LeaveForm>({ ...EMPTY_LEAVE_FORM });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  const loadLeaveRequests = useCallback(async () => {
    setRefreshing(true);
    setLoadError("");

    try {
      const response = await fetch("/api/employee/leave", {
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load leave requests.");
      }

      setRequests(data.leaveRequests ?? []);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Unable to load leave requests."
      );
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadPermissions() {
      try {
        const response = await fetch("/api/employee/permissions", {
          cache: "no-store",
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to load employee permissions.");
        }

        if (active) {
          setPermissions(data.permissions);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load employee permissions."
          );
        } 
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPermissions();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
  if (!permissions?.view_leave_requests) return;

  const timer = window.setTimeout(() => {
    void loadLeaveRequests();
  }, 0);

  return () => window.clearTimeout(timer);
}, [permissions, loadLeaveRequests]);

  async function submitLeaveRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/employee/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to submit leave request.");
      }

      setMessage(data.message || "Leave request submitted successfully.");
      setForm({ ...EMPTY_LEAVE_FORM });

      if (permissions?.view_leave_requests) {
        await loadLeaveRequests();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit leave request."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <main className="p-8 text-slate-600">Loading leave management...</main>;
  }

  if (error && !permissions) {
    return (
      <main className="p-8">
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      </main>
    );
  }

  if (!permissions?.apply_leave && !permissions?.view_leave_requests) {
    return (
      <main className="p-8">
        <section className="rounded-xl border border-amber-200 bg-white p-6">
          <h1 className="text-xl font-bold text-slate-900">Access restricted</h1>
          <p className="mt-2 text-sm text-slate-600">
            You do not have permission to access leave management.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8">
          <p className="text-sm font-semibold text-blue-600">
            Employee Workspace
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Leave Management
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Submit leave requests and track their status.
          </p>
        </header>

        {message && (
          <p role="status" className="mb-5 rounded-lg bg-green-50 p-3 text-sm text-green-700">
            {message}
          </p>
        )}

        {error && (
          <p role="alert" className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {permissions.apply_leave && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-lg font-bold text-slate-900">Apply for Leave</h2>
            <p className="mt-1 text-sm text-slate-500">
              Complete the form below to submit your request to HR.
            </p>

            <form onSubmit={submitLeaveRequest} className="mt-6 space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="leave_type" className="mb-2 block text-sm font-medium text-slate-700">
                    Leave Type
                  </label>
                  <select
                    id="leave_type"
                    value={form.leave_type}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        leave_type: event.target.value as LeaveForm["leave_type"],
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="Annual">Annual Leave</option>
                    <option value="Sick">Sick Leave</option>
                    <option value="Personal">Personal Leave</option>
                    <option value="Unpaid">Unpaid Leave</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="leave_start_date" className="mb-2 block text-sm font-medium text-slate-700">
                    Start Date
                  </label>
                  <input
                    id="leave_start_date"
                    type="date"
                    required
                    value={form.start_date}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        start_date: event.target.value,
                        end_date:
                          current.end_date &&
                          current.end_date < event.target.value
                            ? ""
                            : current.end_date,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="leave_end_date" className="mb-2 block text-sm font-medium text-slate-700">
                    End Date
                  </label>
                  <input
                    id="leave_end_date"
                    type="date"
                    required
                    min={form.start_date || undefined}
                    value={form.end_date}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        end_date: event.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="leave_reason" className="mb-2 block text-sm font-medium text-slate-700">
                    Reason
                  </label>
                  <textarea
                    id="leave_reason"
                    required
                    maxLength={1000}
                    rows={3}
                    value={form.reason}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        reason: event.target.value,
                      }))
                    }
                    placeholder="Explain why you need leave..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? "Submitting..." : "Submit Leave Request"}
              </button>
            </form>
          </section>
        )}

        {permissions.view_leave_requests && (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  My Leave Requests
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Track your submitted leave applications and HR decisions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadLeaveRequests()}
                disabled={refreshing}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {refreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            {loadError && (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {loadError}
              </p>
            )}

            {refreshing ? (
              <p className="mt-4 text-sm text-slate-500">Loading leave requests...</p>
            ) : requests.length === 0 ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                You haven&apos;t submitted any leave requests yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Dates</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">HR Comment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {requests.map((request) => (
                      <tr key={request.id}>
                        <td className="px-4 py-4 font-medium text-slate-800">
                          {request.leave_type}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                          {String(request.start_date).slice(0, 10)}
                          {" – "}
                          {String(request.end_date).slice(0, 10)}
                        </td>
                        <td className="max-w-[220px] whitespace-normal px-4 py-4 text-slate-600">
                          {request.reason}
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                              request.status === "Approved"
                                ? "bg-green-50 text-green-700"
                                : request.status === "Rejected"
                                  ? "bg-red-50 text-red-700"
                                  : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {request.status}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-slate-600">
                          {request.reviewer_comment || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
