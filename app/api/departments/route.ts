
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireActiveUser } from "@/lib/require-active-user";



function validateDepartmentName(value: unknown): string | null {
  if (typeof value !== "string") {
    return "Department name is required.";
  }

  const name = value.trim();

  if (name.length < 2 || name.length > 100) {
    return "Department name must contain 2–100 characters.";
  }

  if (!/[\p{L}\p{N}]/u.test(name)) {
    return "Department name must contain letters or numbers.";
  }

  if (/[\u0000-\u001F\u007F]/.test(name)) {
    return "Department name contains invalid characters.";
  }

  return null;
}

function canManageDepartments(role: string) {
  return role === "owner" || role === "admin";
}

// GET: List departments for the active organization.
export async function GET() {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  try {
    const result = await pool.query(
      `SELECT
         id::text AS id,
         organization_id::text AS organization_id,
         name,
         is_active,
         created_at,
         updated_at
       FROM departments
       WHERE organization_id = $1
       ORDER BY name ASC`,
      [access.user.organization_id]
    );

    return NextResponse.json({
      success: true,
      departments: result.rows,
    });
  } catch (error) {
    console.error("Department listing failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to retrieve departments.",
      },
      { status: 500 }
    );
  }
}

// POST: Create a department.
export async function POST(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  if (!canManageDepartments(access.user.organization_role)) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to manage departments.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const validationError = validateDepartmentName(body.name);

    if (validationError) {
      return NextResponse.json(
        { success: false, message: validationError },
        { status: 400 }
      );
    }

    const name = body.name.trim();
    const organizationId = access.user.organization_id;

    // Prevent duplicate names, ignoring letter case.
    const existing = await pool.query(
      `SELECT id
       FROM departments
       WHERE organization_id = $1
         AND LOWER(name) = LOWER($2)
       LIMIT 1`,
      [organizationId, name]
    );

    if (existing.rows.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: "This department already exists.",
        },
        { status: 409 }
      );
    }

    const result = await pool.query(
      `INSERT INTO departments (
         organization_id,
         name
       )
       VALUES ($1, $2)
       RETURNING
         id::text AS id,
         organization_id::text AS organization_id,
         name,
         is_active,
         created_at,
         updated_at`,
      [organizationId, name]
    );

    return NextResponse.json(
      {
        success: true,
        message: "Department created successfully.",
        department: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const pgError = error as { code?: string };

    if (pgError.code === "23505") {
      return NextResponse.json(
        {
          success: false,
          message: "This department already exists.",
        },
        { status: 409 }
      );
    }

    console.error("Department creation failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to create department.",
      },
      { status: 500 }
    );
  }
}

// PATCH: Rename or activate/deactivate a department.
export async function PATCH(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  if (!canManageDepartments(access.user.organization_role)) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to manage departments.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();

    const departmentId = Number(body.id);

    if (
      !Number.isSafeInteger(departmentId) ||
      departmentId <= 0
    ) {
      return NextResponse.json(
        { success: false, message: "A valid department ID is required." },
        { status: 400 }
      );
    }

    const hasName = Object.prototype.hasOwnProperty.call(body, "name");
    const hasActive = Object.prototype.hasOwnProperty.call(body, "is_active");

    if (!hasName && !hasActive) {
      return NextResponse.json(
        {
          success: false,
          message: "Provide a department name or active status to update.",
        },
        { status: 400 }
      );
    }

    if (hasActive && typeof body.is_active !== "boolean") {
      return NextResponse.json(
        { success: false, message: "is_active must be true or false." },
        { status: 400 }
      );
    }

    let name: string | undefined;

    if (hasName) {
      const validationError = validateDepartmentName(body.name);

      if (validationError) {
        return NextResponse.json(
          { success: false, message: validationError },
          { status: 400 }
        );
      }

      name = body.name.trim();

      const duplicate = await pool.query(
        `SELECT id
         FROM departments
         WHERE organization_id = $1
           AND LOWER(name) = LOWER($2)
           AND id <> $3
         LIMIT 1`,
        [access.user.organization_id, name, departmentId]
      );

      if (duplicate.rows.length > 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Another department with this name already exists.",
          },
          { status: 409 }
        );
      }
    }

    const result = await pool.query(
      `UPDATE departments
       SET
         name = CASE WHEN $1::boolean THEN $2 ELSE name END,
         is_active = CASE WHEN $3::boolean THEN $4 ELSE is_active END,
         updated_at = NOW()
       WHERE id = $5
         AND organization_id = $6
       RETURNING
         id::text AS id,
         organization_id::text AS organization_id,
         name,
         is_active,
         created_at,
         updated_at`,
      [
        hasName,
        name ?? null,
        hasActive,
        hasActive ? body.is_active : false,
        departmentId,
        access.user.organization_id,
      ]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Department not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Department updated successfully.",
      department: result.rows[0],
    });
  } catch (error) {
    console.error("Department update failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update department.",
      },
      { status: 500 }
    );
  }
}

// DELETE: Permanently delete a department only if no employees are assigned.
export async function DELETE(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  if (!canManageDepartments(access.user.organization_role)) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to manage departments.",
      },
      { status: 403 }
    );
  }

  let client;

  try {
    const body = await request.json();
    const departmentId = Number(body.id);

    if (
      !Number.isSafeInteger(departmentId) ||
      departmentId <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "A valid department ID is required.",
        },
        { status: 400 }
      );
    }

    client = await pool.connect();

    await client.query("BEGIN");

    // Find and lock the department within the active organization.
    const departmentResult = await client.query(
      `SELECT id, name
       FROM departments
       WHERE id = $1
         AND organization_id = $2
       FOR UPDATE`,
      [departmentId, access.user.organization_id]
    );

    if (departmentResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message: "Department not found.",
        },
        { status: 404 }
      );
    }

    const department = departmentResult.rows[0];

    // Check whether employees are assigned to this department.
    const employeeResult = await client.query(
      `SELECT COUNT(*)::int AS employee_count
       FROM employees
       WHERE organization_id = $1
         AND department = $2`,
      [access.user.organization_id, department.name]
    );

    const employeeCount = employeeResult.rows[0].employee_count;

    if (employeeCount > 0) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message: `This department cannot be deleted because ${employeeCount} employee(s) are assigned to it. Reassign those employees to another department before deleting it.`,
          employeeCount,
        },
        { status: 409 }
      );
    }

    // No employees are assigned. Remove its designations first.
    await client.query(
      `DELETE FROM department_designations
       WHERE department_id = $1
         AND organization_id = $2`,
      [departmentId, access.user.organization_id]
    );

    // Permanently delete the department.
    await client.query(
      `DELETE FROM departments
       WHERE id = $1
         AND organization_id = $2`,
      [departmentId, access.user.organization_id]
    );

    await client.query("COMMIT");

    return NextResponse.json({
      success: true,
      message: "Department deleted successfully.",
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }

    console.error("Department deletion failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to delete department.",
      },
      { status: 500 }
    );
  } finally {
    client?.release();
  }
}


