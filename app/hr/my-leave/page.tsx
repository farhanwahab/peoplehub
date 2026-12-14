
"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type LeaveRequest = {
  id: number;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
  reviewer_comment: string | null;
  created_at: string;
};

type LeaveForm = {
  leave_type: "Annual" | "Sick" | "Personal" | "Unpaid";
  start_date: string;
  end_date: string;
  reason: string;
};

const EMPTY_FORM: LeaveForm = {
  leave_type: "Annual",
  start_date: "",
  end_date: "",
  reason: "",
};

function formatDate(value: string) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function getStatusClass(status: LeaveRequest["status"]) {
  switch (status) {
    case "Approved":
      return "bg-green-50 text-green-700";
    case "Rejected":
      return "bg-red-50 text-red-700";
    default:
      return "bg-amber-50 text-amber-700";
  }
}

export default function HRMyLeavePage() {
  const [form, setForm] = useState<LeaveForm>({ ...EMPTY_FORM });
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const response = await fetch("/api/hr/leave", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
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
      setLoading(false);
    }
  }, []);

 useEffect(() => {
  const timer = setTimeout(() => {
    void loadRequests();
  }, 0);

  return () => clearTimeout(timer);
}, [loadRequests]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (form.end_date < form.start_date) {
      setError("End date cannot be earlier than start date.");
      return;
    }

    if (!form.reason.trim()) {
      setError("Please enter a reason for your leave.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/hr/leave", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          reason: form.reason.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to submit leave request.");
      }

      setMessage("Your leave application was submitted successfully.");
      setForm({ ...EMPTY_FORM });

      await loadRequests();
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

  const pendingCount = requests.filter(
    (request) => request.status === "Pending"
  ).length;

  const approvedCount = requests.filter(
    (request) => request.status === "Approved"
  ).length;

  const rejectedCount = requests.filter(
    (request) => request.status === "Rejected"
  ).length;

  return (
  <div className="mx-auto w-full max-w-7xl space-y-8 px-6 py-8">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
  <div>
    <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-600">
  HR Workspace / My Leave
</p>
    <h1 className="text-3xl font-bold text-slate-900">
      My Leave
    </h1>
    <p className="mt-2 text-slate-600">
      Apply for leave and track the status of your applications.
    </p>
  </div>

  <Link
    href="/"
    className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
  >
    ← Back to Dashboard
  </Link>
</div>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Pending</p>
          <p className="mt-2 text-3xl font-bold text-amber-600">
            {pendingCount}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Approved</p>
          <p className="mt-2 text-3xl font-bold text-green-600">
            {approvedCount}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Rejected</p>
          <p className="mt-2 text-3xl font-bold text-red-600">
            {rejectedCount}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-xl font-bold text-slate-900">
          Apply for Leave
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Submit your application for Admin approval.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="leave-type"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Leave Type
              </label>

              <select
                id="leave-type"
                value={form.leave_type}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    leave_type: event.target.value as LeaveForm["leave_type"],
                  }))
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
              >
                <option value="Annual">Annual Leave</option>
                <option value="Sick">Sick Leave</option>
                <option value="Personal">Personal Leave</option>
                <option value="Unpaid">Unpaid Leave</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="start-date"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Start Date
              </label>

              <input
                id="start-date"
                type="date"
                required
                value={form.start_date}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    start_date: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="end-date"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                End Date
              </label>

              <input
                id="end-date"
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
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="leave-reason"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Reason for Leave
              </label>

              <textarea
                id="leave-reason"
                required
                maxLength={1000}
                rows={4}
                value={form.reason}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    reason: event.target.value,
                  }))
                }
                placeholder="Explain why you need leave..."
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
              />

              <p className="mt-1 text-right text-xs text-slate-400">
                {form.reason.length}/1000 characters
              </p>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          {message && (
            <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Submitting..." : "Submit Leave Application"}
          </button>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-6">
          <h2 className="text-xl font-bold text-slate-900">
            My Leave History
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Review your previous applications and Admin comments.
          </p>
        </div>

        <div className="p-6">
          {loading ? (
            <p className="text-sm text-slate-500">
              Loading your leave applications...
            </p>
          ) : loadError ? (
            <div>
              <p role="alert" className="text-sm text-red-600">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => void loadRequests()}
                className="mt-3 text-sm font-semibold text-blue-600 hover:underline"
              >
                Try again
              </button>
            </div>
          ) : requests.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
              You haven&apos;t submitted any leave applications yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Leave Type</th>
                    <th className="px-4 py-3">Dates</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Admin Comment</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {requests.map((request) => (
                    <tr key={request.id}>
                      <td className="px-4 py-4 font-semibold text-slate-800">
                        {request.leave_type}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                        {formatDate(request.start_date)}
                        {" – "}
                        {formatDate(request.end_date)}
                      </td>

                      <td className="max-w-[220px] whitespace-normal px-4 py-4 text-slate-600">
                        {request.reason}
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getStatusClass(request.status)}`}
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
        </div>
      </section>
    </div>
  );
}
