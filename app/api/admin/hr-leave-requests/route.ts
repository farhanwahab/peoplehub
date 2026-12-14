
import { NextRequest, NextResponse } from "next/server";
import { requireActiveUser } from "@/lib/require-active-user";
import pool from "@/lib/db";
import { writeAuditLog } from "@/lib/audit-log";

const ALLOWED_STATUSES = ["Pending", "Approved", "Rejected"] as const;

function parseRequestId(value: unknown): number | null {
  const raw = String(value ?? "");

  if (!/^[1-9]\d*$/.test(raw)) return null;

  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

// GET: Admin retrieves HR leave applications
export async function GET(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) return access.response;

  if (access.user.role !== "admin") {
    return NextResponse.json(
      { success: false, message: "Admin access required." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  if (
    status &&
    !ALLOWED_STATUSES.includes(
      status as (typeof ALLOWED_STATUSES)[number]
    )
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
         lr.hr_user_id,
         lr.hr_membership_id,
         COALESCE(hr_user.display_name, legacy_hr.full_name) AS hr_name,
         COALESCE(hr_user.email, legacy_hr.email) AS hr_email,
         lr.leave_type,
         lr.start_date,
         lr.end_date,
         lr.reason,
         lr.status,
         lr.reviewer_comment,
         lr.created_at,
         lr.reviewed_at,
         lr.reviewed_by,
         lr.reviewed_by_membership_id,
         COALESCE(reviewer_user.display_name, legacy_reviewer.full_name) AS reviewed_by_name
       FROM hr_leave_requests lr
       LEFT JOIN organization_memberships hr_membership
         ON hr_membership.id = lr.hr_membership_id
        AND hr_membership.organization_id = lr.organization_id
       LEFT JOIN users hr_user
         ON hr_user.id = hr_membership.user_id
       LEFT JOIN hr_users legacy_hr
         ON legacy_hr.id = lr.hr_user_id
       LEFT JOIN organization_memberships reviewer_membership
         ON reviewer_membership.id = lr.reviewed_by_membership_id
        AND reviewer_membership.organization_id = lr.organization_id
       LEFT JOIN users reviewer_user
         ON reviewer_user.id = reviewer_membership.user_id
       LEFT JOIN hr_users legacy_reviewer
         ON legacy_reviewer.id = lr.reviewed_by
       WHERE ($1::text IS NULL OR lr.status = $1)
         AND lr.organization_id = $2
       ORDER BY
         CASE WHEN lr.status = 'Pending' THEN 0 ELSE 1 END,
         lr.created_at DESC`,
      [status, access.user.organization_id]
    );

    return NextResponse.json({
      success: true,
      leaveRequests: result.rows,
    });
  } catch (error) {
    console.error("Fetch HR leave requests failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve HR leave requests.",
      },
      { status: 500 }
    );
  }
}

// PUT: Admin approves or rejects an HR leave application
export async function PUT(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) return access.response;

  if (access.user.role !== "admin") {
    return NextResponse.json(
      { success: false, message: "Admin access required." },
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
    const requestId = parseRequestId(data.id);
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
        `SELECT id, status
         FROM hr_leave_requests
         WHERE id = $1
         AND organization_id = $2
         FOR UPDATE`,
        [requestId, access.user.organization_id]
      );

      const existing = existingResult.rows[0];

      if (!existing) {
        await client.query("ROLLBACK");

        return NextResponse.json(
          { success: false, message: "HR leave request not found." },
          { status: 404 }
        );
      }

      if (existing.status !== "Pending") {
        await client.query("ROLLBACK");

        return NextResponse.json(
          {
            success: false,
            message: "This HR leave request has already been reviewed.",
          },
          { status: 409 }
        );
      }

      const updateResult = await client.query(
        `UPDATE hr_leave_requests
         SET status = $1,
             reviewer_comment = $2,
             reviewed_by_membership_id = $3,
             reviewed_by = $4,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = $5
           AND organization_id = $6
         RETURNING
           id,
           status,
           reviewer_comment,
           reviewed_by,
           reviewed_by_membership_id,
           reviewed_at`,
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
          action: "hr_leave.reviewed",
          organizationId: access.user.organization_id,
          actorUserId: access.user.global_user_id,
          actorMembershipId: access.user.membership_id,
          targetType: "hr_leave_request",
          targetId: requestId,
          metadata: { status },
        },
        request
      );

      return NextResponse.json({
        success: true,
        message: `HR leave request ${status.toLowerCase()} successfully.`,
        leaveRequest: updateResult.rows[0],
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Review HR leave request failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to review HR leave request.",
      },
      { status: 500 }
    );
  }
}
