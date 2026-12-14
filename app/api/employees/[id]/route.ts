import { requireActiveUser } from "@/lib/require-active-user";
import {
  isValidEmail,
  isValidIsoDate,
  isValidOrganizationLabel,
  isValidPersonName,
  isValidPhone,
  isValidSalary,
  parsePositiveId,
} from "@/lib/validation";
import { NextRequest, NextResponse } from "next/server";
import type { PoolClient } from "pg";
import pool from "@/lib/db";
import { writeAuditLog } from "@/lib/audit-log";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type EmployeeAssignment = {
  id: number;
  email: string;
  assigned_hr_membership_id: string | number | null;
  assigned_hr_id: string | number | null;
};

type ActiveUser = Awaited<
  ReturnType<typeof requireActiveUser>
>["user"];

function canManageEmployee(
  user: NonNullable<ActiveUser>,
  employee: EmployeeAssignment
): boolean {
  if (user.role === "admin") return true;

  if (user.role !== "hr") return false;

  return (
    Number(employee.assigned_hr_membership_id) ===
      Number(user.membership_id) ||
    (user.legacy_hr_id !== null &&
      Number(employee.assigned_hr_id) === Number(user.legacy_hr_id))
  );
}

async function lockEmployee(
  client: PoolClient,
  employeeId: number,
  organizationId: string
): Promise<EmployeeAssignment | null> {
  const result = await client.query(
    `SELECT
       id,
       email,
       assigned_hr_membership_id,
       assigned_hr_id
     FROM employees
     WHERE id = $1
       AND organization_id = $2
     FOR UPDATE`,
    [employeeId, organizationId]
  );

  return result.rows[0] ?? null;
}

// PUT: Update an existing employee.
export async function PUT(
  request: NextRequest,
  context: RouteContext
) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  const user = access.user;

  if (
    user.role === "hr" &&
    !user.permissions.edit_employees
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to edit employees.",
      },
      { status: 403 }
    );
  }

  if (!["admin", "hr"].includes(user.role)) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to edit employees.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const employeeId = parsePositiveId(id);

  if (employeeId === null) {
    return NextResponse.json(
      { success: false, message: "Invalid employee ID" },
      { status: 400 }
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid request body." },
      { status: 400 }
    );
  }

  const data =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;

  if (!data) {
    return NextResponse.json(
      { success: false, message: "Invalid request body." },
      { status: 400 }
    );
  }

  const name = data.name;
  const email = data.email;
  const phone = data.phone;
  const department = data.department;
  const designation = data.designation;
  const salary = data.salary;
  const joiningDate = data.joining_date;

  if (
    !isValidPersonName(name) ||
    !isValidEmail(email, 150) ||
    !isValidPhone(phone) ||
    !isValidOrganizationLabel(department) ||
    !isValidOrganizationLabel(designation) ||
    !isValidSalary(salary) ||
    !isValidIsoDate(joiningDate)
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "Please provide valid employee details.",
      },
      { status: 400 }
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const employee = await lockEmployee(
      client,
      employeeId,
      user.organization_id
    );

    if (!employee) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        { success: false, message: "Employee not found." },
        { status: 404 }
      );
    }

    if (!canManageEmployee(user, employee)) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message: "You do not have permission to update this employee.",
        },
        { status: 403 }
      );
    }

    // The department and designation must belong to this organization
    // and to the same department.
    const organizationUnit = await client.query(
      `SELECT d.id
       FROM departments d
       INNER JOIN department_designations dd
         ON dd.department_id = d.id
        AND dd.organization_id = d.organization_id
       WHERE d.organization_id = $1
         AND LOWER(d.name) = LOWER($2)
         AND d.is_active = TRUE
         AND LOWER(dd.name) = LOWER($3)
         AND dd.is_active = TRUE
       LIMIT 1`,
      [
        user.organization_id,
        department.trim(),
        designation.trim(),
      ]
    );

    if (organizationUnit.rowCount === 0) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message:
            "Select a department and designation that belong to your organization.",
        },
        { status: 400 }
      );
    }

    // If the profile email changes, keep the linked login identity in
    // sync. A global identity shared by several organizations keeps one
    // email address, so check for conflicts before updating.
    if (normalizedEmail !== employee.email.toLowerCase()) {
      const membershipResult = await client.query(
        `SELECT
           m.user_id,
           u.email AS login_email,
           u.id AS global_user_id
         FROM organization_memberships m
         INNER JOIN users u ON u.id = m.user_id
         WHERE m.organization_id = $1
           AND m.employee_id = $2
         LIMIT 1
         FOR UPDATE OF m, u`,
        [user.organization_id, employeeId]
      );

      const membership = membershipResult.rows[0];

      if (
        membership &&
        String(membership.login_email).toLowerCase() ===
          employee.email.toLowerCase()
      ) {
        const conflict = await client.query(
          `SELECT id
           FROM users
           WHERE LOWER(email) = $1
             AND id <> $2
           LIMIT 1`,
          [normalizedEmail, membership.global_user_id]
        );

        if (conflict.rowCount) {
          await client.query("ROLLBACK");

          return NextResponse.json(
            {
              success: false,
              message:
                "A PeopleHub account with this email already exists.",
            },
            { status: 409 }
          );
        }

        await client.query(
          `UPDATE users
           SET email = $1,
               updated_at = NOW()
           WHERE id = $2`,
          [normalizedEmail, membership.global_user_id]
        );
      }

      // Keep legacy employee login rows consistent when they exist.
      await client.query(
        `UPDATE employee_users
         SET email = $1,
             updated_at = NOW()
         WHERE employee_id = $2
           AND LOWER(email) = LOWER($3)`,
        [normalizedEmail, employeeId, employee.email]
      );
    }

    const result = await client.query(
      `UPDATE employees
       SET name = $1,
           email = $2,
           phone = $3,
           department = $4,
           designation = $5,
           salary = $6,
           joining_date = $7,
           updated_at = NOW()
       WHERE id = $8
         AND organization_id = $9
       RETURNING *`,
      [
        name.trim(),
        normalizedEmail,
        phone.trim(),
        department.trim(),
        designation.trim(),
        Number(salary),
        joiningDate,
        employeeId,
        user.organization_id,
      ]
    );

    await client.query("COMMIT");

    await writeAuditLog(
      {
        action: "employee.updated",
        organizationId: user.organization_id,
        actorUserId: user.global_user_id,
        actorMembershipId: user.membership_id,
        targetType: "employee",
        targetId: employeeId,
        metadata: { email: normalizedEmail },
      },
      request
    );

    return NextResponse.json({
      success: true,
      message: "Employee updated successfully",
      employee: result.rows[0],
    });
  } catch (error: unknown) {
    await client.query("ROLLBACK").catch(() => undefined);

    const dbError = error as { code?: string };

    if (dbError.code === "23505") {
      return NextResponse.json(
        { success: false, message: "This email is already in use" },
        { status: 409 }
      );
    }

    console.error("Update employee failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update employee" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}

// DELETE: Delete an employee profile and its organization membership.
export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  const user = access.user;

  if (
    user.role === "hr" &&
    !user.permissions.delete_employees
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to delete employees.",
      },
      { status: 403 }
    );
  }

  if (!["admin", "hr"].includes(user.role)) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to delete employees.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const employeeId = parsePositiveId(id);

  if (employeeId === null) {
    return NextResponse.json(
      { success: false, message: "Invalid employee ID" },
      { status: 400 }
    );
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const employee = await lockEmployee(
      client,
      employeeId,
      user.organization_id
    );

    if (!employee) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        { success: false, message: "Employee not found." },
        { status: 404 }
      );
    }

    if (!canManageEmployee(user, employee)) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message: "You do not have permission to delete this employee.",
        },
        { status: 403 }
      );
    }

    if (
      user.employee_id !== null &&
      user.employee_id !== undefined &&
      Number(user.employee_id) === employeeId
    ) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message:
            "You cannot delete your own employee profile while signed in.",
        },
        { status: 409 }
      );
    }

    const membershipsResult = await client.query(
      `SELECT id, user_id, role
       FROM organization_memberships
       WHERE organization_id = $1
         AND employee_id = $2
       FOR UPDATE`,
      [user.organization_id, employeeId]
    );

    const memberships = membershipsResult.rows;

    if (
      memberships.some((membership) =>
        ["owner", "admin"].includes(membership.role)
      )
    ) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message:
            "This employee profile belongs to an Owner or Admin account. Transfer that account before deleting the profile.",
        },
        { status: 409 }
      );
    }

    const hrMembershipIds = memberships
      .filter((membership) => membership.role === "hr")
      .map((membership) => membership.id);

    if (hrMembershipIds.length > 0) {
      const leaveHistory = await client.query(
        `SELECT 1
         FROM hr_leave_requests
         WHERE organization_id = $1
           AND (
             hr_membership_id = ANY($2::bigint[])
             OR hr_user_id IN (
               SELECT id
               FROM hr_users
               WHERE employee_id = $3
             )
           )
         LIMIT 1`,
        [
          user.organization_id,
          hrMembershipIds,
          employeeId,
        ]
      );

      if (leaveHistory.rowCount) {
        await client.query("ROLLBACK");

        return NextResponse.json(
          {
            success: false,
            message:
              "This HR account has leave history and cannot be deleted. Deactivate the HR membership instead.",
          },
          { status: 409 }
        );
      }
    }

    // Release employees assigned to an HR account that is being removed.
    if (hrMembershipIds.length > 0) {
      await client.query(
        `UPDATE employees
         SET assigned_hr_membership_id = NULL,
             updated_at = NOW()
         WHERE organization_id = $1
           AND assigned_hr_membership_id = ANY($2::bigint[])`,
        [user.organization_id, hrMembershipIds]
      );
    }

    // Detach legacy Enspirit HR references before deleting the profile.
    const legacyHrResult = await client.query(
      `SELECT id
       FROM hr_users
       WHERE employee_id = $1`,
      [employeeId]
    );

    const legacyHrIds = legacyHrResult.rows.map((row) => row.id);

    if (legacyHrIds.length > 0) {
      await client.query(
        `UPDATE employees
         SET assigned_hr_id = NULL,
             updated_at = NOW()
         WHERE organization_id = $1
           AND assigned_hr_id = ANY($2::bigint[])`,
        [user.organization_id, legacyHrIds]
      );

      await client.query(
        `UPDATE hr_users
         SET employee_id = NULL,
             is_active = FALSE
         WHERE id = ANY($1::bigint[])`,
        [legacyHrIds]
      );
    }

    await client.query(
      `UPDATE legacy_identity_mappings
       SET legacy_employee_id = NULL
       WHERE organization_id = $1
         AND legacy_employee_id = $2`,
      [user.organization_id, employeeId]
    );

    // The active-organization preference references the membership and
    // would otherwise prevent the membership rows from being deleted.
    if (memberships.length > 0) {
      await client.query(
        `DELETE FROM user_active_organizations
         WHERE organization_id = $1
           AND user_id = ANY($2::bigint[])`,
        [
          user.organization_id,
          memberships.map((membership) => membership.user_id),
        ]
      );

      await client.query(
        `DELETE FROM organization_memberships
         WHERE organization_id = $1
           AND employee_id = $2`,
        [user.organization_id, employeeId]
      );
    }

    const result = await client.query(
      `DELETE FROM employees
       WHERE id = $1
         AND organization_id = $2
       RETURNING id`,
      [employeeId, user.organization_id]
    );

    if (result.rowCount === 0) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        { success: false, message: "Employee not found" },
        { status: 404 }
      );
    }

    await client.query("COMMIT");

    await writeAuditLog(
      {
        action: "employee.deleted",
        organizationId: user.organization_id,
        actorUserId: user.global_user_id,
        actorMembershipId: user.membership_id,
        targetType: "employee",
        targetId: employeeId,
        metadata: { email: employee.email },
      },
      request
    );

    return NextResponse.json({
      success: true,
      message: "Employee deleted successfully",
      id: result.rows[0].id,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Delete employee failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete employee" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
