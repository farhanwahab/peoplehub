import { auth } from "@/lib/auth";
import { requireActiveEmployee } from "@/lib/require-active-employee";
import { requireActiveUser } from "@/lib/require-active-user";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

// Keep each request below Vercel's 4.5 MB serverless body limit.
// The client uploads selected files one at a time.
const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4 MB per image
const MAX_FILES = 10;

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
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
        Buffer.from([
          0x89, 0x50, 0x4e, 0x47,
          0x0d, 0x0a, 0x1a, 0x0a,
        ])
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

  if (mimeType === "image/gif") {
    const signature = data.toString("ascii", 0, 6);
    return signature === "GIF87a" || signature === "GIF89a";
  }

  return false;
}


type RouteContext = {
  params: Promise<{ id: string }>;
};


export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  const session = await auth();

  if (!session?.user?.email) {
    return NextResponse.json(
      { success: false, message: "Sign-in required." },
      { status: 401 }
    );
  }

  // Employees may view their own documents but cannot upload them.
  if (session.user.role === "employee") {
    return NextResponse.json(
      {
        success: false,
        message: "Employees cannot upload documents.",
      },
      { status: 403 }
    );
  }

  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  if (!["admin", "hr"].includes(access.user.role)) {
    return NextResponse.json(
      {
        success: false,
        message: "Only Admin or HR can upload employee documents.",
      },
      { status: 403 }
    );
  }

  if (
    access.user.role === "hr" &&
    !access.user.permissions.manage_employee_documents
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to manage employee documents.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;

  if (!/^[1-9]\d*$/.test(id)) {
    return NextResponse.json(
      { success: false, message: "Invalid employee ID." },
      { status: 400 }
    );
  }

  const client = await pool.connect();

  try {
    // Verify employee existence and HR ownership within the active
    // organization before processing uploads.
    const employee = await client.query(
      `SELECT id, assigned_hr_id, assigned_hr_membership_id
       FROM employees
       WHERE id = $1 AND organization_id = $2`,
      [id, access.user.organization_id]
    );

    if (employee.rowCount === 0) {
      return NextResponse.json(
        { success: false, message: "Employee not found." },
        { status: 404 }
      );
    }

    const employeeRecord = employee.rows[0];

    const assignedToCurrentHr =
      employeeRecord.assigned_hr_membership_id !== null
        ? String(employeeRecord.assigned_hr_membership_id) ===
          String(access.user.membership_id)
        : access.user.legacy_hr_id !== null &&
          Number(employeeRecord.assigned_hr_id) ===
            Number(access.user.legacy_hr_id);

    if (access.user.role === "hr" && !assignedToCurrentHr) {
      return NextResponse.json(
        {
          success: false,
          message: "You do not have permission to upload documents for this employee.",
        },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const files = formData.getAll("documents");

    if (
      files.length === 0 ||
      files.some((file) => !(file instanceof File))
    ) {
      return NextResponse.json(
        { success: false, message: "Please select image files." },
        { status: 400 }
      );
    }

    if (files.length > MAX_FILES) {
      return NextResponse.json(
        {
          success: false,
          message: `Upload at most ${MAX_FILES} images at once.`,
        },
        { status: 400 }
      );
    }

    const imageFiles = files as File[];

    // Validate every file before writing any documents.
    const validatedFiles: {
      file: File;
      bytes: Buffer;
    }[] = [];

    for (const file of imageFiles) {
      if (!ALLOWED_TYPES.has(file.type)) {
        return NextResponse.json(
          {
            success: false,
            message: "Only JPEG, PNG, WebP, and GIF images are allowed.",
          },
          { status: 400 }
        );
      }

      if (file.size === 0 || file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          {
            success: false,
            message: "Each image must be larger than 0 bytes and no larger than 4 MB.",
          },
          { status: 400 }
        );
      }

      const bytes = Buffer.from(await file.arrayBuffer());

      if (!matchesImageSignature(bytes, file.type)) {
        return NextResponse.json(
          {
            success: false,
            message: `The file "${file.name}" does not match its declared image type.`,
          },
          { status: 400 }
        );
      }

      validatedFiles.push({ file, bytes });
    }

    await client.query("BEGIN");

    const uploadedDocuments = [];

    for (const { file, bytes } of validatedFiles) {
      const result = await client.query(
        `INSERT INTO employee_documents
           (employee_id, organization_id, file_name, mime_type, file_data)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, employee_id, file_name, mime_type, created_at`,
        [
          id,
          access.user.organization_id,
          file.name,
          file.type,
          bytes,
        ]
      );

      uploadedDocuments.push(result.rows[0]);
    }

    await client.query("COMMIT");

    return NextResponse.json({
      success: true,
      message: `${uploadedDocuments.length} image(s) uploaded successfully.`,
      documents: uploadedDocuments,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Document upload error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to upload documents." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}





export async function GET(
  _request: Request,
  context: RouteContext
) {
  const session = await auth();

  if (!session?.user?.email) {
    return NextResponse.json(
      { success: false, message: "Please sign in first." },
      { status: 401 }
    );
  }

  const { id } = await context.params;

  if (!/^[1-9]\d*$/.test(id)) {
    return NextResponse.json(
      { success: false, message: "Invalid employee ID." },
      { status: 400 }
    );
  }

  try {
    let organizationId: string;

    if (session.user.role === "employee") {
      const access = await requireActiveEmployee();

      if (access.response) {
        return access.response;
      }

      organizationId = access.employee.organization_id;

      if (Number(access.employee.employee_id) !== Number(id)) {
        return NextResponse.json(
          {
            success: false,
            message: "You do not have permission to access these documents.",
          },
          { status: 403 }
        );
      }
    } else {
      const access = await requireActiveUser();

      if (access.response) {
        return access.response;
      }

      organizationId = access.user.organization_id;

      if (
        access.user.role === "hr" &&
        !access.user.permissions.manage_employee_documents
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "You do not have permission to view employee documents.",
          },
          { status: 403 }
        );
      }

      const employee = await pool.query(
        `SELECT assigned_hr_id, assigned_hr_membership_id
         FROM employees
         WHERE id = $1 AND organization_id = $2`,
        [id, access.user.organization_id]
      );

      if (employee.rowCount === 0) {
        return NextResponse.json(
          { success: false, message: "Employee not found." },
          { status: 404 }
        );
      }

      const record = employee.rows[0];

      const assignedToCurrentHr =
        record.assigned_hr_membership_id !== null
          ? String(record.assigned_hr_membership_id) ===
            String(access.user.membership_id)
          : access.user.legacy_hr_id !== null &&
            Number(record.assigned_hr_id) ===
              Number(access.user.legacy_hr_id);

      if (access.user.role === "hr" && !assignedToCurrentHr) {
        return NextResponse.json(
          {
            success: false,
            message: "You do not have permission to access these documents.",
          },
          { status: 403 }
        );
      }
    }

    const result = await pool.query(
      `SELECT id, employee_id, file_name, mime_type, created_at
       FROM employee_documents
       WHERE employee_id = $1
         AND organization_id = $2
       ORDER BY created_at DESC`,
      [id, organizationId]
    );

    return NextResponse.json({
      success: true,
      documents: result.rows,
    });
  } catch (error) {
    console.error("Document listing error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to load documents." },
      { status: 500 }
    );
  }
}
