import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireActiveUser } from "@/lib/require-active-user";

const ALLOWED_LEAVE_TYPES = [
  "Annual",
  "Sick",
  "Personal",
  "Unpaid",
] as const;

function isValidDate(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// GET: Retrieve the signed-in HR user's own leave requests
// within the active organization.
export async function GET() {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  if (access.user.organization_role !== "hr") {
    return NextResponse.json(
      {
        success: false,
        message: "HR access required.",
      },
      { status: 403 }
    );
  }

  try {
    const result = await pool.query(
      `SELECT
         id,
         organization_id,
         leave_type,
         start_date,
         end_date,
         reason,
         status,
         reviewer_comment,
         reviewed_at,
         created_at,
         updated_at
       FROM hr_leave_requests
       WHERE organization_id = $1
         AND (
           hr_membership_id = $2
           OR (
             $3::bigint IS NOT NULL
             AND hr_user_id = $3
           )
         )
       ORDER BY created_at DESC`,
      [
        access.user.organization_id,
        access.user.membership_id,
        access.user.legacy_hr_id,
      ]
    );

    return NextResponse.json({
      success: true,
      leaveRequests: result.rows,
    });
  } catch (error) {
    console.error("HR leave requests GET error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load your leave requests.",
      },
      { status: 500 }
    );
  }
}

// POST: Submit a leave request for the authenticated HR user
// in the active organization.
export async function POST(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) {
    return access.response;
  }

  if (access.user.organization_role !== "hr") {
    return NextResponse.json(
      {
        success: false,
        message: "HR access required.",
      },
      { status: 403 }
    );
  }

  try {
    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid request data." },
        { status: 400 }
      );
    }

    const data = body as Record<string, unknown>;

    const {
      leave_type,
      start_date,
      end_date,
      reason,
    } = data;

    if (
      typeof leave_type !== "string" ||
      !ALLOWED_LEAVE_TYPES.includes(
        leave_type as (typeof ALLOWED_LEAVE_TYPES)[number]
      ) ||
      !isValidDate(start_date) ||
      !isValidDate(end_date) ||
      end_date < start_date ||
      typeof reason !== "string" ||
      !reason.trim() ||
      reason.trim().length > 1000
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Please provide a valid leave type, date range, and reason (maximum 1000 characters).",
        },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `INSERT INTO hr_leave_requests (
         organization_id,
         hr_user_id,
         hr_membership_id,
         leave_type,
         start_date,
         end_date,
         reason
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING
         id,
         organization_id,
         leave_type,
         start_date,
         end_date,
         reason,
         status,
         reviewer_comment,
         created_at,
         updated_at`,
      [
        access.user.organization_id,
        access.user.legacy_hr_id,
        access.user.membership_id,
        leave_type,
        start_date,
        end_date,
        reason.trim(),
      ]
    );

    return NextResponse.json(
      {
        success: true,
        message: "Leave request submitted successfully.",
        leaveRequest: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("HR leave request POST error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to submit your leave request.",
      },
      { status: 500 }
    );
  }
}
