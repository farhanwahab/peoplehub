
import { requireActiveUser } from "@/lib/require-active-user";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const ALLOWED_PERMISSIONS = [
  "view_profile",
  "edit_profile",
  "apply_leave",
  "view_leave_requests",
] as const;

type EmployeePermissions = {
  view_profile: boolean;
  edit_profile: boolean;
  apply_leave: boolean;
  view_leave_requests: boolean;
};

function parseEmployeeId(id: string): number | null {
  if (!/^[1-9]\d*$/.test(id)) {
    return null;
  }

  const parsed = Number(id);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function validatePermissions(
  value: unknown
): value is EmployeePermissions {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const permissions = value as Record<string, unknown>;

  return (
    Object.keys(permissions).length === ALLOWED_PERMISSIONS.length &&
    ALLOWED_PERMISSIONS.every(
      (key) => typeof permissions[key] === "boolean"
    )
  );
}

async function checkAccess(
  employeeId: number,
  organizationId: string | number,
  user: {
    id: string | number | null;
    membership_id: string | number;
    legacy_hr_id: number | null;
    role: string;
    permissions?: Record<string, boolean>;
  }
) {
  const result = await pool.query(
    `SELECT
       e.id,
       e.assigned_hr_membership_id,
       e.assigned_hr_id,
       employee_membership.id AS employee_membership_id,
       employee_membership.permissions
     FROM employees e
     LEFT JOIN organization_memberships employee_membership
       ON employee_membership.employee_id = e.id
      AND employee_membership.organization_id = e.organization_id
      AND employee_membership.role = 'employee'
     WHERE e.id = $1
       AND e.organization_id = $2
     LIMIT 1`,
    [employeeId, organizationId]
  );

  const employee = result.rows[0];

  if (!employee) {
    return {
      employee: null,
      response: NextResponse.json(
        { success: false, message: "Employee not found." },
        { status: 404 }
      ),
    };
  }

  if (user.role === "hr") {
    if (!user.permissions?.manage_employee_permissions) {
      return {
        employee: null,
        response: NextResponse.json(
          {
            success: false,
            message: "You do not have permission to manage employee permissions.",
          },
          { status: 403 }
        ),
      };
    }

    const assignedToThisHr =
      Number(employee.assigned_hr_membership_id) ===
        Number(user.membership_id) ||
      (user.legacy_hr_id !== null &&
        Number(employee.assigned_hr_id) ===
          Number(user.legacy_hr_id));

    if (!assignedToThisHr) {
      return {
        employee: null,
        response: NextResponse.json(
          {
            success: false,
            message: "You can only manage permissions for employees assigned to you.",
          },
          { status: 403 }
        ),
      };
    }
  } else if (user.role !== "admin") {
    return {
      employee: null,
      response: NextResponse.json(
        {
          success: false,
          message: "Only Admin or authorized HR can manage employee permissions.",
        },
        { status: 403 }
      ),
    };
  }

  if (!employee.employee_membership_id) {
    return {
      employee: null,
      response: NextResponse.json(
        {
          success: false,
          message: "This employee does not have a login account yet.",
        },
        { status: 404 }
      ),
    };
  }

  return { employee, response: null };
}

// GET: Read an employee's current permissions
export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  const { id } = await context.params;
  const employeeId = parseEmployeeId(id);

  if (employeeId === null) {
    return NextResponse.json(
      { success: false, message: "Invalid employee ID." },
      { status: 400 }
    );
  }

  try {
    const result = await checkAccess(employeeId, access.user.organization_id, access.user);

    if (result.response) {
      return result.response;
    }

    return NextResponse.json({
      success: true,
      permissions: result.employee.permissions,
    });
  } catch (error) {
    console.error("Get employee permissions failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to load employee permissions." },
      { status: 500 }
    );
  }
}

// PUT: Replace an employee's permissions
export async function PUT(
  request: NextRequest,
  context: RouteContext
) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  const { id } = await context.params;
  const employeeId = parseEmployeeId(id);

  if (employeeId === null) {
    return NextResponse.json(
      { success: false, message: "Invalid employee ID." },
      { status: 400 }
    );
  }

  try {
    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      !("permissions" in body) ||
      !validatePermissions(body.permissions)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Provide a valid value for all four employee permissions.",
        },
        { status: 400 }
      );
    }

    const result = await checkAccess(employeeId,  access.user.organization_id, access.user);

    if (result.response) {
      return result.response;
    }

    const updateResult = await pool.query(
      `UPDATE organization_memberships
       SET permissions = $1::jsonb,
           updated_at = NOW()
       WHERE id = $2
         AND organization_id = $3
         AND role = 'employee'
       RETURNING permissions`,
      [
        JSON.stringify(body.permissions),
        result.employee.employee_membership_id,
        access.user.organization_id,
      ]
    );

    if (updateResult.rowCount === 0) {
      return NextResponse.json(
        { success: false, message: "Employee login account not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Employee permissions updated successfully.",
      permissions: updateResult.rows[0].permissions,
    });
  } catch (error) {
    console.error("Update employee permissions failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update employee permissions." },
      { status: 500 }
    );
  }
}
