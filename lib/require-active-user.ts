import { auth } from "@/lib/auth";
import pool from "@/lib/db";
import { NextResponse } from "next/server";

export type HRPermissions = {
  view_employees: boolean;
  create_employees: boolean;
  edit_employees: boolean;
  delete_employees: boolean;
  manage_employee_documents: boolean;
  manage_employee_permissions: boolean;
  manage_leave_requests: boolean;
};

const DEFAULT_PERMISSIONS: HRPermissions = {
  view_employees: false,
  create_employees: false,
  edit_employees: false,
  delete_employees: false,
  manage_employee_documents: false,
  manage_employee_permissions: false,
  manage_leave_requests: false,
};

function normalizePermissions(value: unknown): HRPermissions {
  const stored =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};

  return {
    view_employees:
      typeof stored.view_employees === "boolean"
        ? stored.view_employees
        : DEFAULT_PERMISSIONS.view_employees,
    create_employees:
      typeof stored.create_employees === "boolean"
        ? stored.create_employees
        : DEFAULT_PERMISSIONS.create_employees,
    edit_employees:
      typeof stored.edit_employees === "boolean"
        ? stored.edit_employees
        : DEFAULT_PERMISSIONS.edit_employees,
    delete_employees:
      typeof stored.delete_employees === "boolean"
        ? stored.delete_employees
        : DEFAULT_PERMISSIONS.delete_employees,
    manage_employee_documents:
      typeof stored.manage_employee_documents === "boolean"
        ? stored.manage_employee_documents
        : DEFAULT_PERMISSIONS.manage_employee_documents,
    manage_employee_permissions:
      typeof stored.manage_employee_permissions === "boolean"
        ? stored.manage_employee_permissions
        : DEFAULT_PERMISSIONS.manage_employee_permissions,
    manage_leave_requests:
      typeof stored.manage_leave_requests === "boolean"
        ? stored.manage_leave_requests
        : DEFAULT_PERMISSIONS.manage_leave_requests,
  };
}

export async function requireActiveUser() {
  const session = await auth();

  if (
    !session?.user?.id ||
    !session.user.email ||
    !session.user.activeOrganizationId ||
    !session.user.membershipId
  ) {
    return {
      user: null,
      response: NextResponse.json(
        {
          success: false,
          message: "Please sign in with an active organization.",
        },
        { status: 401 }
      ),
    };
  }

  try {
    const result = await pool.query(
      `SELECT
         h.id AS legacy_hr_id,
         COALESCE(h.full_name, u.display_name) AS full_name,
         u.email,
         h.role AS legacy_role,
         h.employee_id,
         u.id AS global_user_id,
         u.is_active AS global_is_active,
         u.must_change_password AS global_must_change_password,
         m.id AS membership_id,
         m.organization_id,
         m.role AS organization_role,
         m.is_active AS membership_is_active,
         m.permissions,
         o.status AS organization_status,
         h.is_active AS legacy_is_active,
         h.must_change_password AS legacy_must_change_password
       FROM users u
       INNER JOIN organization_memberships m
         ON m.user_id = u.id
       INNER JOIN organizations o
         ON o.id = m.organization_id
       LEFT JOIN legacy_identity_mappings lim
         ON lim.user_id = u.id
        AND lim.organization_id = m.organization_id
        AND lim.source_table = 'hr_users'
       LEFT JOIN hr_users h
         ON h.id = lim.legacy_id
       WHERE u.id = $1
         AND LOWER(u.email) = LOWER($2)
         AND m.id = $3
         AND m.organization_id = $4
         AND m.is_active = TRUE
         AND o.status = 'active'
         AND u.is_active = TRUE
         AND (h.id IS NULL OR h.is_active = TRUE)
         AND m.role IN ('owner', 'admin', 'hr')
       LIMIT 1`,
      [
        session.user.id,
        session.user.email,
        session.user.membershipId,
        session.user.activeOrganizationId,
      ]
    );

    const user = result.rows[0];

    if (!user) {
      return {
        user: null,
        response: NextResponse.json(
          {
            success: false,
            message:
              "Your account or organization access is inactive or unavailable.",
          },
          { status: 403 }
        ),
      };
    }

    if (
      user.global_must_change_password 
    ) {
      return {
        user: null,
        response: NextResponse.json(
          {
            success: false,
            message: "Change your temporary password before continuing.",
          },
          { status: 403 }
        ),
      };
    }

    return {
      user: {
        ...user,
        id:
          user.legacy_hr_id === null
            ? null
            : Number(user.legacy_hr_id),
        legacy_hr_id:
          user.legacy_hr_id === null
            ? null
            : Number(user.legacy_hr_id),
        global_user_id: String(user.global_user_id),
        organization_id: String(user.organization_id),
        membership_id: String(user.membership_id),
        // Keep the raw organization role available for authorization
        // checks (for example, only an Owner may edit organization
        // settings), while "role" remains the legacy-compatible value.
        organization_role: user.organization_role as
          | "owner"
          | "admin"
          | "hr",
        role:
          user.organization_role === "owner" ||
          user.organization_role === "admin"
            ? "admin"
            : "hr",
        permissions: normalizePermissions(user.permissions),
      },
      response: null,
    };
  } catch (error) {
    console.error("Active-user verification failed:", error);

    return {
      user: null,
      response: NextResponse.json(
        {
          success: false,
          message: "Unable to verify your account.",
        },
        { status: 500 }
      ),
    };
  }
}