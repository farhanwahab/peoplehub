
import { auth } from "@/lib/auth";
import pool from "@/lib/db";
import { writeAuditLog } from "@/lib/audit-log";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json(
      { success: false, message: "Unauthorized." },
      { status: 401 }
    );
  }

  const userId = session.user.id;

  let organizationId: string;

  try {
    const body = await request.json();

    organizationId = String(body.organizationId ?? "");

    if (!/^[1-9]\d*$/.test(organizationId)) {
      return NextResponse.json(
        {
          success: false,
          message: "A valid organization ID is required.",
        },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid request body." },
      { status: 400 }
    );
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Verify that the user has an active membership
    // in the requested active organization.
    const membershipResult = await client.query(
      `SELECT
         m.id,
         m.organization_id
       FROM users u
       INNER JOIN organization_memberships m
         ON m.user_id = u.id
       INNER JOIN organizations o
         ON o.id = m.organization_id
       WHERE u.id = $1
         AND u.is_active = TRUE
         AND m.organization_id = $2
         AND m.is_active = TRUE
         AND o.status = 'active'
       FOR UPDATE OF u, m, o`,
      [userId, organizationId]
    );

    if (membershipResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message: "You do not have access to this organization.",
        },
        { status: 403 }
      );
    }

    // 2. Save the user's active organization preference.
    await client.query(
      `INSERT INTO user_active_organizations (
         user_id,
         organization_id,
         updated_at
       )
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET
         organization_id = EXCLUDED.organization_id,
         updated_at = NOW()`,
      [userId, organizationId]
    );

    await client.query("COMMIT");

    await writeAuditLog(
      {
        action: "organization.switched",
        organizationId: organizationId,
        actorUserId: userId,
        actorMembershipId: membershipResult.rows[0].id,
        targetType: "organization",
        targetId: organizationId,
        metadata: {
          fromOrganizationId:
            session.user.activeOrganizationId ?? null,
        },
      },
      request
    );

    return NextResponse.json({
      success: true,
      message: "Organization preference updated successfully.",
      organizationId,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("POST /api/organizations/switch error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to switch organization.",
      },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
