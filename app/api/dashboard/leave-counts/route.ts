import { NextResponse } from "next/server";
import { requireActiveUser } from "@/lib/require-active-user";
import pool from "@/lib/db";

export async function GET() {
  const access = await requireActiveUser();

  if (access.response) return access.response;

  try {
    if (access.user.role === "admin") {
  const [hrResult, employeeResult] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS count
       FROM hr_leave_requests
       WHERE organization_id = $1
         AND status = 'Pending'`,
      [access.user.organization_id]
    ),

    pool.query(
      `SELECT COUNT(*)::int AS count
       FROM leave_requests
       WHERE organization_id = $1
         AND status = 'Pending'`,
      [access.user.organization_id]
    ),
  ]);

  return NextResponse.json({
    success: true,
    role: "admin",
    hrLeaveCount: hrResult.rows[0].count,
    employeeLeaveCount: employeeResult.rows[0].count,
  });
}

    if (access.user.role === "hr") {
      const result = await pool.query(
        `SELECT COUNT(*)::int AS count
         FROM leave_requests lr
         INNER JOIN employees e
           ON e.id = lr.employee_id
          AND e.organization_id = lr.organization_id
         WHERE lr.status = 'Pending'
           AND lr.organization_id = $3
           AND (
             e.assigned_hr_membership_id = $1
             OR (
               $2::bigint IS NOT NULL
               AND e.assigned_hr_id = $2
             )
           )`,
        [
          access.user.membership_id,
          access.user.legacy_hr_id,
          access.user.organization_id,
        ]
      );

      return NextResponse.json({
        success: true,
        role: "hr",
        employeeLeaveCount: result.rows[0].count,
        hrLeaveCount: 0,
      });
    }

    return NextResponse.json({
      success: true,
      role: "employee",
      employeeLeaveCount: 0,
      hrLeaveCount: 0,
    });
  } catch (error) {
    console.error("Fetch dashboard leave counts failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to retrieve leave notification counts.",
      },
      { status: 500 }
    );
  }
}