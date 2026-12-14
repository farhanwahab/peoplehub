
import { requireActiveEmployee } from "@/lib/require-active-employee";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const ALLOWED_LEAVE_TYPES = [
  "Annual",
  "Sick",
  "Personal",
  "Unpaid",
] as const;

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// GET: List the signed-in employee's leave requests
// within their active organization.
export async function GET() {
  const access = await requireActiveEmployee();

  if (access.response) {
    return access.response;
  }

  if (!access.employee.permissions.view_leave_requests) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to view leave requests.",
      },
      { status: 403 }
    );
  }

  try {
    const result = await pool.query(
      `SELECT
         id,
         leave_type,
         start_date,
         end_date,
         reason,
         status,
         reviewer_comment,
         created_at,
         updated_at
       FROM leave_requests
       WHERE employee_id = $1
         AND organization_id = $2
       ORDER BY created_at DESC`,
      [
        access.employee.employee_id,
        access.employee.organization_id,
      ]
    );

    return NextResponse.json({
      success: true,
      leaveRequests: result.rows,
    });
  } catch (error) {
    console.error("Fetch employee leave requests failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load leave requests.",
      },
      { status: 500 }
    );
  }
}

// POST: Submit a leave request for the signed-in employee
export async function POST(request: NextRequest) {
  const access = await requireActiveEmployee();

  if (access.response) {
    return access.response;
  }

  if (!access.employee.permissions.apply_leave) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to apply for leave.",
      },
      { status: 403 }
    );
  }

  try {
    const body: unknown = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: "Invalid request body." },
        { status: 400 }
      );
    }

    const data = body as Record<string, unknown>;
    const { leave_type, start_date, end_date, reason } = data;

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
          message: "Provide a valid leave type, date range, and reason.",
        },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `INSERT INTO leave_requests (
         employee_id,
         organization_id,
         leave_type,
         start_date,
         end_date,
         reason
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING
         id,
         leave_type,
         start_date,
         end_date,
         reason,
         status,
         reviewer_comment,
         created_at,
         updated_at`,
      [
        access.employee.employee_id,
        access.employee.organization_id,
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
    console.error("Submit employee leave request failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to submit leave request.",
      },
      { status: 500 }
    );
  }
}
