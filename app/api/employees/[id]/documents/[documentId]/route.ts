import { auth } from "@/lib/auth";
import { requireActiveEmployee } from "@/lib/require-active-employee";
import { requireActiveUser } from "@/lib/require-active-user";
import { NextResponse } from "next/server";
import pool from "@/lib/db";

type RouteContext = {
  params: Promise<{
    id: string;
    documentId: string;
  }>;
};

export async function GET(
  _request: Request,
  context: RouteContext
) {
  const session = await auth();

if (!session?.user?.email || !session.user.role) {
  return NextResponse.json(
    { success: false, message: "Please sign in first." },
    { status: 401 }
  );
}

const role = session.user.role;

let access: Awaited<ReturnType<typeof requireActiveUser>> | null = null;
let employeeAccess:
  | Awaited<ReturnType<typeof requireActiveEmployee>>
  | null = null;

if (role === "employee") {
  employeeAccess = await requireActiveEmployee();

  if (employeeAccess.response) {
    return employeeAccess.response;
  }
} else if (role === "admin" || role === "hr") {
  access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  if (
    role === "hr" &&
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
} else {
  return NextResponse.json(
    {
      success: false,
      message: "You do not have permission to access this document.",
    },
    { status: 403 }
  );
}
  const { id, documentId } = await context.params;

  if (!/^[1-9]\d*$/.test(id) || !/^[1-9]\d*$/.test(documentId)) {
    return NextResponse.json(
      { success: false, message: "Invalid ID." },
      { status: 400 }
    );
  }

  const organizationId =
    role === "employee"
      ? employeeAccess!.employee.organization_id
      : access!.user.organization_id;

  try {
    const result = await pool.query(
      `SELECT
         d.mime_type,
         d.file_data,
         e.assigned_hr_id,
         e.assigned_hr_membership_id
       FROM employee_documents d
       JOIN employees e
         ON e.id = d.employee_id
        AND e.organization_id = d.organization_id
       WHERE d.id = $1
         AND d.employee_id = $2
         AND d.organization_id = $3`,
      [documentId, id, organizationId]
    );

    if (result.rowCount === 0) {
      return NextResponse.json(
        { success: false, message: "Document not found." },
        { status: 404 }
      );
    }

    const document = result.rows[0];

    if (role === "employee") {
      if (Number(employeeAccess!.employee.employee_id) !== Number(id)) {
        return NextResponse.json(
          {
            success: false,
            message: "You do not have permission to access this document.",
          },
          { status: 403 }
        );
      }
    } else if (role === "hr") {
      const assignedToCurrentHr =
        document.assigned_hr_membership_id !== null
          ? String(document.assigned_hr_membership_id) ===
            String(access!.user.membership_id)
          : access!.user.legacy_hr_id !== null &&
            Number(document.assigned_hr_id) ===
              Number(access!.user.legacy_hr_id);

      if (!assignedToCurrentHr) {
        return NextResponse.json(
          {
            success: false,
            message: "You do not have permission to access this document.",
          },
          { status: 403 }
        );
      }
    }


    const allowedTypes = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
    ]);

    if (!allowedTypes.has(document.mime_type)) {
      return NextResponse.json(
        { success: false, message: "Unsupported image type." },
        { status: 415 }
      );
    }

    return new Response(document.file_data, {
      headers: {
        "Content-Type": document.mime_type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch (error) {
    console.error("Document retrieval error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to retrieve document." },
      { status: 500 }
    );
  }
}


export async function DELETE(
  _request: Request,
  context: RouteContext
) {
  const access = await requireActiveUser();

if (access.response) {
  return access.response;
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

if (
  access.user.role !== "admin" &&
  access.user.role !== "hr"
) {
  return NextResponse.json(
    {
      success: false,
      message: "You do not have permission to delete documents.",
    },
    { status: 403 }
  );
}
  const { id, documentId } = await context.params;

  if (!/^[1-9]\d*$/.test(id) || !/^[1-9]\d*$/.test(documentId)) {
    return NextResponse.json(
      { success: false, message: "Invalid ID." },
      { status: 400 }
    );
  }

  try {
   
    const result = await pool.query(
      `DELETE FROM employee_documents d
       USING employees e
       WHERE d.id = $1
         AND d.employee_id = $2
         AND d.organization_id = $3
         AND e.id = d.employee_id
         AND e.organization_id = $3
         AND (
           $4::text = 'admin'
           OR (
             $4::text = 'hr'
             AND (
               (
                 e.assigned_hr_membership_id IS NOT NULL
                 AND e.assigned_hr_membership_id = $5
               )
               OR (
                 e.assigned_hr_membership_id IS NULL
                 AND $6::bigint IS NOT NULL
                 AND e.assigned_hr_id = $6
               )
             )
           )
         )
       RETURNING d.id`,
      [
        documentId,
        id,
        access.user.organization_id,
        access.user.role,
        access.user.membership_id,
        access.user.legacy_hr_id,
      ]
    );

if (result.rowCount === 0) {
  return NextResponse.json(
    {
      success: false,
      message:
        "Document not found or you do not have permission to delete it.",
    },
    { status: 404 }
  );
}


    return NextResponse.json({
      success: true,
      message: "Document deleted successfully.",
    });
  } catch (error) {
    console.error("Document deletion error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to delete document." },
      { status: 500 }
    );
  }
}

