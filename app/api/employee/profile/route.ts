
import { NextResponse } from "next/server";
import { requireActiveEmployee } from "@/lib/require-active-employee";
import pool from "@/lib/db";

export async function GET() {
  const access = await requireActiveEmployee();

  if (access.response) {
    return access.response;
  }
  if (!access.employee.permissions.view_profile) {
  return NextResponse.json(
    {
      success: false,
      message: "You do not have permission to view your profile.",
    },
    { status: 403 }
  );
}

  try {
    
const result = await pool.query(
  `SELECT
     id,
     employee_code,
     name,
     email,
     phone,
     department,
     designation,
     joining_date,
     photo_data IS NOT NULL AS has_photo
   FROM employees
   WHERE id = $1
     AND organization_id = $2
   LIMIT 1`,
  [access.employee.employee_id,  access.employee.organization_id]
);

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Employee profile not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      employee: result.rows[0],
      permissions: access.employee.permissions,
    });
  } catch (error) {
    console.error("Employee profile fetch failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load employee profile.",
      },
      { status: 500 }
    );
  }
}


export async function PUT(request: Request) {
  const access = await requireActiveEmployee();

  if (access.response) {
    return access.response;
  }
  if (!access.employee.permissions.edit_profile) {
  return NextResponse.json(
    {
      success: false,
      message: "You do not have permission to edit your profile.",
    },
    { status: 403 }
  );
}

  try {
    const body: unknown = await request.json();

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid request body." },
        { status: 400 }
      );
    }

    const data = body as Record<string, unknown>;
    const allowedFields = ["phone"];

    // Reject attempts to modify protected or unknown fields.
    const submittedFields = Object.keys(data);
    const hasDisallowedFields = submittedFields.some(
      (field) => !allowedFields.includes(field)
    );

    if (hasDisallowedFields || !submittedFields.includes("phone")) {
      return NextResponse.json(
        {
          success: false,
          message: "You may update only your phone number.",
        },
        { status: 400 }
      );
    }

    
if (
  typeof data.phone !== "string" ||
  !/^[0-9]{10}$/.test(data.phone)
) {
  return NextResponse.json(
    {
      success: false,
      message: "Phone number must contain exactly 10 digits.",
    },
    { status: 400 }
  );
}

const phone = data.phone;


    const result = await pool.query(
      `UPDATE employees
SET phone = $1
WHERE id = $2
  AND organization_id = $3
RETURNING
         id,
         employee_code,
         name,
         email,
         phone,
         department,
         designation,
         joining_date,
         photo_data IS NOT NULL AS has_photo`,
      [
  phone,
  access.employee.employee_id,
  access.employee.organization_id
]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Employee profile not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Phone number updated successfully.",
      employee: result.rows[0],
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    console.error("Employee profile update failed:", error);

    return NextResponse.json(
      { success: false, message: "Unable to update your profile." },
      { status: 500 }
    );
  }
}
