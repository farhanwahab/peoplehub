import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { auth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit-log";
import {
  checkRateLimit,
  rateLimitResponse,
} from "@/lib/rate-limit";

export async function POST(request: Request) {
  const session = await auth();

  if (
    !session?.user?.id ||
    !session.user.email ||
    !session.user.activeOrganizationId ||
    !session.user.membershipId
  ) {
    return NextResponse.json(
      { success: false, message: "Please sign in with an active organization." },
      { status: 401 }
    );
  }

  const createLimit = checkRateLimit(
    `hr-create:${session.user.membershipId}`,
    30,
    60 * 60 * 1000
  );

  if (!createLimit.allowed) {
    return rateLimitResponse(
      createLimit,
      "Too many HR account creation attempts. Please try again later."
    );
  }

  let client;

  try {
    const body = await request.json();

    const fullName =
      typeof body.fullName === "string" ? body.fullName.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password =
      typeof body.password === "string" ? body.password : "";
    const phone =
      typeof body.phone === "string" ? body.phone.trim() : "";
    const designation =
      typeof body.designation === "string" ? body.designation.trim() : "";
    const salaryText =
      typeof body.salary === "string" ? body.salary.trim() : "";
    const joiningDate =
      typeof body.joiningDate === "string" ? body.joiningDate : "";

    if (!fullName || fullName.length > 100) {
      return NextResponse.json(
        { success: false, message: "Enter a valid full name." },
        { status: 400 }
      );
    }

    if (
      email.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        { success: false, message: "Enter a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 10 || password.length > 72) {
      return NextResponse.json(
        { success: false, message: "Password must be 10–72 characters." },
        { status: 400 }
      );
    }

    if (!/^[0-9]{10}$/.test(phone)) {
      return NextResponse.json(
        { success: false, message: "Phone number must contain exactly 10 digits." },
        { status: 400 }
      );
    }

    if (!designation || designation.length > 100) {
      return NextResponse.json(
        { success: false, message: "Enter a valid designation." },
        { status: 400 }
      );
    }

    if (
      !/^\d{1,12}(\.\d{1,2})?$/.test(salaryText) ||
      !Number.isFinite(Number(salaryText)) ||
      Number(salaryText) < 0
    ) {
      return NextResponse.json(
        { success: false, message: "Enter a valid salary." },
        { status: 400 }
      );
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(joiningDate)) {
      return NextResponse.json(
        { success: false, message: "Enter a valid joining date." },
        { status: 400 }
      );
    }

    const parsedDate = new Date(`${joiningDate}T00:00:00.000Z`);

    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== joiningDate
    ) {
      return NextResponse.json(
        { success: false, message: "Enter a valid joining date." },
        { status: 400 }
      );
    }

    const salary = Number(salaryText);
    const passwordHash = await bcrypt.hash(password, 12);

    client = await pool.connect();
    await client.query("BEGIN");

    // Verify the administrator's identity and active organization membership.
    const adminResult = await client.query(
      `SELECT m.role
       FROM users u
       JOIN organization_memberships m
         ON m.user_id = u.id
       JOIN organizations o
         ON o.id = m.organization_id
       WHERE u.id = $1
         AND LOWER(u.email) = LOWER($2)
         AND u.is_active = TRUE
         AND m.id = $3
         AND m.organization_id = $4
         AND m.is_active = TRUE
         AND o.status = 'active'
       FOR UPDATE OF m`,
      [
        session.user.id,
        session.user.email,
        session.user.membershipId,
        session.user.activeOrganizationId,
      ]
    );

    const admin = adminResult.rows[0];

    if (!admin || !["owner", "admin"].includes(admin.role)) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { success: false, message: "Active administrator access required." },
        { status: 403 }
      );
    }

    // Reuse an existing global identity if it belongs to another organization.
    const existingUserResult = await client.query(
      `SELECT id, is_active
       FROM users
       WHERE LOWER(email) = LOWER($1)
       LIMIT 1
       FOR UPDATE`,
      [email]
    );

    let userId: number;

    if (existingUserResult.rows.length > 0) {
      const existingUser = existingUserResult.rows[0];

      if (!existingUser.is_active) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { success: false, message: "This user account is inactive." },
          { status: 409 }
        );
      }

      userId = existingUser.id;

      const membershipCheck = await client.query(
        `SELECT id
         FROM organization_memberships
         WHERE user_id = $1 AND organization_id = $2`,
        [userId, session.user.activeOrganizationId]
      );

      if (membershipCheck.rows.length > 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { success: false, message: "This user already has an account in this organization." },
          { status: 409 }
        );
      }
    } else {
      const userResult = await client.query(
        `INSERT INTO users (
           display_name,
           email,
           password_hash,
           is_active,
           must_change_password
         )
         VALUES ($1, $2, $3, TRUE, TRUE)
         RETURNING id`,
        [fullName, email, passwordHash]
      );

      userId = userResult.rows[0].id;
    }

    // Create the HR employee profile inside the active organization.
    const employeeIdResult = await client.query(
      `SELECT nextval(
         pg_get_serial_sequence('public.employees', 'id')
       )::integer AS id`
    );

    const employeeId = employeeIdResult.rows[0].id;

    const employeeResult = await client.query(
      `INSERT INTO employees (
         id,
         organization_id,
         name,
         email,
         phone,
         department,
         designation,
         salary,
         joining_date,
         employee_code
       )
       VALUES ($1, $2, $3, $4, $5, 'HR', $6, $7, $8, $9)
       RETURNING id, name, email, employee_code`,
      [
        employeeId,
        session.user.activeOrganizationId,
        fullName,
        email,
        phone,
        designation,
        salary,
        joiningDate,
        `employee_${session.user.activeOrganizationId}_${employeeId}`,
      ]
    );

    // Give the global identity HR access in this organization.
    
// Give the global identity HR access in this organization
// and link the membership to its employee profile.
const membershipResult = await client.query(
  `INSERT INTO organization_memberships (
     user_id,
     organization_id,
     employee_id,
     role,
     is_active,
     permissions
   )
   VALUES ($1, $2, $3, 'hr', TRUE, '{}'::jsonb)
   RETURNING id, role, employee_id`,
  [
    userId,
    session.user.activeOrganizationId,
    employeeId,
  ]
);


    await client.query("COMMIT");

    await writeAuditLog(
      {
        action: "hr.created",
        organizationId: session.user.activeOrganizationId,
        actorUserId: session.user.id,
        actorMembershipId: session.user.membershipId,
        targetType: "membership",
        targetId: membershipResult.rows[0].id,
        metadata: {
          email,
          employeeId: employeeId,
        },
      },
      request
    );

    return NextResponse.json(
      {
        success: true,
        message: "HR account and employee profile created successfully.",
        user: {
          id: userId,
          full_name: fullName,
          email,
          role: membershipResult.rows[0].role,
        },
        employee: employeeResult.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Transaction may already have rolled back.
      }
    }

    console.error("HR account creation failed:", error);

    return NextResponse.json(
      { success: false, message: "Unable to create the HR account." },
      { status: 500 }
    );
  } finally {
    client?.release();
  }
}
