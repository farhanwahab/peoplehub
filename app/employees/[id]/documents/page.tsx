
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

type EmployeeDocument = {
  id: number;
  employee_id: number;
  file_name: string;
  mime_type: string;
  created_at: string;
};

const MAX_FILES = 10;
// Each file is uploaded in its own request so the total stays below
// Vercel's 4.5 MB serverless request-body limit.
const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4 MB per image

function EmployeeDocumentsContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<number[]>([]);
const [deleting, setDeleting] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/employees/${id}/documents`);
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load documents.");
      }

      setDocuments(data.documents);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load documents."
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
  let cancelled = false;

  async function fetchDocuments() {
    setError("");

    try {
      const response = await fetch(`/api/employees/${id}/documents`);
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load documents.");
      }

      if (!cancelled) {
        setDocuments(data.documents);
      }
    } catch (err) {
      if (!cancelled) {
        setError(
          err instanceof Error ? err.message : "Unable to load documents."
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void fetchDocuments();

  return () => {
    cancelled = true;
  };
}, [id]);

  function handleFileChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const selectedFiles = Array.from(event.target.files ?? []);
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
    ];

    if (selectedFiles.length > MAX_FILES) {
      setFiles([]);
      setMessage(`Select a maximum of ${MAX_FILES} images.`);
      event.target.value = "";
      return;
    }

    const invalidFile = selectedFiles.find(
      (file) =>
        !allowedTypes.includes(file.type) ||
        file.size === 0 ||
        file.size > MAX_FILE_SIZE
    );

    if (invalidFile) {
      setFiles([]);
      setMessage(`${invalidFile.name} is invalid or exceeds 4 MB.`);
      event.target.value = "";
      return;
    }

    setFiles(selectedFiles);
    setMessage(
      selectedFiles.length
        ? `${selectedFiles.length} image(s) selected.`
        : ""
    );
  }

  async function handleUpload() {
    if (files.length === 0) {
      setMessage("Please select at least one image.");
      return;
    }

    setUploading(true);
    setMessage("");
    setError("");

    try {
      const failed: File[] = [];
      let uploaded = 0;

      // Upload one file per request. This keeps every request below the
      // serverless body limit while still allowing multi-file selection.
      for (const file of files) {
        const formData = new FormData();
        formData.append("documents", file);

        try {
          const response = await fetch(`/api/employees/${id}/documents`, {
            method: "POST",
            body: formData,
          });

          const data = await response.json();

          if (!response.ok || !data.success) {
            throw new Error(data.message || "Upload failed.");
          }

          uploaded++;
        } catch {
          failed.push(file);
        }
      }

      setFiles(failed);
      const input = document.getElementById(
        "document-files"
      ) as HTMLInputElement | null;

      if (input && failed.length === 0) input.value = "";

      await loadDocuments();

      if (failed.length > 0) {
        setError(
          `${uploaded} of ${files.length} image(s) uploaded. Could not upload: ${failed
            .map((file) => file.name)
            .join(", ")}.`
        );
        setMessage("");
      } else {
        setMessage(`${uploaded} image(s) uploaded successfully.`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to upload images."
      );
    } finally {
      setUploading(false);
    }
  }
  
async function handleDeleteSelected() {
  if (selectedDocumentIds.length === 0) return;

  const confirmed = window.confirm(
    `Are you sure you want to delete ${selectedDocumentIds.length} selected document(s)? This cannot be undone.`
  );

  if (!confirmed) return;

  setDeleting(true);
  setError("");
  setMessage("");

  try {
    for (const documentId of selectedDocumentIds) {
      const response = await fetch(
        `/api/employees/${id}/documents/${documentId}`,
        { method: "DELETE" }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || `Failed to delete document ${documentId}.`);
      }
    }

    setSelectedDocumentIds([]);
    setMessage("Selected documents deleted successfully.");
    await loadDocuments();
  } catch (err) {
    setError(
      err instanceof Error ? err.message : "Unable to delete documents."
    );
    await loadDocuments();
  } finally {
    setDeleting(false);
  }
}


  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-800 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mb-6 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-100"
        >
          ← Back to Employee Directory
        </button>

        <header className="mb-8">
          <p className="text-sm font-semibold text-emerald-700">
            EMPLOYEE MANAGEMENT
          </p>
          <h1 className="mt-2 text-3xl font-bold">
            Employee Documents
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Employee ID: {id}
          </p>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold">Upload images</h2>
          <p className="mt-1 text-sm text-slate-500">
            Select up to 10 JPEG, PNG, WebP, or GIF images, maximum 4 MB each.
          </p>

          <input
            id="document-files"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif"
            disabled={uploading}
            onChange={handleFileChange}
            className="mt-5 block w-full text-sm file:mr-4 file:rounded-lg file:border-0 file:bg-emerald-100 file:px-4 file:py-3 file:font-semibold file:text-emerald-800"
          />

          {files.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-slate-600">
              {files.map((file, index) => (
                <li key={`${file.name}-${index}`}>{file.name}</li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={() => void handleUpload()}
            disabled={uploading || files.length === 0}
            className="mt-5 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? "Uploading..." : "Upload Images"}
          </button>

          {message && (
            <p role="status" className="mt-4 text-sm text-emerald-700">
              {message}
            </p>
          )}

          {error && (
            <p role="alert" className="mt-4 text-sm text-red-600">
              {error}
            </p>
          )}
        </section>

        <section className="mt-8">
          
<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
  <h2 className="text-xl font-bold">
    Uploaded Images ({documents.length})
  </h2>

  {documents.length > 0 && (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          checked={
            documents.length > 0 &&
            documents.every((document) =>
              selectedDocumentIds.includes(document.id)
            )
          }
          disabled={deleting}
          onChange={(event) => {
            setSelectedDocumentIds(
              event.target.checked
                ? documents.map((document) => document.id)
                : []
            );
          }}
        />
        Select All
      </label>

      <button
        type="button"
        onClick={() => void handleDeleteSelected()}
        disabled={deleting || selectedDocumentIds.length === 0}
        className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {deleting
          ? "Deleting..."
          : `Delete Selected (${selectedDocumentIds.length})`}
      </button>
    </div>
  )}
</div>


          {loading ? (
            <p className="text-sm text-slate-500">Loading images...</p>
          ) : documents.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              No images uploaded for this employee yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {documents.map((document) => (
                
<article
  key={document.id}
  className={`overflow-hidden rounded-xl border bg-white shadow-sm ${
    selectedDocumentIds.includes(document.id)
      ? "border-emerald-500 ring-2 ring-emerald-100"
      : "border-slate-200"
  }`}
>
  <div className="flex items-center gap-2 border-b border-slate-100 p-3">
    <input
      type="checkbox"
      aria-label={`Select ${document.file_name}`}
      checked={selectedDocumentIds.includes(document.id)}
      disabled={deleting}
      onChange={(event) => {
        setSelectedDocumentIds((current) =>
          event.target.checked
            ? [...current, document.id]
            : current.filter((documentId) => documentId !== document.id)
        );
      }}
    />
    <span className="truncate text-xs text-slate-500">
      Select document
    </span>
  </div>

                  <a
                    href={`/api/employees/${id}/documents/${document.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {/* Documents are tenant-protected API responses; the
                        optimizer would request them without the session. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/employees/${id}/documents/${document.id}`}
                      alt={document.file_name}
                      loading="lazy"
                      className="h-56 w-full object-cover"
                    />
                  </a>

                  <div className="p-4">
                    <p className="truncate text-sm font-semibold">
                      {document.file_name}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {new Date(document.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
export default function EmployeeDocumentsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen p-8 text-slate-600">
          Loading employee documents...
        </main>
      }
    >
      <EmployeeDocumentsContent />
    </Suspense>
  );
}
