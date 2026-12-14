
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import pool from "@/lib/db";
import { writeAuditLog } from "@/lib/audit-log";
import {
  checkRateLimit,
  getRequestIp,
  rateLimitResponse,
} from "@/lib/rate-limit";


function createSlug(value: string) {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "organization"
  );
}

export async function POST(request: NextRequest) {
  const registrationLimit = checkRateLimit(
    `organization-register:${getRequestIp(request)}`,
    10,
    60 * 60 * 1000
  );

  if (!registrationLimit.allowed) {
    return rateLimitResponse(
      registrationLimit,
      "Too many organization registration attempts. Please try again later."
    );
  }

  const client = await pool.connect();

  try {
    const body = await request.json();

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body.password === "string" ? body.password : "";

    const organizationName =
      typeof body.organizationName === "string"
        ? body.organizationName.trim()
        : "";

// 1. Validate input.
if (!name || !email || !password || !organizationName) {
  return NextResponse.json(
    { success: false, message: "All fields are required." },
    { status: 400 }
  );
}

// Full name validation
if (name.length < 2 || name.length > 100) {
  return NextResponse.json(
    { success: false, message: "Full name must contain 2–100 characters." },
    { status: 400 }
  );
}

if (!/^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u.test(name)) {
  return NextResponse.json(
    {
      success: false,
      message: "Use letters, spaces, apostrophes or hyphens only in your name.",
    },
    { status: 400 }
  );
}

// Email validation
if (
  email.length > 254 ||
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
) {
  return NextResponse.json(
    { success: false, message: "Please enter a valid email address." },
    { status: 400 }
  );
}

// Organization name validation
if (
  organizationName.length < 2 ||
  organizationName.length > 100 ||
  !/[\p{L}\p{N}]/u.test(organizationName) ||
  /[\u0000-\u001F\u007F]/.test(organizationName)
) {
  return NextResponse.json(
    { success: false, message: "Please enter a valid organization name." },
    { status: 400 }
  );
}

// Password validation
if (password.length < 8 || password.length > 128) {
  return NextResponse.json(
    {
      success: false,
      message: "Password must contain between 8 and 128 characters.",
    },
    { status: 400 }
  );
}

if (/\s/.test(password)) {
  return NextResponse.json(
    { success: false, message: "Password cannot contain spaces." },
    { status: 400 }
  );
}

if (
  !/[A-Z]/.test(password) ||
  !/[a-z]/.test(password) ||
  !/[0-9]/.test(password) ||
  !/[^A-Za-z0-9]/.test(password)
) {
  return NextResponse.json(
    {
      success: false,
      message:
        "Password must contain uppercase, lowercase, numeric and special characters.",
    },
    { status: 400 }
  );
}

// Start transaction for atomic organization registration.
await client.query("BEGIN");
    // 2. Prevent public registration using an existing global account.
    const existingUser = await client.query(
      `SELECT id
       FROM users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [email]
    );

    if (existingUser.rows.length > 0) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message:
            "An account with this email already exists. Please sign in instead.",
        },
        { status: 409 }
      );
    }

    // 3. Hash the password.
    const passwordHash = await bcrypt.hash(password, 12);

    // 4. Create the global user.
    const userResult = await client.query(
      `INSERT INTO users (
         email,
         display_name,
         password_hash,
         platform_role,
         is_active,
         must_change_password
       )
       VALUES ($1, $2, $3, 'user', TRUE, FALSE)
       RETURNING id::text AS id`,
      [email, name, passwordHash]
    );

    const userId = userResult.rows[0].id;

    // 5. Create the organization with a unique slug.
    const baseSlug = createSlug(organizationName);

    let organization: { id: string; slug: string } | null = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const slug =
        attempt === 0
          ? baseSlug
          : `${baseSlug}-${randomUUID().slice(0, 8)}`;

      const organizationResult = await client.query(
        `INSERT INTO organizations (name, slug)
         VALUES ($1, $2)
         ON CONFLICT (slug) DO NOTHING
         RETURNING id::text AS id, slug`,
        [organizationName, slug]
      );

      if (organizationResult.rows.length > 0) {
        organization = organizationResult.rows[0];
        break;
      }
    }

    if (!organization) {
      throw new Error("Unable to generate a unique organization slug.");
    }

    // 6. Create the founder's Owner membership.
    const membershipResult = await client.query(
      `INSERT INTO organization_memberships (
         user_id,
         organization_id,
         role
       )
       VALUES ($1, $2, 'owner')
       RETURNING id::text AS id`,
      [userId, organization.id]
    );

    const membershipId = membershipResult.rows[0].id as string;

    // 7. Set the newly created organization as active.
    await client.query(
      `INSERT INTO user_active_organizations (
         user_id,
         organization_id
       )
       VALUES ($1, $2)`,
      [userId, organization.id]
    );

    // 8. Commit all registration operations together.
    await client.query("COMMIT");

    await writeAuditLog(
      {
        action: "organization.registered",
        organizationId: organization.id,
        actorUserId: userId,
        actorMembershipId: membershipId,
        targetType: "organization",
        targetId: organization.id,
        metadata: {
          name: organizationName,
          slug: organization.slug,
        },
      },
      request
    );

    return NextResponse.json(
      {
        success: true,
        message: "Organization registered successfully.",
        user: {
          id: userId,
          name,
          email,
        },
        organization: {
          id: organization.id,
          name: organizationName,
          slug: organization.slug,
        },
        membership: {
          id: membershipId,
          role: "owner",
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    await client.query("ROLLBACK");

    const pgError = error as { code?: string };

    if (pgError.code === "23505") {
      return NextResponse.json(
        {
          success: false,
          message:
            "An account or organization with these details already exists.",
        },
        { status: 409 }
      );
    }

    console.error("Organization registration failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to register the organization. Please try again.",
      },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
