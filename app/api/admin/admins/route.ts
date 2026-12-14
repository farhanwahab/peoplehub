import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { writeAuditLog } from "@/lib/audit-log";
import { requireActiveUser } from "@/lib/require-active-user";
import {
  checkRateLimit,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { isValidEmail, isValidPersonName } from "@/lib/validation";

type AdminAccount = {
  membership_id: string;
  user_id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  created_at: string;
};

function parseMembershipId(value: unknown): number | null {
  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

// Only an Owner may create or deactivate Admin accounts. Admin accounts
// can manage the organization but must not be able to create peers or
// remove each other from the workspace.
async function requireOwner() {
  const access = await requireActiveUser();

  if (access.response) {
    return { user: null, response: access.response };
  }

  if (access.user.organization_role !== "owner") {
    return {
      user: null,
      response: NextResponse.json(
        {
          success: false,
          message: "Only the organization Owner can manage Admin accounts.",
        },
        { status: 403 }
      ),
    };
  }

  return { user: access.user, response: null };
}

export async function GET() {
  const access = await requireOwner();

  if (access.response) {
    return access.response;
  }

  try {
    const result = await pool.query<AdminAccount>(
      `SELECT
         m.id::text AS membership_id,
         u.id::text AS user_id,
         u.display_name AS full_name,
         u.email,
         (u.is_active AND m.is_active) AS is_active,
         m.created_at
       FROM organization_memberships m
       INNER JOIN users u
         ON u.id = m.user_id
       WHERE m.organization_id = $1
         AND m.role = 'admin'
       ORDER BY m.created_at DESC, m.id DESC`,
      [access.user.organization_id]
    );

    return NextResponse.json({
      success: true,
      admins: result.rows,
    });
  } catch (error) {
    console.error("Unable to list Admin accounts:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load Admin accounts.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const access = await requireOwner();

  if (access.response) {
    return access.response;
  }

  const createLimit = checkRateLimit(
    `admin-create:${access.user.membership_id}`,
    30,
    60 * 60 * 1000
  );

  if (!createLimit.allowed) {
    return rateLimitResponse(
      createLimit,
      "Too many Admin account creation attempts. Please try again later."
    );
  }

  let body: Record<string, unknown>;

  try {
    const parsed: unknown = await request.json();

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid body");
    }

    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid request body." },
      { status: 400 }
    );
  }

  const fullName =
    typeof body.fullName === "string" ? body.fullName.trim() : "";
  const email =
    typeof body.email === "string"
      ? body.email.trim().toLowerCase()
      : "";
  const password =
    typeof body.password === "string" ? body.password : "";

  if (!isValidPersonName(fullName)) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Full name must contain 2–100 letters, spaces, apostrophes or hyphens.",
      },
      { status: 400 }
    );
  }

  if (!isValidEmail(email, 150)) {
    return NextResponse.json(
      { success: false, message: "Enter a valid email address." },
      { status: 400 }
    );
  }

  if (password.length < 12 || password.length > 72) {
    return NextResponse.json(
      {
        success: false,
        message: "Temporary password must contain 12–72 characters.",
      },
      { status: 400 }
    );
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Re-verify the Owner's membership while holding a row lock so a
    // concurrent role change cannot create an Admin after losing access.
    const ownerResult = await client.query(
      `SELECT id
       FROM organization_memberships
       WHERE id = $1
         AND organization_id = $2
         AND role = 'owner'
         AND is_active = TRUE
       FOR UPDATE`,
      [access.user.membership_id, access.user.organization_id]
    );

    if (ownerResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message: "Owner access required.",
        },
        { status: 403 }
      );
    }

    const existingUserResult = await client.query(
      `SELECT id, is_active, password_hash
       FROM users
       WHERE LOWER(email) = LOWER($1)
       LIMIT 1
       FOR UPDATE`,
      [email]
    );

    let userId: string;
    let usedExistingAccount = false;

    if (existingUserResult.rows.length > 0) {
      const existingUser = existingUserResult.rows[0];

      if (!existingUser.is_active) {
        await client.query("ROLLBACK");

        return NextResponse.json(
          {
            success: false,
            message: "This email belongs to an inactive global account.",
          },
          { status: 409 }
        );
      }

      const existingMembership = await client.query(
        `SELECT id
         FROM organization_memberships
         WHERE user_id = $1
           AND organization_id = $2
         LIMIT 1`,
        [existingUser.id, access.user.organization_id]
      );

      if (existingMembership.rows.length > 0) {
        await client.query("ROLLBACK");

        return NextResponse.json(
          {
            success: false,
            message:
              "This person already has a membership in your organization.",
          },
          { status: 409 }
        );
      }

      userId = String(existingUser.id);
      usedExistingAccount = true;

      // Legacy or imported identities may not have a password yet. Give
      // them the temporary password supplied by the Owner so they can
      // complete first-time sign-in.
      if (!existingUser.password_hash) {
        const passwordHash = await bcrypt.hash(password, 12);

        await client.query(
          `UPDATE users
           SET password_hash = $1,
               must_change_password = TRUE,
               updated_at = NOW()
           WHERE id = $2`,
          [passwordHash, userId]
        );
      }
    } else {
      const passwordHash = await bcrypt.hash(password, 12);

      const userResult = await client.query(
        `INSERT INTO users (
           display_name,
           email,
           password_hash,
           platform_role,
           is_active,
           must_change_password
         )
         VALUES ($1, $2, $3, 'user', TRUE, TRUE)
         RETURNING id::text AS id`,
        [fullName, email, passwordHash]
      );

      userId = userResult.rows[0].id;
    }

    const membershipResult = await client.query<AdminAccount>(
      `INSERT INTO organization_memberships (
         user_id,
         organization_id,
         role,
         permissions,
         is_active
       )
       VALUES ($1, $2, 'admin', '{}'::jsonb, TRUE)
       RETURNING
         id::text AS membership_id,
         user_id::text AS user_id,
         (
           SELECT display_name
           FROM users
           WHERE id = $1
         ) AS full_name,
         (
           SELECT email
           FROM users
           WHERE id = $1
         ) AS email,
         is_active,
         created_at`,
      [userId, access.user.organization_id]
    );

    await client.query("COMMIT");

    await writeAuditLog(
      {
        action: "admin.created",
        organizationId: access.user.organization_id,
        actorUserId: access.user.global_user_id,
        actorMembershipId: access.user.membership_id,
        targetType: "membership",
        targetId: membershipResult.rows[0].membership_id,
        metadata: { email, usedExistingAccount },
      },
      request
    );

    return NextResponse.json(
      {
        success: true,
        message: usedExistingAccount
          ? "Admin access added to the existing account. Their current password is unchanged."
          : "Admin account created. The temporary password must be changed on first sign-in.",
        admin: membershipResult.rows[0],
        usedExistingAccount,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    await client.query("ROLLBACK").catch(() => undefined);

    const databaseError = error as { code?: string };

    if (databaseError.code === "23505") {
      return NextResponse.json(
        {
          success: false,
          message:
            "This person already has a membership in your organization.",
        },
        { status: 409 }
      );
    }

    console.error("Admin account creation failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to create the Admin account.",
      },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}

export async function PATCH(request: Request) {
  const access = await requireOwner();

  if (access.response) {
    return access.response;
  }

  let body: Record<string, unknown>;

  try {
    const parsed: unknown = await request.json();

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid body");
    }

    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid request body." },
      { status: 400 }
    );
  }

  const membershipId = parseMembershipId(body.membershipId);
  const isActive = body.isActive;

  if (membershipId === null || typeof isActive !== "boolean") {
    return NextResponse.json(
      { success: false, message: "Invalid account update." },
      { status: 400 }
    );
  }

  try {
    const result = await pool.query(
      `UPDATE organization_memberships
       SET is_active = $1,
           updated_at = NOW()
       WHERE id = $2
         AND organization_id = $3
         AND role = 'admin'
       RETURNING id::text AS membership_id, is_active`,
      [isActive, membershipId, access.user.organization_id]
    );

    if (result.rowCount === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Admin account not found in this organization.",
        },
        { status: 404 }
      );
    }

    await writeAuditLog(
      {
        action: isActive
          ? "admin.reactivated"
          : "admin.deactivated",
        organizationId: access.user.organization_id,
        actorUserId: access.user.global_user_id,
        actorMembershipId: access.user.membership_id,
        targetType: "membership",
        targetId: membershipId,
      },
      request
    );

    return NextResponse.json({
      success: true,
      message: `Admin account ${isActive ? "reactivated" : "deactivated"}.`,
      membership: result.rows[0],
    });
  } catch (error) {
    console.error("Unable to update Admin account:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update the Admin account.",
      },
      { status: 500 }
    );
  }
}
