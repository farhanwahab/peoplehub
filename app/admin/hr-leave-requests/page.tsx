
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type HRLeaveRequest = {
  id: number;
  hr_user_id: number;
  hr_name: string;
  hr_email: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
  reviewer_comment: string | null;
  created_at: string;
  reviewed_at: string | null;
};

export default function HRLeaveRequestsPage() {
  const [requests, setRequests] = useState<HRLeaveRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState("Pending");
  const [comments, setComments] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const query = statusFilter
        ? `?status=${encodeURIComponent(statusFilter)}`
        : "";

      const response = await fetch(
        `/api/admin/hr-leave-requests${query}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load HR leave requests.");
      }

      setRequests(data.leaveRequests ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load HR leave requests."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let cancelled = false;

    async function fetchRequests() {
      setLoading(true);
      setError("");

      try {
        const query = statusFilter
          ? `?status=${encodeURIComponent(statusFilter)}`
          : "";

        const response = await fetch(
          `/api/admin/hr-leave-requests${query}`,
          { cache: "no-store" }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to load HR leave requests.");
        }

        if (!cancelled) {
          setRequests(data.leaveRequests ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load HR leave requests."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchRequests();

    return () => {
      cancelled = true;
    };
  }, [statusFilter]);

  async function reviewRequest(
    requestId: number,
    status: "Approved" | "Rejected"
  ) {
    setReviewingId(requestId);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/hr-leave-requests", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: requestId,
          status,
          reviewer_comment: comments[requestId] ?? "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to review HR leave request.");
      }

      setMessage(data.message || "HR leave request reviewed successfully.");
      await loadRequests();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to review HR leave request."
      );
    } finally {
      setReviewingId(null);
    }
  }

  function formatDate(value: string) {
    const date = String(value).slice(0, 10);
    const [year, month, day] = date.split("-").map(Number);

    if (!year || !month || !day) return date;

    return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-600">
              PeopleHub
            </p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">
              HR Leave Requests
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Review leave applications submitted by HR staff.
            </p>
          </div>

          <Link
            href="/"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Back to Dashboard
          </Link>
        </header>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                HR Leave Applications
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Approve or reject HR leave applications and add a comment.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <select
                aria-label="Filter by leave status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="">All Requests</option>
              </select>

              <button
                type="button"
                onClick={() => void loadRequests()}
                disabled={loading}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {loading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>

          {message && (
            <p
              role="status"
              className="mt-5 rounded-lg bg-green-50 p-3 text-sm text-green-700"
            >
              {message}
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Loading HR leave requests...
            </p>
          ) : requests.length === 0 ? (
            <p className="mt-6 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
              No HR leave requests found for this filter.
            </p>
          ) : (
            <div className="mt-6 space-y-5">
              {requests.map((request) => (
                <article
                  key={request.id}
                  className="rounded-xl border border-slate-200 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-slate-900">
                        {request.hr_name}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {request.hr_email}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        request.status === "Approved"
                          ? "bg-green-50 text-green-700"
                          : request.status === "Rejected"
                            ? "bg-red-50 text-red-700"
                            : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {request.status}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-3">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Leave Type</p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {request.leave_type}
                      </p>
                    </div>

                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Start Date</p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {formatDate(request.start_date)}
                      </p>
                    </div>

                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">End Date</p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {formatDate(request.end_date)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4">
                    <p className="text-sm font-semibold text-slate-700">
                      HR&apos;s Reason
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                      {request.reason}
                    </p>
                  </div>

                  {request.status === "Pending" ? (
                    <div className="mt-5">
                      <label
                        htmlFor={`comment-${request.id}`}
                        className="mb-2 block text-sm font-semibold text-slate-700"
                      >
                        Reviewer Comment (optional)
                      </label>

                      <textarea
                        id={`comment-${request.id}`}
                        rows={2}
                        maxLength={1000}
                        value={comments[request.id] ?? ""}
                        onChange={(event) =>
                          setComments((current) => ({
                            ...current,
                            [request.id]: event.target.value,
                          }))
                        }
                        placeholder="Add a comment for the HR staff member..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />

                      <div className="mt-3 flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={reviewingId !== null}
                          onClick={() =>
                            void reviewRequest(request.id, "Approved")
                          }
                          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                        >
                          {reviewingId === request.id ? "Saving..." : "Approve"}
                        </button>

                        <button
                          type="button"
                          disabled={reviewingId !== null}
                          onClick={() =>
                            void reviewRequest(request.id, "Rejected")
                          }
                          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                        >
                          {reviewingId === request.id ? "Saving..." : "Reject"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-lg bg-slate-50 p-3">
                      <p className="text-xs font-semibold text-slate-500">
                        Reviewer Comment
                      </p>
                      <p className="mt-1 text-sm text-slate-700">
                        {request.reviewer_comment || "No comment provided."}
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
