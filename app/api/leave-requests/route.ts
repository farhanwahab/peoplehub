
import { requireActiveUser } from "@/lib/require-active-user";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { writeAuditLog } from "@/lib/audit-log";

const ALLOWED_STATUSES = ["Pending", "Approved", "Rejected"] as const;

function parseRequestId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;

  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

// GET: List leave requests for Admin or authorized HR
export async function GET(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) return access.response;

  if (!["admin", "hr"].includes(access.user.role)) {
    return NextResponse.json(
      { success: false, message: "Admin or HR access required." },
      { status: 403 }
    );
  }

  if (
    access.user.role === "hr" &&
    !access.user.permissions.manage_leave_requests
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to manage leave requests.",
      },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  if (
    status &&
    !ALLOWED_STATUSES.includes(status as (typeof ALLOWED_STATUSES)[number])
  ) {
    return NextResponse.json(
      { success: false, message: "Invalid leave request status." },
      { status: 400 }
    );
  }

  try {
    const result = await pool.query(
      `SELECT
         lr.id,
         lr.employee_id,
         e.employee_code,
         e.name AS employee_name,
         e.department,
         e.designation,
         lr.leave_type,
         lr.start_date,
         lr.end_date,
         lr.reason,
         lr.status,
         lr.reviewer_comment,
         lr.created_at,
         lr.updated_at,
         lr.reviewed_by,
         lr.reviewed_by_membership_id,
         COALESCE(reviewer_user.display_name, legacy_reviewer.full_name) AS reviewed_by_name
       FROM leave_requests lr
       INNER JOIN employees e
         ON e.id = lr.employee_id
        AND e.organization_id = lr.organization_id
       LEFT JOIN organization_memberships reviewer_membership
         ON reviewer_membership.id = lr.reviewed_by_membership_id
        AND reviewer_membership.organization_id = lr.organization_id
       LEFT JOIN users reviewer_user
         ON reviewer_user.id = reviewer_membership.user_id
       LEFT JOIN hr_users legacy_reviewer
         ON legacy_reviewer.id = lr.reviewed_by
       WHERE ($1::text IS NULL OR lr.status = $1)
         AND lr.organization_id = $4
         AND (
           $2::text = 'admin'
           OR e.assigned_hr_membership_id = $3
           OR (
             $5::bigint IS NOT NULL
             AND e.assigned_hr_id = $5
           )
         )
       ORDER BY
         CASE WHEN lr.status = 'Pending' THEN 0 ELSE 1 END,
         lr.created_at DESC`,
      [
        status,
        access.user.role,
        access.user.membership_id,
        access.user.organization_id,
        access.user.legacy_hr_id,
      ]
    );

    return NextResponse.json({
      success: true,
      leaveRequests: result.rows,
    });
  } catch (error) {
    console.error("Fetch HR leave requests failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to retrieve leave requests." },
      { status: 500 }
    );
  }
}

// PUT: Approve or reject a leave request
export async function PUT(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) return access.response;

  if (!["admin", "hr"].includes(access.user.role)) {
    return NextResponse.json(
      { success: false, message: "Admin or HR access required." },
      { status: 403 }
    );
  }

  if (
    access.user.role === "hr" &&
    !access.user.permissions.manage_leave_requests
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to manage leave requests.",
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
    const rawId = data.id;
const requestId =
  (typeof rawId === "number" && Number.isSafeInteger(rawId)) ||
  (typeof rawId === "string" && /^[1-9]\d*$/.test(rawId))
    ? parseRequestId(String(rawId))
    : null;
    const status = data.status;
    const comment = data.reviewer_comment;

    if (
      requestId === null ||
      (status !== "Approved" && status !== "Rejected") ||
      (comment !== undefined &&
        comment !== null &&
        (typeof comment !== "string" || comment.trim().length > 1000))
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Provide a valid request ID, decision, and reviewer comment.",
        },
        { status: 400 }
      );
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const existingResult = await client.query(
        `SELECT
           lr.id,
           lr.status,
           e.assigned_hr_membership_id,
           e.assigned_hr_id
         FROM leave_requests lr
         INNER JOIN employees e
           ON e.id = lr.employee_id
          AND e.organization_id = lr.organization_id
         WHERE lr.id = $1
           AND lr.organization_id = $2
         FOR UPDATE OF lr`,
        [requestId, access.user.organization_id]
      );

      const existing = existingResult.rows[0];

      if (!existing) {
        await client.query("ROLLBACK");

        return NextResponse.json(
          { success: false, message: "Leave request not found." },
          { status: 404 }
        );
      }

      if (
        access.user.role === "hr" &&
        Number(existing.assigned_hr_membership_id) !==
          Number(access.user.membership_id) &&
        (access.user.legacy_hr_id === null ||
          Number(existing.assigned_hr_id) !==
            Number(access.user.legacy_hr_id))
      ) {
        await client.query("ROLLBACK");

        return NextResponse.json(
          {
            success: false,
            message: "You can only review leave requests from employees assigned to you.",
          },
          { status: 403 }
        );
      }

      if (existing.status !== "Pending") {
        await client.query("ROLLBACK");

        return NextResponse.json(
          {
            success: false,
            message: "This leave request has already been reviewed.",
          },
          { status: 409 }
        );
      }

      const updateResult = await client.query(
        `UPDATE leave_requests
         SET status = $1,
             reviewer_comment = $2,
             reviewed_by_membership_id = $3,
             reviewed_by = $4,
             updated_at = NOW()
         WHERE id = $5
           AND organization_id = $6
         RETURNING
           id,
           status,
           reviewer_comment,
           reviewed_by,
           reviewed_by_membership_id,
           updated_at`,
        [
          status,
          typeof comment === "string" ? comment.trim() || null : null,
          access.user.membership_id,
          access.user.legacy_hr_id,
          requestId,
          access.user.organization_id,
        ]
      );

      await client.query("COMMIT");

      await writeAuditLog(
        {
          action: "leave.reviewed",
          organizationId: access.user.organization_id,
          actorUserId: access.user.global_user_id,
          actorMembershipId: access.user.membership_id,
          targetType: "leave_request",
          targetId: requestId,
          metadata: { status },
        },
        request
      );

      return NextResponse.json({
        success: true,
        message: `Leave request ${String(status).toLowerCase()} successfully.`,
        leaveRequest: updateResult.rows[0],
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Review leave request failed:", error);

    return NextResponse.json(
      { success: false, message: "Failed to review leave request." },
      { status: 500 }
    );
  }
}
