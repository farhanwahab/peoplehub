import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { requireActiveUser } from "@/lib/require-active-user";
import {
  isValidEmail,
  isValidIsoDate,
  isValidOrganizationLabel,
  isValidPersonName,
  isValidPhone,
  isValidSalary,
} from "@/lib/validation";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { writeAuditLog } from "@/lib/audit-log";
import {
  checkRateLimit,
  rateLimitResponse,
} from "@/lib/rate-limit";

const DEFAULT_EMPLOYEE_PERMISSIONS = {
  view_profile: true,
  edit_profile: true,
  apply_leave: true,
  view_leave_requests: true,
};

// GET: View employees belonging to the active organization.
export async function GET(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) return access.response;

  if (
    access.user.role === "hr" &&
    !access.user.permissions.view_employees
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to view employees.",
      },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);

    const search = searchParams.get("search")?.trim() ?? "";
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(searchParams.get("limit")) || 10)
    );
    const offset = (page - 1) * limit;

    const result = await pool.query(
  `SELECT
     e.id,
     e.employee_code,
     e.name,
     e.email,
     e.phone,
     e.department,
     e.designation,
     e.salary,
     e.joining_date,
     e.photo_data IS NOT NULL AS has_photo,
     e.created_at,
     e.updated_at,

     CASE
       WHEN hr_membership.id IS NOT NULL THEN 'hr'
       WHEN employee_membership.id IS NOT NULL THEN 'employee'
       ELSE 'profile'
     END AS account_type,

     COALESCE(
       hr_membership.id,
       employee_membership.id
     ) AS account_membership_id

   FROM employees e

   LEFT JOIN organization_memberships employee_membership
     ON employee_membership.employee_id = e.id
     AND employee_membership.organization_id = e.organization_id
     AND employee_membership.role = 'employee'

   LEFT JOIN users account_user
     ON LOWER(account_user.email) = LOWER(e.email)

   LEFT JOIN organization_memberships hr_membership
     ON hr_membership.user_id = account_user.id
     AND hr_membership.organization_id = e.organization_id
     AND hr_membership.role = 'hr'

   WHERE e.organization_id = $1
     AND (
       e.name ILIKE $2
       OR e.email ILIKE $2
       OR e.department ILIKE $2
     )
     AND (
       $3::text = 'admin'
       OR e.assigned_hr_membership_id = $4
       OR (
         $5::bigint IS NOT NULL
         AND e.assigned_hr_id = $5
       )
     )

   ORDER BY e.id DESC
   LIMIT $6 OFFSET $7`,
  [
    access.user.organization_id,
    `%${search}%`,
    access.user.role,
    access.user.membership_id,
    access.user.legacy_hr_id,
    limit,
    offset,
  ]
);

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM employees
       WHERE organization_id = $1
         AND (
           name ILIKE $2
           OR email ILIKE $2
           OR department ILIKE $2
         )
         AND (
           $3::text = 'admin'
           OR assigned_hr_membership_id = $4
           OR (
             $5::bigint IS NOT NULL
             AND assigned_hr_id = $5
           )
         )`,
      [
        access.user.organization_id,
        `%${search}%`,
        access.user.role,
        access.user.membership_id,
        access.user.legacy_hr_id,
      ]
    );

    const total = countResult.rows[0].total;

    return NextResponse.json({
      success: true,
      employees: result.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Get employees error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to retrieve employees." },
      { status: 500 }
    );
  }
}

// POST: Create an organization-scoped employee and global identity.
export async function POST(request: NextRequest) {
  const access = await requireActiveUser();

  if (access.response) return access.response;

  if (
    access.user.role === "hr" &&
    !access.user.permissions.create_employees
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to create employees.",
      },
      { status: 403 }
    );
  }

  if (!["admin", "hr"].includes(access.user.role)) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to create employees.",
      },
      { status: 403 }
    );
  }

  const createLimit = checkRateLimit(
    `employee-create:${access.user.membership_id}`,
    100,
    60 * 60 * 1000
  );

  if (!createLimit.allowed) {
    return rateLimitResponse(
      createLimit,
      "Too many employee creation attempts. Please try again later."
    );
  }

  let client;

  try {
    const body = await request.json();

    const {
      name,
      email,
      phone,
      department,
      designation,
      salary,
      joining_date,
    } = body;

    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : "";

    if (
      !isValidPersonName(name) ||
      !isValidEmail(normalizedEmail, 150) ||
      !isValidPhone(phone) ||
      !isValidOrganizationLabel(department) ||
      !isValidOrganizationLabel(designation) ||
      !isValidSalary(salary) ||
      !isValidIsoDate(joining_date)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide valid employee details.",
        },
        { status: 400 }
      );
    }
    

    client = await pool.connect();

    await client.query("BEGIN");

    // Serialize creation requests for this email.
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1))",
      [normalizedEmail]
    );

    // Prevent duplicate employee profiles within this organization.
    const existingEmployee = await client.query(
      `SELECT id
       FROM employees
       WHERE organization_id = $1
         AND LOWER(email) = $2
       LIMIT 1`,
      [access.user.organization_id, normalizedEmail]
    );

    if (existingEmployee.rowCount) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message: "An employee with this email already exists in your organization.",
        },
        { status: 409 }
      );
    }

    // Employees must reference an active department and a designation
    // belonging to that department inside the active organization.
    const organizationUnit = await client.query(
      `SELECT d.id
       FROM departments d
       INNER JOIN department_designations dd
         ON dd.department_id = d.id
        AND dd.organization_id = d.organization_id
       WHERE d.organization_id = $1
         AND LOWER(d.name) = LOWER($2)
         AND d.is_active = TRUE
         AND LOWER(dd.name) = LOWER($3)
         AND dd.is_active = TRUE
       LIMIT 1`,
      [
        access.user.organization_id,
        department.trim(),
        designation.trim(),
      ]
    );

    if (organizationUnit.rowCount === 0) {
      await client.query("ROLLBACK");

      return NextResponse.json(
        {
          success: false,
          message:
            "Select a department and designation that belong to your organization.",
        },
        { status: 400 }
      );
    }

    // Find an existing global identity, if one exists.
    const existingUserResult = await client.query(
      `SELECT id, display_name, is_active, password_hash
       FROM users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [normalizedEmail]
    );

    let globalUserId: string;
    let temporaryPassword: string | undefined;

    if (existingUserResult.rowCount) {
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

      globalUserId = String(existingUser.id);

      // Legacy identities may not have a usable global password yet.
      // Issue a temporary password so the new membership can sign in.
      if (!existingUser.password_hash) {
        temporaryPassword = randomBytes(12).toString("base64url");
        const passwordHash = await bcrypt.hash(
          temporaryPassword,
          12
        );

        await client.query(
          `UPDATE users
           SET password_hash = $1,
               must_change_password = TRUE,
               updated_at = NOW()
           WHERE id = $2`,
          [passwordHash, globalUserId]
        );
      }

      // Do not create a second membership for the same person
      // in the same organization.
      const existingMembership = await client.query(
        `SELECT id
         FROM organization_memberships
         WHERE user_id = $1
           AND organization_id = $2
         LIMIT 1`,
        [globalUserId, access.user.organization_id]
      );

      if (existingMembership.rowCount) {
        await client.query("ROLLBACK");

        return NextResponse.json(
          {
            success: false,
            message:
              "This person already has a membership in your organization. Manage their existing membership instead.",
          },
          { status: 409 }
        );
      }
    } else {
      temporaryPassword = randomBytes(12).toString("base64url");
      const passwordHash = await bcrypt.hash(temporaryPassword, 12);

      const newUserResult = await client.query(
        `INSERT INTO users (
           email,
           display_name,
           password_hash,
           platform_role,
           is_active,
           must_change_password
         )
         VALUES ($1, $2, $3, 'user', TRUE, TRUE)
         RETURNING id`,
        [normalizedEmail, name.trim(), passwordHash]
      );

      globalUserId = String(newUserResult.rows[0].id);
    }

    // HR-created employees are assigned to the HR creator.
    // Admin/owner-created employees remain unassigned.
    const assignedHRMembershipId =
      access.user.role === "hr"
        ? access.user.membership_id
        : null;

    // Create the organization-specific employee profile.
    const employeeResult = await client.query(
      `INSERT INTO employees (
         organization_id,
         name,
         email,
         phone,
         department,
         designation,
         salary,
         joining_date,
         assigned_hr_membership_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING
         id,
         employee_code,
         name,
         email,
         phone,
         department,
         designation,
         salary,
         joining_date,
         assigned_hr_membership_id,
         created_at,
         updated_at`,
      [
        access.user.organization_id,
        name.trim(),
        normalizedEmail,
        phone.trim(),
        department.trim(),
        designation.trim(),
        Number(salary),
        joining_date,
        assignedHRMembershipId,
      ]
    );

    const employee = employeeResult.rows[0];

    // Create the organization membership and link it
    // directly to the new employee profile.
    await client.query(
      `INSERT INTO organization_memberships (
         user_id,
         organization_id,
         role,
         employee_id,
         permissions,
         is_active
       )
       VALUES ($1, $2, 'employee', $3, $4::jsonb, TRUE)`,
      [
        globalUserId,
        access.user.organization_id,
        employee.id,
        JSON.stringify(DEFAULT_EMPLOYEE_PERMISSIONS),
      ]
    );

    await client.query("COMMIT");

    await writeAuditLog(
      {
        action: "employee.created",
        organizationId: access.user.organization_id,
        actorUserId: access.user.global_user_id,
        actorMembershipId: access.user.membership_id,
        targetType: "employee",
        targetId: employee.id,
        metadata: {
          email: normalizedEmail,
          assignedHrMembershipId: assignedHRMembershipId,
        },
      },
      request
    );

    return NextResponse.json(
      {
        success: true,
        message: "Employee and organization membership created successfully.",
        employee,
        ...(temporaryPassword ? { temporaryPassword } : {}),
        mustChangePassword: Boolean(temporaryPassword),
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (client) {
      await client.query("ROLLBACK");
    }

    const dbError = error as { code?: string };

    if (dbError.code === "23505") {
      return NextResponse.json(
        {
          success: false,
          message: "An employee or global account with this email already exists.",
        },
        { status: 409 }
      );
    }

    console.error("Create organization employee error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create employee and organization membership.",
      },
      { status: 500 }
    );
  } finally {
    client?.release();
  }
}