
import { NextResponse } from "next/server";
import { requireActiveEmployee } from "@/lib/require-active-employee";

export async function GET() {
  const access = await requireActiveEmployee();

  if (access.response) {
    return access.response;
  }

  if (!access.employee) {
    return NextResponse.json(
      {
        success: false,
        message: "Employee access could not be verified.",
      },
      { status: 401 }
    );
  }

  return NextResponse.json({
    success: true,
    employeeId: access.employee.employee_id,
    permissions: access.employee.permissions,
  });
}
