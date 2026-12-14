
import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { writeAuditLog } from "@/lib/audit-log";
import { requireActiveUser } from "@/lib/require-active-user";

const ALLOWED_PERMISSIONS = [
  "view_employees",
  "create_employees",
  "edit_employees",
  "delete_employees",
  "manage_employee_documents",
  "manage_employee_permissions",
  "manage_leave_requests",
] as const;

type HRPermissions = {
  view_employees: boolean;
  create_employees: boolean;
  edit_employees: boolean;
  delete_employees: boolean;
  manage_employee_documents: boolean;
  manage_employee_permissions: boolean;
  manage_leave_requests: boolean;
};

function validatePermissions(value: unknown): value is HRPermissions {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const permissions = value as Record<string, unknown>;

  return (
    Object.keys(permissions).length === ALLOWED_PERMISSIONS.length &&
    ALLOWED_PERMISSIONS.every(
      (key) => typeof permissions[key] === "boolean"
    )
  );
}

function parseMembershipId(value: unknown): number | null {
  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// Verify that the current user is an active organization administrator.
async function requireAdmin() {
  const access = await requireActiveUser();

  if (access.response) {
    return { user: null, response: access.response };
  }

  if (!["owner", "admin"].includes(access.user.role)) {
    return {
      user: null,
      response: NextResponse.json(
        {
          success: false,
          message: "Administrator access required.",
        },
        { status: 403 }
      ),
    };
  }

  if (
    !access.user.organization_id ||
    !access.user.membership_id
  ) {
    return {
      user: null,
      response: NextResponse.json(
        {
          success: false,
          message: "Active organization membership required.",
        },
        { status: 403 }
      ),
    };
  }

  return { user: access.user, response: null };
}

// GET: List HR accounts in the active organization.
export async function GET() {
  try {
    const access = await requireAdmin();

    if (access.response) {
      return access.response;
    }

    const { organization_id, membership_id } = access.user;

    // Verify the administrator's active membership.
    const adminResult = await pool.query(
      `SELECT id
       FROM organization_memberships
       WHERE id = $1
         AND organization_id = $2
         AND role IN ('owner', 'admin')
         AND is_active = TRUE`,
      [membership_id, organization_id]
    );

    if (adminResult.rowCount === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Administrator access required.",
        },
        { status: 403 }
      );
    }

    // Retrieve HR accounts belonging only to the active organization.
    const result = await pool.query(
      `SELECT
         u.id AS user_id,
         m.id AS membership_id,
         lim.legacy_id AS legacy_hr_id,
         u.display_name AS full_name,
         u.email,
         m.role,
         (u.is_active AND m.is_active) AS is_active,
         COALESCE(m.permissions, '{}'::jsonb) AS permissions,
         m.created_at
       FROM organization_memberships m
       JOIN users u
         ON u.id = m.user_id
       LEFT JOIN legacy_identity_mappings lim
         ON lim.user_id = u.id
         AND lim.organization_id = m.organization_id
         AND lim.source_table = 'hr_users'
       WHERE m.organization_id = $1
         AND m.role = 'hr'
       ORDER BY m.id`,
      [organization_id]
    );

    const users = result.rows.map((user) => ({
      ...user,
      user_id: Number(user.user_id),
      membership_id: Number(user.membership_id),
      legacy_hr_id:
        user.legacy_hr_id === null
          ? null
          : Number(user.legacy_hr_id),
    }));

    return NextResponse.json({
      success: true,
      users,
    });
  } catch (error) {
    console.error("Unable to list HR accounts:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load HR accounts.",
      },
      { status: 500 }
    );
  }
}

// PATCH: Activate or deactivate an HR membership.
export async function PATCH(request: Request) {
  let client;

  try {
    const access = await requireAdmin();

    if (access.response) {
      return access.response;
    }

    const {
      organization_id,
      membership_id: adminMembershipId,
    } = access.user;

    const body = await request.json();

    const membershipId = parseMembershipId(body.membershipId);
    const isActive = body.isActive;

    if (
      membershipId === null ||
      typeof isActive !== "boolean"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid account update.",
        },
        { status: 400 }
      );
    }

    client = await pool.connect();
    await client.query("BEGIN");

    // Verify and lock the acting administrator's membership.
    const adminResult = await client.query(
      `SELECT id, role, is_active
       FROM organization_memberships
       WHERE id = $1
         AND organization_id = $2
       FOR UPDATE`,
      [adminMembershipId, organization_id]
    );

    const admin = adminResult.rows[0];

    if (
      !admin ||
      !admin.is_active ||
      !["owner", "admin"].includes(admin.role)
    ) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message: "Administrator access required.",
        },
        { status: 403 }
      );
    }

    // Verify that the target is an HR membership in this organization.
    const targetResult = await client.query(
      `SELECT id, user_id, role, is_active
       FROM organization_memberships
       WHERE id = $1
         AND organization_id = $2
         AND role = 'hr'
       FOR UPDATE`,
      [membershipId, organization_id]
    );

    const target = targetResult.rows[0];

    if (!target) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message: "HR account not found in this organization.",
        },
        { status: 404 }
      );
    }

    // Update only the selected HR membership.
    const result = await client.query(
      `UPDATE organization_memberships
       SET is_active = $1,
           updated_at = NOW()
       WHERE id = $2
         AND organization_id = $3
         AND role = 'hr'
       RETURNING
         id,
         user_id,
         role,
         is_active,
         permissions,
         created_at`,
      [isActive, membershipId, organization_id]
    );

    await client.query("COMMIT");

    await writeAuditLog(
      {
        action: isActive
          ? "hr.reactivated"
          : "hr.deactivated",
        organizationId: organization_id,
        actorUserId: access.user.global_user_id,
        actorMembershipId: adminMembershipId,
        targetType: "membership",
        targetId: membershipId,
      },
      request
    );

    return NextResponse.json({
      success: true,
      membership: result.rows[0],
    });
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Transaction may already have rolled back.
      }
    }

    console.error("Unable to update HR membership:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update HR account.",
      },
      { status: 500 }
    );
  } finally {
    client?.release();
  }
}

// PUT: Update HR permissions.
export async function PUT(request: Request) {
  try {
    const access = await requireAdmin();

    if (access.response) {
      return access.response;
    }

    const {
      organization_id,
      membership_id: adminMembershipId,
    } = access.user;

    const body = await request.json();

    const membershipId = parseMembershipId(body.membershipId);
    const permissions = body.permissions;

    if (
      membershipId === null ||
      !validatePermissions(permissions)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Provide all seven valid HR permissions.",
        },
        { status: 400 }
      );
    }

    // Verify the acting administrator's membership.
    const adminResult = await pool.query(
      `SELECT id
       FROM organization_memberships
       WHERE id = $1
         AND organization_id = $2
         AND role IN ('owner', 'admin')
         AND is_active = TRUE`,
      [adminMembershipId, organization_id]
    );

    if (adminResult.rowCount === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Administrator access required.",
        },
        { status: 403 }
      );
    }

    // Update permissions only for the selected HR membership
    // inside the administrator's active organization.
    const result = await pool.query(
      `UPDATE organization_memberships
       SET permissions = $1::jsonb,
           updated_at = NOW()
       WHERE id = $2
         AND organization_id = $3
         AND role = 'hr'
       RETURNING
         id AS membership_id,
         user_id,
         role,
         is_active,
         permissions,
         created_at`,
      [
        JSON.stringify(permissions),
        membershipId,
        organization_id,
      ]
    );

    if (result.rowCount === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "HR membership not found in this organization.",
        },
        { status: 404 }
      );
    }

    await writeAuditLog(
      {
        action: "hr.permissions_updated",
        organizationId: organization_id,
        actorUserId: access.user.global_user_id,
        actorMembershipId: adminMembershipId,
        targetType: "membership",
        targetId: membershipId,
        metadata: { permissions },
      },
      request
    );

    return NextResponse.json({
      success: true,
      membership: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Unable to update HR membership permissions:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update HR permissions.",
      },
      { status: 500 }
    );
  }
}
