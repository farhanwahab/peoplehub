
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { auth } from "@/lib/auth";

export async function POST(request: Request) {
  const session = await auth();

  if (!session?.user?.email || !session.user.id) {
    return NextResponse.json(
      { success: false, message: "Please sign in first." },
      { status: 401 }
    );
  }

  const role = session.user.role;

  if (!["admin", "hr", "employee"].includes(role)) {
    return NextResponse.json(
      { success: false, message: "This account cannot change its password here." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const currentPassword = body.currentPassword;
    const newPassword = body.newPassword;

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      currentPassword.length === 0 ||
      newPassword.length < 12 ||
      newPassword.length > 72
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Enter your current password and a new password between 12 and 72 characters.",
        },
        { status: 400 }
      );
    }

    // All PeopleHub accounts now use the global users table.
    const result = await pool.query(
      `SELECT id, password_hash, is_active
       FROM users
       WHERE id = $1
         AND LOWER(email) = LOWER($2)
       LIMIT 1`,
      [session.user.id, session.user.email]
    );

    const user = result.rows[0];

    if (!user || !user.is_active || !user.password_hash) {
      return NextResponse.json(
        { success: false, message: "Account is unavailable." },
        { status: 403 }
      );
    }

    const matches = await bcrypt.compare(
      currentPassword,
      user.password_hash
    );

    if (!matches) {
      return NextResponse.json(
        { success: false, message: "Current password is incorrect." },
        { status: 400 }
      );
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await pool.query(
      `UPDATE users
       SET password_hash = $1,
           must_change_password = FALSE,
           updated_at = NOW()
       WHERE id = $2`,
      [passwordHash, user.id]
    );

    return NextResponse.json({
      success: true,
      message: "Password changed successfully.",
    });
  } catch (error) {
    console.error("Password change failed:", error);

    return NextResponse.json(
      { success: false, message: "Unable to change password." },
      { status: 500 }
    );
  }
}
