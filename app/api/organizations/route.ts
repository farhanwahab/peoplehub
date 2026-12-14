
import { auth } from "@/lib/auth";
import pool from "@/lib/db";
import { connection, NextResponse } from "next/server";

export async function GET() {
  // This handler depends on the incoming session cookie. Opt out of
  // prerendering explicitly so auth() only runs for real requests.
  await connection();

  try {
    // 1. Get the authenticated user's session
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 401 }
      );
    }

    const userId = session.user.id;
    const activeOrganizationId = session.user.activeOrganizationId;

    // 2. Retrieve all active organization memberships
    const result = await pool.query(
      `SELECT
         o.id AS organization_id,
         o.name AS organization_name,
         o.slug,
         m.role,
         (m.organization_id = $2) AS is_current
       FROM users u
       INNER JOIN organization_memberships m
         ON m.user_id = u.id
       INNER JOIN organizations o
         ON o.id = m.organization_id
       WHERE u.id = $1
         AND u.is_active = TRUE
         AND m.is_active = TRUE
         AND o.status = 'active'
       ORDER BY
         is_current DESC,
         o.name ASC`,
      [userId, activeOrganizationId]
    );

    // 3. Return the organizations
    return NextResponse.json({
      success: true,
      organizations: result.rows.map((org) => ({
        organizationId: org.organization_id,
        organizationName: org.organization_name,
        slug: org.slug,
        role: org.role,
        isCurrent: org.is_current,
      })),
    });
  } catch (error) {
    console.error("GET /api/organizations error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to retrieve organizations.",
      },
      { status: 500 }
    );
  }
}
