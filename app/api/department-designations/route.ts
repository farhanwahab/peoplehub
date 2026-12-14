
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireActiveUser } from "@/lib/require-active-user";

function validateDesignationName(value: unknown): string | null {
  if (typeof value !== "string") {
    return "Designation name is required.";
  }

  const name = value.trim();

  if (name.length < 2 || name.length > 100) {
    return "Designation must contain 2–100 characters.";
  }

  if (!/[\p{L}\p{N}]/u.test(name)) {
    return "Designation must contain letters or numbers.";
  }

  if (/[\u0000-\u001F\u007F]/.test(name)) {
    return "Designation contains invalid characters.";
  }

  return null;
}

function canManageDesignations(role: string) {
  return role === "owner" || role === "admin";
}

// GET: List designations for the active organization.
// Optional query parameter: departmentId
export async function GET(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const departmentIdParam = searchParams.get("departmentId");

    let query = `
      SELECT
        dd.id::text AS id,
        dd.organization_id::text AS organization_id,
        dd.department_id::text AS department_id,
        dd.name,
        dd.is_active,
        dd.created_at,
        dd.updated_at,
        d.name AS department_name
      FROM department_designations dd
      INNER JOIN departments d
        ON d.id = dd.department_id
       AND d.organization_id = dd.organization_id
      WHERE dd.organization_id = $1
    `;

    const params: (string | number)[] = [
      access.user.organization_id,
    ];

    if (departmentIdParam !== null) {
      const departmentId = Number(departmentIdParam);

      if (
        !Number.isSafeInteger(departmentId) ||
        departmentId <= 0
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid department ID." },
          { status: 400 }
        );
      }

      query += " AND dd.department_id = $2";
      params.push(departmentId);
    }

    query += " ORDER BY d.name ASC, dd.name ASC";

    const result = await pool.query(query, params);

    return NextResponse.json({
      success: true,
      designations: result.rows,
    });
  } catch (error) {
    console.error("Designation listing failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to retrieve designations.",
      },
      { status: 500 }
    );
  }
}

// POST: Create a designation under an active department.
export async function POST(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  if (!canManageDesignations(access.user.organization_role)) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to manage designations.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();

    const departmentId = Number(body.department_id);

    if (
      !Number.isSafeInteger(departmentId) ||
      departmentId <= 0
    ) {
      return NextResponse.json(
        { success: false, message: "A valid department ID is required." },
        { status: 400 }
      );
    }

    const validationError = validateDesignationName(body.name);

    if (validationError) {
      return NextResponse.json(
        { success: false, message: validationError },
        { status: 400 }
      );
    }

    const name = body.name.trim();
    const organizationId = access.user.organization_id;

    // Verify that the department belongs to this organization
    // and is active.
    const department = await pool.query(
      `SELECT id
       FROM departments
       WHERE id = $1
         AND organization_id = $2
         AND is_active = TRUE
       LIMIT 1`,
      [departmentId, organizationId]
    );

    if (department.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Active department not found in your organization.",
        },
        { status: 404 }
      );
    }

    // Prevent duplicate designation names, ignoring letter case.
    const existing = await pool.query(
      `SELECT id
       FROM department_designations
       WHERE department_id = $1
         AND organization_id = $2
         AND LOWER(name) = LOWER($3)
       LIMIT 1`,
      [departmentId, organizationId, name]
    );

    if (existing.rows.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: "This designation already exists in the department.",
        },
        { status: 409 }
      );
    }

    const result = await pool.query(
      `INSERT INTO department_designations (
         organization_id,
         department_id,
         name
       )
       VALUES ($1, $2, $3)
       RETURNING
         id::text AS id,
         organization_id::text AS organization_id,
         department_id::text AS department_id,
         name,
         is_active,
         created_at,
         updated_at`,
      [organizationId, departmentId, name]
    );

    return NextResponse.json(
      {
        success: true,
        message: "Designation created successfully.",
        designation: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const pgError = error as { code?: string };

    if (pgError.code === "23505") {
      return NextResponse.json(
        {
          success: false,
          message: "This designation already exists in the department.",
        },
        { status: 409 }
      );
    }

    console.error("Designation creation failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to create designation.",
      },
      { status: 500 }
    );
  }
}

// PATCH: Rename or activate/deactivate a designation.
export async function PATCH(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  if (!canManageDesignations(access.user.organization_role)) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to manage designations.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();

    const designationId = Number(body.id);

    if (
      !Number.isSafeInteger(designationId) ||
      designationId <= 0
    ) {
      return NextResponse.json(
        { success: false, message: "A valid designation ID is required." },
        { status: 400 }
      );
    }

    const hasName = Object.prototype.hasOwnProperty.call(body, "name");
    const hasActive = Object.prototype.hasOwnProperty.call(body, "is_active");

    if (!hasName && !hasActive) {
      return NextResponse.json(
        {
          success: false,
          message: "Provide a designation name or active status to update.",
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
      const validationError = validateDesignationName(body.name);

      if (validationError) {
        return NextResponse.json(
          { success: false, message: validationError },
          { status: 400 }
        );
      }

      name = body.name.trim();

      // Check the designation's existing department and organization.
      const duplicate = await pool.query(
        `SELECT existing.id
         FROM department_designations existing
         INNER JOIN department_designations target
           ON target.department_id = existing.department_id
          AND target.organization_id = existing.organization_id
         WHERE target.id = $1
           AND target.organization_id = $2
           AND LOWER(existing.name) = LOWER($3)
           AND existing.id <> $1
         LIMIT 1`,
        [designationId, access.user.organization_id, name]
      );

      if (duplicate.rows.length > 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Another designation with this name already exists in this department.",
          },
          { status: 409 }
        );
      }
    }

    const result = await pool.query(
      `UPDATE department_designations
       SET
         name = CASE WHEN $1::boolean THEN $2 ELSE name END,
         is_active = CASE WHEN $3::boolean THEN $4 ELSE is_active END,
         updated_at = NOW()
       WHERE id = $5
         AND organization_id = $6
       RETURNING
         id::text AS id,
         organization_id::text AS organization_id,
         department_id::text AS department_id,
         name,
         is_active,
         created_at,
         updated_at`,
      [
        hasName,
        name ?? null,
        hasActive,
        hasActive ? body.is_active : false,
        designationId,
        access.user.organization_id,
      ]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Designation not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Designation updated successfully.",
      designation: result.rows[0],
    });
  } catch (error) {
    console.error("Designation update failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update designation.",
      },
      { status: 500 }
    );
  }
}
