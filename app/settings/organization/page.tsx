
"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";

type Organization = {
  id: string;
  name: string;
  slug: string;
  status: string;
  contact_email: string | null;
  contact_phone: string | null;
  website: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
  created_at: string;
  updated_at: string;
};

type OrganizationForm = {
  name: string;
  contact_email: string;
  contact_phone: string;
  website: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
};

export default function OrganizationSettingsPage() {
  const { data: session, status: sessionStatus } = useSession();

  const organizationRole = (
    session?.user as { organizationRole?: string } | undefined
  )?.organizationRole;

  const isOwner = organizationRole === "owner";
  const isAdmin = organizationRole === "admin";
  const canManageOrganization = isOwner || isAdmin;

  const [organization, setOrganization] =
    useState<Organization | null>(null);

  const [formData, setFormData] = useState<OrganizationForm>({
  name: "",
  contact_email: "",
  contact_phone: "",
  website: "",
  address_line1: "",
  address_line2: "",
  city: "",
  state: "",
  country: "",
  postal_code: "",
});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Fetch the active organization's profile
  const fetchOrganization = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/organizations/profile", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load organization profile."
        );
      }

      const org = data.organization as Organization;

setOrganization(org);

setFormData({
  name: org.name ?? "",
  contact_email: org.contact_email ?? "",
  contact_phone: org.contact_phone ?? "",
  website: org.website ?? "",
  address_line1: org.address_line1 ?? "",
  address_line2: org.address_line2 ?? "",
  city: org.city ?? "",
  state: org.state ?? "",
  country: org.country ?? "",
  postal_code: org.postal_code ?? "",
});
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (sessionStatus === "authenticated") {
        void fetchOrganization();
      } else if (sessionStatus === "unauthenticated") {
        setLoading(false);
        setError("Please sign in to access organization settings.");
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [sessionStatus, fetchOrganization]);

  // Update organization profile
  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = formData.name.trim();

    if (name.length < 2 || name.length > 100) {
      setError("Organization name must contain 2–100 characters.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await fetch("/api/organizations/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to update organization profile."
        );
      }

      const updatedOrg = data.organization as Organization;

setOrganization(updatedOrg);

setFormData({
  name: updatedOrg.name ?? "",
  contact_email: updatedOrg.contact_email ?? "",
  contact_phone: updatedOrg.contact_phone ?? "",
  website: updatedOrg.website ?? "",
  address_line1: updatedOrg.address_line1 ?? "",
  address_line2: updatedOrg.address_line2 ?? "",
  city: updatedOrg.city ?? "",
  state: updatedOrg.state ?? "",
  country: updatedOrg.country ?? "",
  postal_code: updatedOrg.postal_code ?? "",
});
      setSuccess("Organization profile updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  };

  if (sessionStatus === "loading" || loading) {
    return (
      <main className="min-h-screen bg-gray-50 p-6">
        <div className="mx-auto max-w-4xl rounded-xl bg-white p-8 text-center shadow-sm">
          <p className="text-sm text-gray-500">
            Loading organization settings...
          </p>
        </div>
      </main>
    );
  }

  if (!canManageOrganization) {
    return (
      <main className="min-h-screen bg-gray-50 p-6">
        <div className="mx-auto max-w-4xl rounded-xl border border-red-200 bg-white p-8">
          <h1 className="text-xl font-bold text-gray-900">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Only organization Owners and Admins can access these settings.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-4xl">

        {/* Page heading */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">
            Organization Settings
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            Manage your organization&apos;s profile, contact details and workspace information.
Company contact details and address are optional and can be updated anytime.
          </p>
        </div>

        {/* Error message */}
        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Success message */}
        {success && (
          <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {success}
          </div>
        )}

        {/* Organization profile */}
        {organization && (
          <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">

            <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  Organization Profile
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  Basic information about your workspace.
                </p>
              </div>

              <span
                className={`w-fit rounded-full px-3 py-1 text-xs font-medium ${
                  organization.status === "active"
                    ? "bg-green-100 text-green-700"
                    : "bg-gray-100 text-gray-600"
                }`}
              >
                {organization.status}
              </span>
            </div>

            <form onSubmit={handleSave} className="space-y-6">

              {/* Organization ID */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Organization ID
                </label>

                <input
                  type="text"
                  value={organization.id}
                  readOnly
                  className="w-full rounded-lg border border-gray-200 bg-gray-100 px-4 py-3 text-sm text-gray-500"
                />
              </div>

              {/* Organization name */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Organization Name
                </label>

                <input
                  type="text"
                  value={formData.name}
                  onChange={(event) => {
  setFormData((prev) => ({
    ...prev,
    name: event.target.value,
  }));
  setError("");
  setSuccess("");
}}
                  disabled={saving}
                  maxLength={100}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100 disabled:text-gray-500"
                />

                <p className="mt-2 text-xs text-gray-500">
                  Organization name must contain 2–100 characters.
                </p>
              </div>

              {/* Organization slug */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Organization Slug
                </label>

                <input
                  type="text"
                  value={organization.slug}
                  readOnly
                  className="w-full rounded-lg border border-gray-200 bg-gray-100 px-4 py-3 text-sm text-gray-500"
                />

                <p className="mt-2 text-xs text-gray-500">
                  This identifier is currently read-only.
                </p>
              </div>

              {/* Organization status */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Organization Status
                </label>

                <input
                  type="text"
                  value={organization.status}
                  readOnly
                  className="w-full rounded-lg border border-gray-200 bg-gray-100 px-4 py-3 text-sm capitalize text-gray-500"
                />
              </div>

{/* Contact Information */}
<div className="border-t border-gray-100 pt-6">
  <h3 className="mb-4 text-base font-semibold text-gray-900">
    Contact Information
  </h3>

  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">
        Company Email
      </label>
      <input
        type="email"
        value={formData.contact_email}
        onChange={(event) =>
          setFormData((prev) => ({
            ...prev,
            contact_email: event.target.value,
          }))
        }
        disabled={saving}
        maxLength={254}
        placeholder="contact@company.com"
        className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100 disabled:text-gray-500"
      />
    </div>

    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">
        Company Phone
      </label>
      <input
        type="tel"
        value={formData.contact_phone}
        onChange={(event) =>
          setFormData((prev) => ({
            ...prev,
            contact_phone: event.target.value,
          }))
        }
        disabled={saving}
        maxLength={30}
        placeholder="+91 9876543210"
        className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100 disabled:text-gray-500"
      />
    </div>

    <div className="sm:col-span-2">
      <label className="mb-2 block text-sm font-medium text-gray-700">
        Company Website
      </label>
      <input
        type="url"
        value={formData.website}
        onChange={(event) =>
          setFormData((prev) => ({
            ...prev,
            website: event.target.value,
          }))
        }
        disabled={saving}
        maxLength={255}
        placeholder="https://www.company.com"
        className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100 disabled:text-gray-500"
      />
    </div>
  </div>
</div>

{/* Company Address */}
<div className="border-t border-gray-100 pt-6">
  <h3 className="mb-4 text-base font-semibold text-gray-900">
    Company Address
  </h3>

  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
    <div className="sm:col-span-2">
      <label className="mb-2 block text-sm font-medium text-gray-700">
        Address Line 1
      </label>
      <input
        type="text"
        value={formData.address_line1}
        onChange={(event) =>
          setFormData((prev) => ({
            ...prev,
            address_line1: event.target.value,
          }))
        }
        disabled={saving}
        maxLength={255}
        placeholder="Street address"
        className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100 disabled:text-gray-500"
      />
    </div>

    <div className="sm:col-span-2">
      <label className="mb-2 block text-sm font-medium text-gray-700">
        Address Line 2
      </label>
      <input
        type="text"
        value={formData.address_line2}
        onChange={(event) =>
          setFormData((prev) => ({
            ...prev,
            address_line2: event.target.value,
          }))
        }
        disabled={saving}
        maxLength={255}
        placeholder="Apartment, suite, landmark (optional)"
        className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100 disabled:text-gray-500"
      />
    </div>

    {(
      [
        ["city", "City", "Hyderabad"],
        ["state", "State", "Telangana"],
        ["country", "Country", "India"],
        ["postal_code", "Postal Code", "500081"],
      ] as const
    ).map(([field, label, placeholder]) => (
      <div key={field}>
        <label className="mb-2 block text-sm font-medium text-gray-700">
          {label}
        </label>
        <input
          type="text"
          value={formData[field]}
          onChange={(event) =>
            setFormData((prev) => ({
              ...prev,
              [field]: event.target.value,
            }))
          }
          disabled={saving}
          maxLength={field === "postal_code" ? 20 : 100}
          placeholder={placeholder}
          className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100 disabled:text-gray-500"
        />
      </div>
    ))}
  </div>
</div>

              {/* Role information */}
              <div className="rounded-lg bg-blue-50 p-4">
                <p className="text-sm font-medium text-blue-900">
                  Your organization role
                </p>

                <p className="mt-1 text-sm capitalize text-blue-700">
                  {organizationRole}
                </p>
              </div>

              {/* Save button */}
              <div className="flex justify-end border-t border-gray-100 pt-5">
                <button
                  type="submit"
                  disabled={
                    saving ||
                    JSON.stringify(formData) ===
                      JSON.stringify({
                        name: organization.name ?? "",
                        contact_email: organization.contact_email ?? "",
                        contact_phone: organization.contact_phone ?? "",
                        website: organization.website ?? "",
                        address_line1: organization.address_line1 ?? "",
                        address_line2: organization.address_line2 ?? "",
                        city: organization.city ?? "",
                        state: organization.state ?? "",
                        country: organization.country ?? "",
                        postal_code: organization.postal_code ?? "",
                      })
                  }
                  className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </section>
        )}

      </div>
    </main>
  );
}
