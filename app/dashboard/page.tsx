
"use client";

import { useEffect, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { isValidEmail } from "@/lib/validation";

type Employee = {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  salary: string | number;
  joining_date: string;
  has_photo?: boolean;
  account_type: "hr" | "employee" | "profile";
account_membership_id: number | null;
  
};

type EmployeeForm = {
  name: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  salary: string;
  joining_date: string;
};

type DepartmentOption = {
  id: string;
  name: string;
  is_active: boolean;
};

type DesignationOption = {
  id: string;
  department_id: string;
  name: string;
  is_active: boolean;
};

type EmployeePermissions = {
  view_profile: boolean;
  edit_profile: boolean;
  apply_leave: boolean;
  view_leave_requests: boolean;
};

const DEFAULT_EMPLOYEE_PERMISSIONS: EmployeePermissions = {
  view_profile: true,
  edit_profile: true,
  apply_leave: true,
  view_leave_requests: true,
};

const EMPLOYEE_PERMISSION_LABELS: {
  key: keyof EmployeePermissions;
  label: string;
  description: string;
}[] = [
  {
    key: "view_profile",
    label: "View profile",
    description: "Allow the employee to view their profile.",
  },
  {
    key: "edit_profile",
    label: "Edit profile",
    description: "Allow the employee to update permitted profile fields.",
  },
  {
    key: "apply_leave",
    label: "Apply for leave",
    description: "Allow the employee to submit leave requests.",
  },
  {
    key: "view_leave_requests",
    label: "View leave requests",
    description: "Allow the employee to view their leave requests.",
  },
];


const EMPTY_FORM: EmployeeForm = {
  name: "",
  email: "",
  phone: "",
  department: "",
  designation: "",
  salary: "",
  joining_date: "",
};



const PAGE_SIZE = 10;

function formatDate(date: string) {
  const value = date.slice(0, 10);
  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) return value;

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

function formatSalary(salary: string | number) {
  return Number(salary).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  });
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

export default function Home() {

    
  
  const { data: session } = useSession();
  const router = useRouter();
  const organizationRole = session?.user?.organizationRole;

const isOwner = organizationRole === "owner";
const isAdmin = organizationRole === "admin";
const isHR = organizationRole === "hr";
const sessionPermissions = session?.user?.permissions ?? {};

// Owners and Admins have full administrative access. HR access is
// limited to the permissions configured for their membership.
const canManageOrganization = isOwner || isAdmin;
const canViewEmployees =
  canManageOrganization ||
  (isHR && sessionPermissions.view_employees === true);
const canCreateEmployees =
  canManageOrganization ||
  (isHR && sessionPermissions.create_employees === true);
const canEditEmployees =
  canManageOrganization ||
  (isHR && sessionPermissions.edit_employees === true);
const canDeleteEmployees =
  canManageOrganization ||
  (isHR && sessionPermissions.delete_employees === true);
const canManageDocuments =
  canManageOrganization ||
  (isHR && sessionPermissions.manage_employee_documents === true);
const canManageEmployeePermissions =
  canManageOrganization ||
  (isHR && sessionPermissions.manage_employee_permissions === true);
const canManageLeaveRequests =
  canManageOrganization ||
  (isHR && sessionPermissions.manage_leave_requests === true);
  const [employeeLeaveCount, setEmployeeLeaveCount] = useState(0);
const [hrLeaveCount, setHrLeaveCount] = useState(0);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [activeView, setActiveView] = useState<"overview" | "employees">(
  "overview"
);
  const [page, setPage] = useState(1);
  const [totalEmployees, setTotalEmployees] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState<EmployeeForm>({
    ...EMPTY_FORM,
  });

  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
const [departmentsLoading, setDepartmentsLoading] = useState(false);
const [designations, setDesignations] = useState<DesignationOption[]>([]);
const [designationsLoading, setDesignationsLoading] = useState(false);
  
const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [formMessage, setFormMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [createdCredentials, setCreatedCredentials] = useState<{
  email: string;
  temporaryPassword: string;
} | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
  Partial<Record<keyof EmployeeForm, string>>
>({});

  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState("");
  
const [permissionsEmployeeId, setPermissionsEmployeeId] =
  useState<number | null>(null);

const [employeePermissions, setEmployeePermissions] =
  useState<EmployeePermissions>({
    ...DEFAULT_EMPLOYEE_PERMISSIONS,
  });
const [originalEmployeePermissions, setOriginalEmployeePermissions] =
  useState<EmployeePermissions>({
    ...DEFAULT_EMPLOYEE_PERMISSIONS,
  });

const [showPermissionsConfirmation, setShowPermissionsConfirmation] =
  useState(false);

const [permissionsLoading, setPermissionsLoading] = useState(false);
const [permissionsSaving, setPermissionsSaving] = useState(false);
const [permissionsMessage, setPermissionsMessage] = useState("");
const [permissionsError, setPermissionsError] = useState("");

  
const [credentialsCopyStatus, setCredentialsCopyStatus] = useState("");

async function openEmployeePermissions(employeeId: number) {
  setPermissionsEmployeeId(employeeId);
  setPermissionsLoading(true);
  setPermissionsMessage("");
  setPermissionsError("");
  setEmployeePermissions({ ...DEFAULT_EMPLOYEE_PERMISSIONS });
setOriginalEmployeePermissions({ ...DEFAULT_EMPLOYEE_PERMISSIONS });
setShowPermissionsConfirmation(false);

  try {
    const response = await fetch(
      `/api/employees/${employeeId}/permissions`
    );
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Failed to load permissions.");
    }

    const loadedPermissions: EmployeePermissions = {
  ...DEFAULT_EMPLOYEE_PERMISSIONS,
  ...data.permissions,
};

setEmployeePermissions(loadedPermissions);
setOriginalEmployeePermissions(loadedPermissions);
  } catch (error) {
    setPermissionsError(
      error instanceof Error
        ? error.message
        : "Failed to load employee permissions."
    );
  } finally {
    setPermissionsLoading(false);
  }
}

async function saveEmployeePermissions() {
  if (permissionsEmployeeId === null) return;

  setPermissionsSaving(true);
  setPermissionsMessage("");
  setPermissionsError("");

  try {
    const response = await fetch(
      `/api/employees/${permissionsEmployeeId}/permissions`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          permissions: employeePermissions,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Failed to save permissions.");
    }

    setEmployeePermissions(data.permissions);
    setPermissionsMessage("Employee permissions saved successfully.");
  } catch (error) {
    setPermissionsError(
      error instanceof Error
        ? error.message
        : "Failed to save employee permissions."
    );
  } finally {
    setPermissionsSaving(false);
  }
}



  useEffect(() => {
    let cancelled = false;


    
async function fetchEmployees() {
  if (!canViewEmployees) {
    setLoading(false);
    setError("");
    setEmployees([]);
    setTotalEmployees(0);
    setTotalPages(1);
    return;
  }

  setLoading(true);
  setError("");

  try {
    const pageLimit = activeView === "employees" ? 100 : PAGE_SIZE;
    const requestedPage = activeView === "employees" ? 1 : page;

    const params = new URLSearchParams({
      search: search.trim(),
      page: String(requestedPage),
      limit: String(pageLimit),
    });

    const response = await fetch(`/api/employees?${params.toString()}`);
    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || "Unable to load employees");
    }

    let allEmployees = data.employees;

    if (activeView === "employees") {
      const totalPagesToFetch = data.pagination.totalPages;

      for (let nextPage = 2; nextPage <= totalPagesToFetch; nextPage++) {
        const nextParams = new URLSearchParams({
          search: search.trim(),
          page: String(nextPage),
          limit: String(pageLimit),
        });

        const nextResponse = await fetch(
          `/api/employees?${nextParams.toString()}`
        );
        const nextData = await nextResponse.json();

        if (!nextResponse.ok || !nextData.success) {
          throw new Error(
            nextData.message || "Unable to load all employees"
          );
        }

        allEmployees = [...allEmployees, ...nextData.employees];
      }
    }

    if (cancelled) return;

    setEmployees(allEmployees);
    setTotalEmployees(data.pagination.total);

    const nextTotalPages = Math.max(1, data.pagination.totalPages);
    setTotalPages(nextTotalPages);

    if (activeView === "overview" && page > nextTotalPages) {
      setPage(nextTotalPages);
    }
  } catch (err) {
    if (!cancelled) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    }
  } finally {
    if (!cancelled) setLoading(false);
  }
}


    fetchEmployees();

    return () => {
      cancelled = true;
    };
  }
  , [
    search,
    page,
    refreshKey,
    activeView,
    session?.user?.activeOrganizationId,
    canViewEmployees,
  ]);

  useEffect(() => {
  let cancelled = false;

  async function fetchLeaveCounts() {
    try {
      const response = await fetch("/api/dashboard/leave-counts");
      const data = await response.json();

      if (!response.ok || !data.success || cancelled) return;

      setEmployeeLeaveCount(data.employeeLeaveCount ?? 0);
      setHrLeaveCount(data.hrLeaveCount ?? 0);
    } catch (error) {
      console.error("Unable to fetch dashboard leave counts:", error);
    }
  }

  void fetchLeaveCounts();

  return () => {
    cancelled = true;
  };
}, [session?.user?.activeOrganizationId]);
useEffect(() => {
  let cancelled = false;

  async function fetchDepartments() {
    setDepartmentsLoading(true);

    try {
      const response = await fetch("/api/departments");
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load departments.");
      }

      if (!cancelled) {
        setDepartments(
          (data.departments ?? []).filter(
            (department: DepartmentOption) => department.is_active
          )
        );
      }
    } catch {
      // The department selector stays empty if the request fails; the
      // employee form surfaces its own validation message.
    } finally {
      if (!cancelled) {
        setDepartmentsLoading(false);
      }
    }
  }

  void fetchDepartments();

  return () => {
    cancelled = true;
  };
}, [session?.user?.activeOrganizationId]);
useEffect(() => {
  let cancelled = false;

  async function fetchDesignations() {
    const selectedDepartment = departments.find(
      (department) => department.name === formData.department
    );

    if (!selectedDepartment) {
      setDesignations([]);
      setDesignationsLoading(false);
      return;
    }

    setDesignationsLoading(true);
    setDesignations([]);

    try {
      const params = new URLSearchParams({
        departmentId: selectedDepartment.id,
      });

      const response = await fetch(
        `/api/department-designations?${params.toString()}`
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load designations.");
      }

      if (!cancelled) {
        setDesignations(
          (data.designations ?? []).filter(
            (designation: DesignationOption) => designation.is_active
          )
        );
      }
    } catch {
      // The designation selector stays empty if the request fails; the
      // employee form surfaces its own validation message.
    } finally {
      if (!cancelled) {
        setDesignationsLoading(false);
      }
    }
  }

  void fetchDesignations();

  return () => {
    cancelled = true;
  };
}, [
  formData.department,
  departments,
  session?.user?.activeOrganizationId,
]);
  

  const departmentCount = new Set(
    employees.map((employee) => employee.department)
  ).size;

  
function handleViewChange(view: "overview" | "employees") {
  setActiveView(view);
  closeForm();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

  function openAddForm() {
    setCreatedCredentials(null);
    setEditingId(null);
    setFormData({ ...EMPTY_FORM });
    setSelectedPhoto(null);
setPhotoPreview(null);
setFieldErrors({});
    setFormError("");
    setFormMessage("");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openEditForm(employee: Employee) {
    setEditingId(employee.id);
    setFormData({
      name: employee.name,
      email: employee.email,
      phone: employee.phone,
      department: employee.department,
      designation: employee.designation,
      salary: String(employee.salary),
      joining_date: String(employee.joining_date).slice(0, 10),
    });
    setSelectedPhoto(null);
setPhotoPreview(null);
setFieldErrors({});
    setFormError("");
    setFormMessage("");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setFormData({ ...EMPTY_FORM });
    setSelectedPhoto(null);
setPhotoPreview(null);
setFieldErrors({});
setFormError("");
setFormMessage("");
    setFormError("");
  }
  
function validateField(
  field: keyof EmployeeForm,
  value: string
): string {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return "This field is required.";
  }

  switch (field) {
    case "name":
      return /^[a-zA-Z0-9 ]+$/.test(trimmedValue)
        ? ""
        : "Use letters, numbers, and spaces only.";

    case "email":
      return isValidEmail(trimmedValue)
        ? ""
        : "Enter a valid email address.";

    case "phone":
      return /^\d{10}$/.test(trimmedValue)
        ? ""
        : "Enter exactly 10 digits.";

    case "department":
    case "designation":
      return /^[a-zA-Z0-9 ]+$/.test(trimmedValue)
        ? ""
        : "Use letters, numbers, and spaces only.";

    case "salary":
      if (!/^\d+(\.\d{1,2})?$/.test(trimmedValue)) {
        return "Enter a valid salary with up to 2 decimal places.";
      }

      if (Number(trimmedValue) > 9999999999.99) {
        return "Salary exceeds the maximum allowed amount.";
      }

      return "";

    case "joining_date": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedValue)) {
        return "Select a valid joining date.";
      }

      const date = new Date(`${trimmedValue}T00:00:00Z`);

      return Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === trimmedValue
        ? ""
        : "Enter a valid calendar date.";
    }

    default:
      return "";
  }
}

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    
const errors: Partial<Record<keyof EmployeeForm, string>> = {};

(
  [
    "name",
    "email",
    "phone",
    "department",
    "designation",
    "salary",
    "joining_date",
  ] as const
).forEach((field) => {
  const message = validateField(field, String(formData[field] ?? ""));
  if (message) {
    errors[field] = message;
  }
});

setFieldErrors(errors);

if (Object.keys(errors).length > 0) {
  setFormError("Please correct the highlighted fields.");
  return;
}

    
  const name = formData.name.trim();
  const email = formData.email.trim();
  const phone = formData.phone.trim();
  const department = formData.department.trim();
  const designation = formData.designation.trim();
  const salary = formData.salary.trim();

  if (!isValidEmail(email)) {
    setFormError("Please enter a valid email address.");
    return;
  }

  if (!/^\d{10}$/.test(phone)) {
    setFormError("Phone number must contain exactly 10 digits.");
    return;
  }

  const validText = /^[a-zA-Z0-9 ]+$/;

  if (
    !validText.test(name) ||
    !validText.test(department) ||
    !validText.test(designation)
  ) {
    setFormError(
      "Name, department, and designation may contain only letters, numbers, and spaces."
    );
    return;
  }

  if (salary === "" || !/^\d+(\.\d{1,2})?$/.test(salary) || Number(salary) < 0) {
    setFormError("Please enter a valid nonnegative salary.");
    return;
  }


    if (saving) return;

    setSaving(true);
    setFormError("");
    setFormMessage("");

    try {
      const isEditing = editingId !== null;

      const response = await fetch(
        isEditing ? `/api/employees/${editingId}` : "/api/employees",
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...formData,
            name: formData.name.trim(),
            email: formData.email.trim().toLowerCase(),
            phone: formData.phone.trim(),
            department: formData.department.trim(),
            designation: formData.designation.trim(),
            salary: Number(formData.salary),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save employee");
      }
if (!isEditing && data.temporaryPassword) {
  setCreatedCredentials({
    email: data.employee.email,
    temporaryPassword: data.temporaryPassword,
  });
}
      
const savedEmployeeId: number | undefined = isEditing
  ? editingId ?? undefined
  : data.employee?.id;

if (selectedPhoto) {
  if (!savedEmployeeId) {
    throw new Error(
      "Employee was saved, but its ID could not be determined. The photo was not uploaded."
    );
  }

  const photoFormData = new FormData();
  photoFormData.append("photo", selectedPhoto);

  const photoResponse = await fetch(
    `/api/employees/${savedEmployeeId}/photo`,
    {
      method: "POST",
      body: photoFormData,
    }
  );

  const photoData = await photoResponse.json();

  if (!photoResponse.ok || !photoData.success) {
    throw new Error(
      photoData.message ||
        "Employee was saved, but the photo upload failed."
    );
  }
}


      setFormMessage(
        isEditing
          ? "Employee updated successfully."
          : "Employee added successfully."
      );

      setShowForm(false);
      setEditingId(null);
      setFormData({ ...EMPTY_FORM });
      setSelectedPhoto(null);
setPhotoPreview(null);

      if (!isEditing) {
        setSearch("");
        setPage(1);
      }

      setRefreshKey((current) => current + 1);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setSaving(false);
    }
  }

  
  async function handleDeleteEmployee(employee: Employee) {
    const confirmed = window.confirm(
      `Delete ${employee.name}?\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingId(employee.id);
    setDeleteError("");
    setFormMessage("");

    try {
      const response = await fetch(`/api/employees/${employee.id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to delete employee");
      }

      setFormMessage("Employee deleted successfully.");
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setDeletingId(null);
    }
  }

  function handleSearch(value: string) {
    setSearch(value);
    setPage(1);
    setFormMessage("");
  }

  return (
    <main className="min-h-screen bg-[#f4f7fb] text-slate-800">
      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#111827] px-5 py-7 text-white lg:flex">
          <div className="flex items-center gap-3 px-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 shadow-lg shadow-blue-950/30">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="h-6 w-6"
                aria-hidden="true"
              >
                <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="10" cy="7" r="4" />
                <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight">PeopleHub</p>
              <p className="text-xs text-slate-400">Employee management</p>
            </div>
          </div>

          <div className="mt-12">
            <p className="px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
              Workspace
            </p>

            <button
  type="button"
  onClick={() => handleViewChange("overview")}
  className={`mt-4 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition ${
    activeView === "overview"
      ? "bg-blue-600/20 text-blue-200 ring-1 ring-inset ring-blue-500/30 shadow-sm shadow-blue-950/20"
      : "text-slate-400 hover:bg-slate-800 hover:text-white"
  }`}
>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
              </svg>
              Overview
            </button>

            {canViewEmployees && (
            <button
  type="button"
  onClick={() => handleViewChange("employees")}
  className={`mt-2 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm transition ${
    activeView === "employees"
      ? "bg-blue-600/20 text-blue-200 ring-1 ring-inset ring-blue-500/30 shadow-sm shadow-blue-950/20"
      : "text-slate-400 hover:bg-slate-800 hover:text-white"
  }`}
>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <circle cx="9" cy="7" r="4" />
                <path d="M3 21v-2a6 6 0 0 1 12 0v2M16 11a4 4 0 1 0 0-8M21 21v-2a6 6 0 0 0-4-5.66" />
              </svg>
              Employees
            </button>
            )}

            {canManageOrganization && (
  <>
    <p className="mt-8 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
      Organization Setup
    </p>

    <a
  href="/settings/organization"
  className="mt-4 flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
>
  <span>🏛️</span>
  Organization Profile
</a>

    <a
  href="/settings/departments"
  className="mt-2 flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
>
  <span>🏢</span>
  Departments
</a>

<a
  href="/settings/designations"
  className="mt-2 flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
>
  <span>💼</span>
  Designations
</a>

{isOwner && (
  <a
    href="/admin/admins"
    className="mt-2 flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
  >
    <span aria-hidden="true">🛡️</span>
    Admin Accounts
  </a>
)}
  </>
)}
            
{canManageLeaveRequests && (
<a
  href="/leave-requests"
  className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
>
  <span aria-hidden="true">📅</span>
  <span className="flex-1">Employee Leave Requests</span>
  {employeeLeaveCount > 0 && (
    <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">
      {employeeLeaveCount}
    </span>
  )}
</a>
)}
{canManageOrganization && (
  <a
    href="/admin/hr-leave-requests"
    className="mt-2 flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
  >
    <span aria-hidden="true">🗓️</span>
    <span className="flex-1">HR Leave Requests</span>
    {hrLeaveCount > 0 && (
      <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">
        {hrLeaveCount}
      </span>
    )}
  </a>
)}
{isHR && (
  <a
    href="/hr/my-leave"
    className="mt-2 flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
  >
    <span aria-hidden="true">🗓️</span>
    <span>My Leave</span>
  </a>
)}
            {canManageOrganization && (
  <button
    type="button"
    onClick={() => {
      router.push("/admin/hr-users");
    }}
    className="mt-2 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium text-slate-400 transition hover:bg-slate-800 hover:text-white"
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="10" cy="7" r="4" />
      <path d="M19 8v6M16 11h6" />
    </svg>
    HR Account Management
  </button>
)}

{canManageOrganization && (
  <button
    type="button"
    onClick={() => {
      router.push("/admin/hr-permissions");
    }}
    className="mt-2 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium text-slate-400 transition hover:bg-slate-800 hover:text-white"
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M12 3 20 6v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6l8-3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
    HR Permissions
  </button>
)}

            
          </div>

<button
  type="button"
  onClick={() => signOut({ redirectTo: "/signin" })}
  className="mb-5 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium text-slate-400 transition hover:bg-slate-800 hover:text-white"
>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    className="h-5 w-5"
    aria-hidden="true"
  >
    <path d="M10 17l5-5-5-5" />
    <path d="M15 12H3" />
    <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
  </svg>
  Logout
</button>

          <div className="mt-auto rounded-2xl border border-slate-700 bg-slate-800/70 p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M12 3v18M3 12h18" />
                <circle cx="12" cy="12" r="9" />
              </svg>
            </div>
            <p className="mt-3 text-sm font-semibold">Your workspace</p>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Manage employee records from one central dashboard.
            </p>
          </div>
        </aside>

        {/* Main workspace */}
        <div className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
          <div className="mx-auto max-w-[1500px]">
            {/* Top heading */}
            <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-600">
                  {activeView === "overview"
  ? "Workspace / Overview"
  : "Workspace / Employees"}
                </p>
                <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 md:text-4xl">
  {activeView === "overview" ? "Good to see you!" : "All Employees"}
</h1>


{session?.user && (
  <div className="mt-3 flex flex-wrap items-center gap-3">
    <span className="text-sm font-semibold text-slate-700">
      {session.user.name}
    </span>

    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold capitalize text-blue-700">
      {session.user.organizationRole ?? session.user.role}
    </span>
  </div>
)}


<p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 md:text-base">
  {activeView === "overview"
    ? "Here's your PeopleHub overview. Manage your workforce and keep employee information organized in one place."
    : `Manage and review your employee directory. Currently displaying ${employees.length} employees.`}
</p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
  {canCreateEmployees && (
  <button
    type="button"
    onClick={openAddForm}
    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-600/25 focus:outline-none focus:ring-4 focus:ring-blue-500/25 active:translate-y-0"
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
    Add Employee
  </button>
  )}
</div>
            </header>


{createdCredentials && (
  <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
    <h3 className="font-semibold">Employee login created</h3>

    <p className="mt-2">
      Email: <strong>{createdCredentials.email}</strong>
    </p>

    <p className="mt-1">
      Temporary password:{" "}
      <strong className="break-all">
        {createdCredentials.temporaryPassword}
      </strong>
    </p>

    <p className="mt-2">
      Share these credentials securely. The employee must change this
      password after their first login.
    </p>

    <div className="mt-4 flex flex-wrap gap-2">
      <button
        type="button"
        onClick={async () => {
          const credentials =
            `Email: ${createdCredentials.email}\n` +
            `Temporary password: ${createdCredentials.temporaryPassword}`;

          try {
            await navigator.clipboard.writeText(credentials);
            setCredentialsCopyStatus("Copied! Credentials are on your clipboard.");
          } catch {
            setCredentialsCopyStatus(
              "Unable to copy automatically. Please copy the credentials manually."
            );
          }
        }}
        className="cursor-pointer rounded-lg bg-amber-900 px-4 py-2.5 font-semibold text-white shadow-sm transition hover:bg-amber-950 focus:outline-none focus:ring-2 focus:ring-amber-700 focus:ring-offset-2 active:scale-95"
      >
        Copy credentials
      </button>

      <button
        type="button"
        onClick={() => {
          setCreatedCredentials(null);
          setCredentialsCopyStatus("");
        }}
        className="cursor-pointer rounded-lg border border-amber-400 bg-white px-4 py-2.5 font-semibold text-amber-900 transition hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-700 focus:ring-offset-2 active:scale-95"
      >
        Hide credentials
      </button>
    </div>

    {credentialsCopyStatus && (
      <p
        role="status"
        aria-live="polite"
        className="mt-3 rounded-lg bg-white/80 p-2 font-medium"
      >
        {credentialsCopyStatus}
      </p>
    )}
  </div>
)}


            {/* Notifications */}
            {formMessage && (
              <div
                role="status"
className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/80 px-5 py-4 text-sm font-medium text-emerald-900 shadow-sm"              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100">
                  ✓
                </span>
                {formMessage}
                <button
                  type="button"
                  onClick={() => setFormMessage("")}
                  className="ml-auto rounded-lg px-2 py-1 text-emerald-700 hover:bg-emerald-100"
                  aria-label="Dismiss message"
                >
                  ×
                </button>
              </div>
            )}

            {deleteError && (
              <div
                role="alert"
                className="m-6 rounded-2xl border border-red-200/80 bg-red-50 px-5 py-4 text-sm leading-6 text-red-800 shadow-sm"
              >
                {deleteError}
              </div>
            )}

            {/* Add/Edit form */}
            {showForm && (
              <section className="mb-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 bg-slate-50/70 px-6 py-5 sm:px-8">
                  <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
                    Employee details
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900">
                    {editingId !== null ? "Edit Employee" : "Add New Employee"}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Enter the employee information in the fields below.
                  </p>
                </div>

                <form onSubmit={handleSubmit} noValidate className="p-6 sm:p-8">
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {(
                      [
                        ["name", "Full name", "text"],
                        ["email", "Email address", "email"],
                        ["phone", "Phone number", "tel"],
                        ["department", "Department", "text"],
                        ["designation", "Designation", "text"],
                        ["salary", "Monthly salary (₹)", "number"],
                        ["joining_date", "Joining date", "date"],
                      ] as const
                    ).map(([field, label, type]) => (
                      <div key={field}>
                        <label
                          htmlFor={field}
                          className="mb-2 block text-sm font-semibold text-slate-700"
                        >
                          {label}
                        </label>
                        
{field === "department" ? (
  <select
    id={field}
    name={field}
    disabled={departmentsLoading || departments.length === 0}
    required
    value={formData.department}
    onChange={(event) => {
      const department = event.target.value;

      setFormData((current) => ({
        ...current,
        department,
        designation: "",
      }));

      setFieldErrors((current) => ({
        ...current,
        department: "",
        designation: "",
      }));
    }}
    className={`${inputClass} ${
      fieldErrors.department
        ? "border-red-500 focus:border-red-500 focus:ring-red-500"
        : ""
    }`}
  >
    <option value="">
  {departmentsLoading
    ? "Loading departments..."
    : departments.length === 0
      ? "No active departments available"
      : "Select department"}
</option>

{departments.map((department) => (
  <option key={department.id} value={department.name}>
    {department.name}
  </option>
))}
  </select>
) : field === "designation" ? (
  <select
    id={field}
    name={field}
    
    required
    value={formData.designation}
disabled={
  !formData.department ||
  designationsLoading ||
  designations.length === 0
}    onChange={(event) => {
      const designation = event.target.value;

      setFormData((current) => ({
        ...current,
        designation,
      }));

      setFieldErrors((current) => ({
        ...current,
        designation: "",
      }));
    }}
    className={`${inputClass} ${
      fieldErrors.designation
        ? "border-red-500 focus:border-red-500 focus:ring-red-500"
        : ""
    }`}
  >
    <option value="">
  {designationsLoading
    ? "Loading designations..."
    : designations.length === 0
      ? "No active designations available"
      : "Select designation"}
</option>

{designations.map((designation) => (
  <option key={designation.id} value={designation.name}>
    {designation.name}
  </option>
))}
  </select>
) : (
  <input
    id={field}
    name={field}
    type={field === "salary" ? "text" : type}
    inputMode={
      field === "phone"
        ? "numeric"
        : field === "salary"
          ? "decimal"
          : undefined
    }
    maxLength={
      field === "phone"
        ? 10
        : field === "name"
          ? 100
          : field === "email"
            ? 150
            : undefined
    }
    required
    value={formData[field]}
    min={field === "salary" ? "0" : undefined}
    step={field === "salary" ? "0.01" : undefined}
    onChange={(event) => {
      const rawValue = event.target.value;
      let value = rawValue;

      if (field === "phone") {
        value = rawValue.replace(/\D/g, "").slice(0, 10);
      }

      if (field === "name") {
        value = rawValue.replace(/[^a-zA-Z0-9 ]/g, "");
      }

      if (field === "salary") {
        if (!/^\d*\.?\d*$/.test(rawValue)) {
          return;
        }
      }

      setFormData((current) => ({
        ...current,
        [field]: value,
      }));

      if (fieldErrors[field]) {
        setFieldErrors((current) => ({
          ...current,
          [field]: "",
        }));
      }
    }}
    className={`${inputClass} ${
      fieldErrors[field]
        ? "border-red-500 focus:border-red-500 focus:ring-red-500"
        : ""
    }`}
    placeholder={
      field === "salary"
        ? "e.g. 45000"
        : field === "joining_date"
          ? undefined
          : `Enter ${label.toLowerCase()}`
    }
  />
)}

                        {fieldErrors[field] && (
  <p className="mt-1.5 flex items-start gap-1.5 text-sm text-red-600">
    <span aria-hidden="true" className="font-bold">!</span>
    <span>{fieldErrors[field]}</span>
  </p>
)}
                      </div>
                    ))}
                  </div>
                  
<div className="mt-6">
  <label
    htmlFor="employee-photo"
    className="mb-2 block text-sm font-semibold text-slate-700"
  >
    Employee Photo ID
  </label>

  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
    {photoPreview ? (
      // The preview is a short-lived blob URL and cannot use the
      // Next.js image optimizer.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoPreview}
        alt="Selected employee photo preview"
        className="h-24 w-24 rounded-xl border border-slate-200 object-cover"
      />
    ) : (
      <div className="flex h-24 w-24 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
        No photo
      </div>
    )}

    <div className="flex-1">
      <input
        id="employee-photo"
        name="photo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={saving}
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;

          setSelectedPhoto(null);
          setPhotoPreview(null);

          if (!file) return;

          if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            setFormError("Choose a JPEG, PNG, or WebP image.");
            event.target.value = "";
            return;
          }

          if (file.size > 2 * 1024 * 1024) {
            setFormError("Photo must be 2 MB or smaller.");
            event.target.value = "";
            return;
          }

          setFormError("");
          setSelectedPhoto(file);
          setPhotoPreview(URL.createObjectURL(file));
        }}
        className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
      />

      <p className="mt-2 text-xs text-slate-500">
        JPEG, PNG, or WebP. Maximum size: 2 MB.
      </p>
    </div>
  </div>
</div>


                  {formError && (
                    <p
                      role="alert"
                      className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                    >
                      {formError}
                    </p>
                  )}

                  <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-100 pt-6">
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/15 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {saving
                        ? "Saving..."
                        : editingId !== null
                          ? "Save Changes"
                          : "Save Employee"}
                    </button>
                    <button
                      type="button"
                      onClick={closeForm}
                      disabled={saving}
                      className="rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* Statistics */}
            <section className="mb-8 grid gap-5 sm:grid-cols-2">
              <div className="group rounded-2xl border border-slate-200/70 bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5 sm:p-7">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-500">
                      Total Employees
                    </p>
                    <p className="mt-3 text-4xl font-bold tracking-tight text-slate-950 tabular-nums">
                      {totalEmployees.toLocaleString("en-IN")}
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      Across your organization
                    </p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      className="h-6 w-6"
                      aria-hidden="true"
                    >
                      <circle cx="9" cy="7" r="4" />
                      <path d="M3 21v-2a6 6 0 0 1 12 0v2M16 11a4 4 0 1 0 0-8M21 21v-2a6 6 0 0 0-4-5.66" />
                    </svg>
                  </div>
                </div>
              </div>

              <div className="group rounded-2xl border border-slate-200/70 bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5 sm:p-7">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-500">
                      Departments on this page
                    </p>
                    <p className="mt-3 text-4xl font-bold tracking-tight text-slate-950 tabular-nums">
                      {departmentCount}
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      Unique departments in current results
                    </p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      className="h-6 w-6"
                      aria-hidden="true"
                    >
                      <rect x="3" y="7" width="18" height="14" rx="2" />
                      <path d="M8 7V4h8v3M3 12h18M10 12v3h4v-3" />
                    </svg>
                  </div>
                </div>
              </div>
            </section>

            {/* Employee directory */}
            <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
              <div className="flex flex-col gap-5 border-b border-slate-100 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">
                    Employee Directory
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {activeView === "overview"
  ? "View and manage your employee records."
  : `Showing all ${employees.length} employees.`}
                  </p>
                </div>

                <div className="relative w-full sm:max-w-sm">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-4-4" />
                  </svg>
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => handleSearch(event.target.value)}
                    placeholder="Search name, email, department..."
                    aria-label="Search employees"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-11 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="m-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                >
                  <p className="font-semibold">Couldn&apos;t load employees</p>
                  <p className="mt-1">{error}</p>
                  <button
                    type="button"
                    onClick={() => setRefreshKey((current) => current + 1)}
                    className="mt-3 font-semibold underline underline-offset-2"
                  >
                    Try again
                  </button>
                </div>
              )}

              {loading && (
                <div className="space-y-4 p-8">
                  <div className="h-4 w-48 animate-pulse rounded bg-slate-100" />
                  <div className="h-12 animate-pulse rounded-xl bg-slate-50" />
                  <div className="h-12 animate-pulse rounded-xl bg-slate-50" />
                  <p className="text-center text-sm text-slate-500">
                    Loading employee records...
                  </p>
                </div>
              )}

              {!loading && !error && employees.length === 0 && (
                <div className="px-6 py-16 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      className="h-8 w-8"
                      aria-hidden="true"
                    >
                      <circle cx="9" cy="7" r="4" />
                      <path d="M3 21v-2a6 6 0 0 1 12 0v2M19 8v6M16 11h6" />
                    </svg>
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-slate-900">
                    {search ? "No matching employees" : "No employees yet"}
                  </h3>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
                    {search
                      ? "Try a different name, email, or department."
                      : "Get started by adding your first employee to the directory."}
                  </p>
                  {!search && canCreateEmployees && (
                    <button
                      type="button"
                      onClick={openAddForm}
                      className="mt-5 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                    >
                      Add your first employee
                    </button>
                  )}
                </div>
              )}

              {!loading && !error && employees.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1000px] text-left text-sm">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-6 py-4">Employee</th>
                        <th className="px-5 py-4">Department</th>
                        <th className="px-5 py-4">Designation</th>
                        <th className="px-5 py-4">Salary</th>
                        <th className="px-5 py-4">Joining Date</th>
                        <th className="px-6 py-4 text-right">Actions</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {employees.map((employee) => (
                        <tr
                          key={employee.id}
                          className="transition-colors duration-150 hover:bg-blue-50/60"
                        >
                          <td className="px-6 py-5">
                            <div className="flex items-center gap-3">
                              
{employee.has_photo ? (
  // Employee photos are tenant-protected API responses; the optimizer
  // would request them without the user's session cookie.
  // eslint-disable-next-line @next/next/no-img-element
  <img
    src={`/api/employees/${employee.id}/photo`}
    alt={`${employee.name}'s photo`}
    className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-inset ring-slate-200"
  />
) : (
  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700 ring-1 ring-inset ring-blue-100">
    {initials(employee.name)}
  </div>
)}

                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800">
                                  {employee.name}
                                </p>
                                

<span
  className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
    employee.account_type === "hr"
      ? "bg-violet-100 text-violet-700"
      : employee.account_type === "employee"
      ? "bg-blue-100 text-blue-700"
      : "bg-slate-100 text-slate-600"
  }`}
>
  {employee.account_type === "hr"
    ? "HR ACCOUNT"
    : employee.account_type === "employee"
    ? "EMPLOYEE"
    : "NO LOGIN"}
</span>
                                <p className="mt-1 max-w-[230px] truncate text-xs text-slate-500">
                                  {employee.email}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-5">
                            <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700">
                              {employee.department}
                            </span>
                          </td>

                          <td className="px-5 py-5 text-slate-600">
                            {employee.designation}
                          </td>

                          <td className="whitespace-nowrap px-5 py-5 font-semibold text-slate-800">
                            ₹{formatSalary(employee.salary)}
                          </td>

                          <td className="whitespace-nowrap px-5 py-5 text-slate-500">
                            {formatDate(String(employee.joining_date))}
                          </td>

                          <td className="whitespace-nowrap px-6 py-5">
                            <div className="flex items-center justify-end gap-2">
                              {canManageEmployeePermissions &&
                                (employee.account_type === "employee" ||
                                  (canManageOrganization &&
                                    employee.account_type === "hr")) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (employee.account_type === "hr") {
                                        if (!employee.account_membership_id) {
                                          alert(
                                            "HR membership could not be found."
                                          );
                                          return;
                                        }

                                        router.push(
                                          `/admin/hr-permissions?membershipId=${employee.account_membership_id}`
                                        );

                                        return;
                                      }

                                      void openEmployeePermissions(
                                        employee.id
                                      );
                                    }}
                                    disabled={
                                      deletingId === employee.id ||
                                      permissionsLoading
                                    }
                                    className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-violet-700 transition hover:border-violet-300 hover:bg-violet-50 disabled:opacity-50"
                                  >
                                    Manage Permissions
                                  </button>
                                )}

                              {canManageDocuments && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    router.push(`/employees/${employee.id}/documents`);
                                  }}
                                  disabled={deletingId === employee.id}
                                  className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
                                >
                                  Upload Documents
                                </button>
                              )}

                              {canEditEmployees && (
                                <button
                                  type="button"
                                  onClick={() => openEditForm(employee)}
                                  disabled={deletingId === employee.id}
                                  className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-50 disabled:opacity-50"
                                >
                                  Edit
                                </button>
                              )}

                              {canDeleteEmployees && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEmployee(employee)}
                                  disabled={deletingId === employee.id}
                                  className="rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50 disabled:opacity-50"
                                >
                                  {deletingId === employee.id
                                    ? "Deleting..."
                                    : "Delete"}
                                </button>
                              )}

                              {!canManageEmployeePermissions &&
                                !canManageDocuments &&
                                !canEditEmployees &&
                                !canDeleteEmployees && (
                                  <span className="text-xs text-slate-400">
                                    View only
                                  </span>
                                )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              
{permissionsEmployeeId !== null && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
    <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Manage Employee Permissions
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Employee ID: {permissionsEmployeeId}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setPermissionsEmployeeId(null);
            setPermissionsMessage("");
            setPermissionsError("");
          }}
          className="rounded-lg px-3 py-1 text-slate-500 hover:bg-slate-100"
          aria-label="Close permissions"
        >
          ✕
        </button>
      </div>

      {permissionsLoading ? (
        <p className="py-6 text-sm text-slate-500">
          Loading permissions...
        </p>
      ) : (
        <>
          <div className="space-y-3">
            {EMPLOYEE_PERMISSION_LABELS.map((permission) => (
              <label
                key={permission.key}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4 transition hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={employeePermissions[permission.key]}
                  onChange={(event) =>
                    setEmployeePermissions((current) => ({
                      ...current,
                      [permission.key]: event.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                />

                <span>
                  <span className="block text-sm font-semibold text-slate-800">
                    {permission.label}
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    {permission.description}
                  </span>
                </span>
              </label>
            ))}
          </div>

          {permissionsMessage && (
            <p className="mt-4 text-sm text-emerald-700" role="status">
              {permissionsMessage}
            </p>
          )}

          {permissionsError && (
            <p className="mt-4 text-sm text-red-600" role="alert">
              {permissionsError}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setPermissionsEmployeeId(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>

            <button
              type="button"
onClick={() => {
  setPermissionsError("");
  setShowPermissionsConfirmation(true);
}}              disabled={
  permissionsSaving ||
  EMPLOYEE_PERMISSION_LABELS.every(
    (permission) =>
      employeePermissions[permission.key] ===
      originalEmployeePermissions[permission.key]
  )
}
              className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:opacity-50"
            >
              {permissionsSaving ? "Saving..." : "Save Permissions"}
            </button>
          </div>
        </>
      )}
    </div>
  </div>
)}

{showPermissionsConfirmation && permissionsEmployeeId !== null && (
  <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4">
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="permission-confirmation-title"
      className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
    >
      <h2
        id="permission-confirmation-title"
        className="text-xl font-bold text-slate-900"
      >
        Confirm Permission Changes
      </h2>

      <p className="mt-2 text-sm text-slate-600">
        Review the following changes before saving them.
      </p>

      <div className="mt-5 space-y-3">
        {EMPLOYEE_PERMISSION_LABELS.filter(
          (permission) =>
            employeePermissions[permission.key] !==
            originalEmployeePermissions[permission.key]
        ).map((permission) => {
          const isGranted = employeePermissions[permission.key];

          return (
            <div
              key={permission.key}
              className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3"
            >
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  {permission.label}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {permission.description}
                </p>
              </div>

              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  isGranted
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-red-50 text-red-700"
                }`}
              >
                {isGranted ? "Grant" : "Revoke"}
              </span>
            </div>
          );
        })}
      </div>

      <p className="mt-4 text-sm text-slate-600">
        Are you sure you want to apply these permission changes?
      </p>

      {permissionsError && (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {permissionsError}
        </p>
      )}

      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={() => setShowPermissionsConfirmation(false)}
          disabled={permissionsSaving}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          Go Back
        </button>

        <button
          type="button"
          onClick={() => void saveEmployeePermissions()}
          disabled={permissionsSaving}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:opacity-50"
        >
          {permissionsSaving ? "Saving..." : "Confirm and Save"}
        </button>
      </div>
    </div>
  </div>
)}


              {/* Pagination */}
              {activeView === "overview" && !loading && !error && (
                <div className="flex flex-col gap-4 border-t border-slate-100 bg-white px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-5 text-slate-500 sm:text-sm">
                    Showing{" "}
                    <span className="font-semibold text-slate-800">
                      {employees.length}
                    </span>{" "}
                    on this page of{" "}
                    <span className="font-semibold text-slate-800">
                      {totalEmployees}
                    </span>{" "}
                    employees
                  </p>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setPage((current) => Math.max(1, current - 1))
                      }
                      disabled={page <= 1}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:px-4 sm:text-sm"
                    >
                      Previous
                    </button>

                    <span className="whitespace-nowrap text-xs font-medium text-slate-500 sm:text-sm">
                      Page {page} of {totalPages}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        setPage((current) =>
                          Math.min(totalPages, current + 1)
                        )
                      }
                      disabled={page >= totalPages}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:px-4 sm:text-sm"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>



            <footer className="py-6 text-center text-xs text-slate-400">
              PeopleHub · Employee Management System
            </footer>
          </div>
        </div>
      </div>
    </main>
  );
}
