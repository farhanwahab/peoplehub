import { auth } from "@/lib/auth";
import { requireActiveEmployee } from "@/lib/require-active-employee";
import { requireActiveUser } from "@/lib/require-active-user";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";



type RouteContext = {
  params: Promise<{ id: string }>;
};

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function matchesImageSignature(
  data: Buffer,
  mimeType: string
): boolean {
  if (mimeType === "image/jpeg") {
    return (
      data.length >= 3 &&
      data[0] === 0xff &&
      data[1] === 0xd8 &&
      data[2] === 0xff
    );
  }

  if (mimeType === "image/png") {
    return (
      data.length >= 8 &&
      data.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      )
    );
  }

  if (mimeType === "image/webp") {
    return (
      data.length >= 12 &&
      data.toString("ascii", 0, 4) === "RIFF" &&
      data.toString("ascii", 8, 12) === "WEBP"
    );
  }

  return false;
}


function parseEmployeeId(id: string): number | null {
  if (!/^[1-9]\d*$/.test(id)) return null;

  const parsed = Number(id);

  return Number.isSafeInteger(parsed) ? parsed : null;
}

// Upload or replace an employee photo
export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  if (
    access.user.role === "hr" &&
    !access.user.permissions.edit_employees &&
    !access.user.permissions.create_employees
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to update employee photos.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const employeeId = parseEmployeeId(id);

  if (employeeId === null) {
    return NextResponse.json(
      { success: false, message: "Invalid employee ID." },
      { status: 400 }
    );
  }

  const ownershipResult = await pool.query(
    `SELECT assigned_hr_id, assigned_hr_membership_id
     FROM employees
     WHERE id = $1 AND organization_id = $2`,
    [employeeId, access.user.organization_id]
  );

  const employee = ownershipResult.rows[0];

  if (!employee) {
    return NextResponse.json(
      { success: false, message: "Employee not found." },
      { status: 404 }
    );
  }

  const assignedToCurrentHr =
    employee.assigned_hr_membership_id !== null
      ? String(employee.assigned_hr_membership_id) ===
        String(access.user.membership_id)
      : access.user.legacy_hr_id !== null &&
        Number(employee.assigned_hr_id) ===
          Number(access.user.legacy_hr_id);

  if (access.user.role === "hr" && !assignedToCurrentHr) {
  return NextResponse.json(
    {
      success: false,
      message: "You do not have permission to access this employee.",
    },
    { status: 403 }
  );
}


  let file: File;

  try {
    const formData = await request.formData();
    const uploadedFile = formData.get("photo");

    if (!(uploadedFile instanceof File)) {
      return NextResponse.json(
        { success: false, message: "Please select a photo." },
        { status: 400 }
      );
    }

    file = uploadedFile;
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid upload request." },
      { status: 400 }
    );
  }

  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json(
      {
        success: false,
        message: "Photo must be smaller than 2 MB and cannot be empty.",
      },
      { status: 400 }
    );
  }

  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json(
      {
        success: false,
        message: "Only JPEG, PNG, and WebP images are allowed.",
      },
      { status: 400 }
    );
  }

  
try {
  const photoData = Buffer.from(await file.arrayBuffer());

  if (!matchesImageSignature(photoData, file.type)) {
    return NextResponse.json(
      {
        success: false,
        message: "The uploaded file does not match its declared image type.",
      },
      { status: 400 }
    );
  }

  const result = await pool.query(

      `UPDATE employees
       SET photo_data = $1,
           photo_mime_type = $2,
           updated_at = NOW()
       WHERE id = $3
         AND organization_id = $4
       RETURNING id`,
      [
        photoData,
        file.type,
        employeeId,
        access.user.organization_id,
      ]
    );

    if (result.rowCount === 0) {
      return NextResponse.json(
        { success: false, message: "Employee not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Employee photo uploaded successfully.",
    });
  } catch (error) {
    console.error("Employee photo upload failed:", error);

    return NextResponse.json(
      { success: false, message: "Unable to save employee photo." },
      { status: 500 }
    );
  }
}

// Retrieve an employee photo

export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  const session = await auth();
  const { id } = await context.params;
  const employeeId = parseEmployeeId(id);

  if (employeeId === null) {
    return NextResponse.json(
      { success: false, message: "Invalid employee ID." },
      { status: 400 }
    );
  }

  if (!session?.user?.email) {
    return NextResponse.json(
      { success: false, message: "Please sign in first." },
      { status: 401 }
    );
  }

  try {
    let allowed = false;
    let organizationId: string;

    if (session.user.role === "employee" && session.user.employeeId) {
      const access = await requireActiveEmployee();

      if (access.response) return access.response;

      organizationId = access.employee.organization_id;
      allowed =
        Number(access.employee.employee_id) === employeeId;
    } else {
      const access = await requireActiveUser();

      if (access.response) return access.response;

      organizationId = access.user.organization_id;

      if (
        access.user.role === "hr" &&
        !access.user.permissions.view_employees
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "You do not have permission to view employees.",
          },
          { status: 403 }
        );
      }

      const ownershipResult = await pool.query(
        `SELECT assigned_hr_id, assigned_hr_membership_id
         FROM employees
         WHERE id = $1 AND organization_id = $2`,
        [employeeId, organizationId]
      );

      const target = ownershipResult.rows[0];

      if (!target) {
        return NextResponse.json(
          { success: false, message: "Employee not found." },
          { status: 404 }
        );
      }

      const assignedToCurrentHr =
        target.assigned_hr_membership_id !== null
          ? String(target.assigned_hr_membership_id) ===
            String(access.user.membership_id)
          : access.user.legacy_hr_id !== null &&
            Number(target.assigned_hr_id) ===
              Number(access.user.legacy_hr_id);

      allowed =
        access.user.role === "admin" ||
        (access.user.role === "hr" && assignedToCurrentHr);
    }

    if (!allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "You do not have permission to access this employee photo.",
        },
        { status: 403 }
      );
    }

    const result = await pool.query(
      `SELECT photo_data, photo_mime_type
       FROM employees
       WHERE id = $1 AND organization_id = $2`,
      [employeeId, organizationId]
    );

    const employee = result.rows[0];

    if (!employee) {
      return NextResponse.json(
        { success: false, message: "Employee not found." },
        { status: 404 }
      );
    }

    if (!employee.photo_data || !employee.photo_mime_type) {
      return NextResponse.json(
        { success: false, message: "No photo uploaded for this employee." },
        { status: 404 }
      );
    }

    return new NextResponse(employee.photo_data, {
      status: 200,
      headers: {
        "Content-Type": employee.photo_mime_type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Employee photo retrieval failed:", error);

    return NextResponse.json(
      { success: false, message: "Unable to retrieve employee photo." },
      { status: 500 }
    );
  }
}

