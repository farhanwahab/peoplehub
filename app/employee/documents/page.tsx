
"use client";

import { useEffect, useState } from "react";

type Employee = {
  id: number;
  name: string;
};

type EmployeeDocument = {
  id: number;
  employee_id: number;
  file_name: string;
  mime_type?: string | null;
  created_at: string;
};

export default function EmployeeDocumentsPage() {
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadDocuments() {
      try {
        setLoading(true);
        setError("");

        const permissionsResponse = await fetch("/api/employee/permissions", {
  cache: "no-store",
});

const permissionsData = await permissionsResponse.json();

if (!permissionsResponse.ok) {
  throw new Error(
    permissionsData.message || "Unable to verify employee access."
  );
}

const employeeId = permissionsData.employeeId as number;

if (!active) return;

setEmployee({ id: employeeId, name: "My account" });

        const documentsResponse = await fetch(
          `/api/employees/${employeeId}/documents`,
          { cache: "no-store" }
        );
        const documentsData = await documentsResponse.json();

        if (!documentsResponse.ok) {
          throw new Error(
            documentsData.message || "Unable to load your documents."
          );
        }

        if (active) {
          setDocuments(documentsData.documents ?? []);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load your documents."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDocuments();

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#f4f7fb] px-4 py-8 sm:px-8 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-indigo-600">
            Employee Portal
          </p>
          <h1 className="text-3xl font-bold text-slate-900">
            My Documents
          </h1>
          <p className="mt-2 text-slate-500">
            View and download documents associated with your employee account.
          </p>
        </header>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-slate-600 shadow-sm">
            Loading your documents...
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        ) : (
          <>
            <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-sm text-slate-500">Employee</p>
              <h2 className="mt-1 text-xl font-semibold text-slate-900">
                {employee?.name || "My account"}
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                {documents.length}{" "}
                {documents.length === 1 ? "document" : "documents"} available
              </p>
            </section>

            {documents.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                <div className="text-4xl" aria-hidden="true">
                  📄
                </div>
                <h2 className="mt-4 text-lg font-semibold text-slate-900">
                  No documents yet
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  Your documents will appear here when they are added to your
                  employee account.
                </p>
              </section>
            ) : (
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 px-6 py-4">
                  <h2 className="font-semibold text-slate-900">
                    Your documents
                  </h2>
                </div>

                <div className="divide-y divide-slate-100">
                  {documents.map((document) => (
                    <div
                      key={document.id}
                      className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-xl">
                          📄
                        </div>
                        <div className="min-w-0">
                          <h3 className="break-words font-medium text-slate-900">
                            {document.file_name}
                          </h3>
                          <p className="mt-1 text-sm text-slate-500">
                            Added{" "}
                            {new Date(
                              document.created_at
                            ).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      <a
                        href={`/api/employees/${employee?.id}/documents/${document.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center justify-center rounded-lg border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        View / Download
                      </a>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
