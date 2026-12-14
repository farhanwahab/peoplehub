
import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { auth } from "@/lib/auth";

export async function requireActiveHR() {
  const session = await auth();

  if (
    !session?.user?.id ||
    !session.user.email ||
    !session.user.activeOrganizationId ||
    !session.user.membershipId
  ) {
    return {
      response: NextResponse.json(
        {
          success: false,
          message: "Please sign in with an active organization.",
        },
        { status: 401 }
      ),
      hrUser: null,
    };
  }

  try {
    const result = await pool.query(
      `SELECT
         h.id AS legacy_hr_id,
         COALESCE(h.full_name, u.display_name) AS full_name,
         u.email,
         h.employee_id,
         u.id AS global_user_id,
         m.id AS membership_id,
         m.organization_id,
         m.role,
         m.permissions,
         h.is_active AS legacy_is_active
       FROM users u
       INNER JOIN organization_memberships m
         ON m.user_id = u.id
       INNER JOIN organizations o
         ON o.id = m.organization_id
       LEFT JOIN legacy_identity_mappings lim
         ON lim.user_id = u.id
        AND lim.organization_id = m.organization_id
        AND lim.source_table = 'hr_users'
       LEFT JOIN hr_users h
         ON h.id = lim.legacy_id
       WHERE u.id = $1
         AND LOWER(u.email) = LOWER($2)
         AND m.id = $3
         AND m.organization_id = $4
         AND m.role = 'hr'
         AND m.is_active = TRUE
         AND u.is_active = TRUE
         AND o.status = 'active'
         AND (h.id IS NULL OR h.is_active = TRUE)
       LIMIT 1`,
      [
        session.user.id,
        session.user.email,
        session.user.membershipId,
        session.user.activeOrganizationId,
      ]
    );

    const user = result.rows[0];

    if (!user) {
      return {
        response: NextResponse.json(
          {
            success: false,
            message: "Active HR organization membership required.",
          },
          { status: 403 }
        ),
        hrUser: null,
      };
    }

    if (session.user.mustChangePassword) {
      return {
        response: NextResponse.json(
          {
            success: false,
            message: "Please change your password before continuing.",
          },
          { status: 403 }
        ),
        hrUser: null,
      };
    }

    return {
      response: null,
      hrUser: {
        id:
          user.legacy_hr_id === null
            ? null
            : Number(user.legacy_hr_id),
        full_name: user.full_name,
        email: user.email,
        employee_id:
          user.employee_id === null
            ? null
            : Number(user.employee_id),
        global_user_id: String(user.global_user_id),
        organization_id: String(user.organization_id),
        membership_id: String(user.membership_id),
        permissions: user.permissions ?? {},
      },
    };
  } catch (error) {
    console.error("Active HR verification failed:", error);

    return {
      response: NextResponse.json(
        {
          success: false,
          message: "Unable to verify your HR account.",
        },
        { status: 500 }
      ),
      hrUser: null,
    };
  }
}
