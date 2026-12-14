import { auth } from "@/lib/auth";
import pool from "@/lib/db";
import { NextResponse } from "next/server";

export type EmployeePermissions = {
  view_profile: boolean;
  edit_profile: boolean;
  apply_leave: boolean;
  view_leave_requests: boolean;
};

const DEFAULT_EMPLOYEE_PERMISSIONS: EmployeePermissions = {
  view_profile: false,
  edit_profile: false,
  apply_leave: false,
  view_leave_requests: false,
};

function normalizePermissions(value: unknown): EmployeePermissions {
  const stored =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};

  return {
    view_profile:
      typeof stored.view_profile === "boolean"
        ? stored.view_profile
        : DEFAULT_EMPLOYEE_PERMISSIONS.view_profile,
    edit_profile:
      typeof stored.edit_profile === "boolean"
        ? stored.edit_profile
        : DEFAULT_EMPLOYEE_PERMISSIONS.edit_profile,
    apply_leave:
      typeof stored.apply_leave === "boolean"
        ? stored.apply_leave
        : DEFAULT_EMPLOYEE_PERMISSIONS.apply_leave,
    view_leave_requests:
      typeof stored.view_leave_requests === "boolean"
        ? stored.view_leave_requests
        : DEFAULT_EMPLOYEE_PERMISSIONS.view_leave_requests,
  };
}

export async function requireActiveEmployee() {
  const session = await auth();

  if (
    !session?.user?.id ||
    !session.user.email ||
    session.user.organizationRole !== "employee" ||
    !session.user.employeeId ||
    !session.user.activeOrganizationId ||
    !session.user.membershipId
  ) {
    return {
      employee: null,
      response: NextResponse.json(
        {
          success: false,
          message: "Employee sign-in with an active organization is required.",
        },
        { status: 401 }
      ),
    };
  }

  try {
    const result = await pool.query(
      `SELECT
         e.id AS employee_id,
         e.employee_code,
         e.name,
         e.email,
         e.phone,
         e.department,
         e.designation,
         e.salary,
         e.joining_date,
         e.organization_id,
         u.id AS global_user_id,
         u.is_active AS global_is_active,
         u.must_change_password AS global_must_change_password,
         m.id AS membership_id,
         m.role AS organization_role,
         m.permissions,
         m.is_active AS membership_is_active,
         o.status AS organization_status,
         eu.id AS employee_user_id,
         eu.is_active AS legacy_is_active,
         eu.must_change_password AS legacy_must_change_password
       FROM users u
       INNER JOIN organization_memberships m
         ON m.user_id = u.id
       INNER JOIN organizations o
         ON o.id = m.organization_id
       INNER JOIN employees e
         ON e.id = m.employee_id
        AND e.organization_id = m.organization_id
       LEFT JOIN legacy_identity_mappings lim
         ON lim.user_id = u.id
        AND lim.organization_id = m.organization_id
        AND lim.source_table = 'employee_users'
       LEFT JOIN employee_users eu
         ON eu.id = lim.legacy_id
       WHERE u.id = $1
         AND LOWER(u.email) = LOWER($2)
         AND m.id = $3
         AND m.organization_id = $4
         AND m.employee_id = $5
         AND m.role = 'employee'
         AND m.is_active = TRUE
         AND o.status = 'active'
         AND u.is_active = TRUE
       LIMIT 1`,
      [
        session.user.id,
        session.user.email,
        session.user.membershipId,
        session.user.activeOrganizationId,
        session.user.employeeId,
      ]
    );

    const employee = result.rows[0];

    if (!employee) {
      return {
        employee: null,
        response: NextResponse.json(
          {
            success: false,
            message:
              "Your employee account or organization access is inactive or unavailable.",
          },
          { status: 403 }
        ),
      };
    }

    if (employee.global_must_change_password) {
      return {
        employee: null,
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
      employee: {
        ...employee,
        employee_user_id: employee.employee_user_id
          ? String(employee.employee_user_id)
          : null,
        employee_id: Number(employee.employee_id),
        global_user_id: String(employee.global_user_id),
        organization_id: String(employee.organization_id),
        membership_id: String(employee.membership_id),
        permissions: normalizePermissions(employee.permissions),
      },
      response: null,
    };
  } catch (error) {
    console.error("Active-employee verification failed:", error);

    return {
      employee: null,
      response: NextResponse.json(
        {
          success: false,
          message: "Unable to verify your employee account.",
        },
        { status: 500 }
      ),
    };
  }
}