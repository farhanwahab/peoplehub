
import { auth } from "@/lib/auth";
import pool from "@/lib/db";
import { NextResponse } from "next/server";

export default auth(async (request) => {
  const sessionUser = request.auth?.user;
  const pathname = request.nextUrl.pathname;

  // Allow unauthenticated visitors to access the public homepage.
if (
  pathname === "/" &&
  (!sessionUser?.email || !sessionUser.id)
) {
  return;
}

if (!sessionUser?.email || !sessionUser.id) {
  return NextResponse.redirect(new URL("/signin", request.url));
}
  try {
    const result = await pool.query(
      `SELECT
         u.is_active,
         u.must_change_password,
         m.role,
         m.is_active AS membership_active,
         o.status AS organization_status
       FROM users u
       JOIN organization_memberships m
         ON m.user_id = u.id
       JOIN organizations o
         ON o.id = m.organization_id
       WHERE u.id = $1
         AND LOWER(u.email) = LOWER($2)
         AND m.id = $3
         AND m.organization_id = $4
       LIMIT 1`,
      [
        sessionUser.id,
        sessionUser.email,
        sessionUser.membershipId,
        sessionUser.activeOrganizationId,
      ]
    );

    const user = result.rows[0];

    if (
      !user ||
      !user.is_active ||
      !user.membership_active ||
      user.organization_status !== "active"
    ) {
      return NextResponse.redirect(new URL("/signin", request.url));
    }

    const mustChangePassword = user.must_change_password === true;
    const role = user.role;

    // Enforce temporary-password changes for every organization role.
    if (mustChangePassword) {
      if (pathname !== "/change-password") {
        return NextResponse.redirect(
          new URL("/change-password", request.url)
        );
      }

      return;
    }

    // Users who have already changed their password cannot revisit the page.
    if (pathname === "/change-password") {
      const destination =
        role === "employee" ? "/employee" : "/dashboard";

      return NextResponse.redirect(new URL(destination, request.url));
    }

    // Employees only use the employee portal. They cannot access the
    // workspace dashboard, Admin, HR tools, settings, or document
    // management pages.
    if (
      role === "employee" &&
      (
        pathname.startsWith("/dashboard") ||
        pathname.startsWith("/admin") ||
        pathname.startsWith("/employees") ||
        pathname.startsWith("/settings") ||
        pathname.startsWith("/hr") ||
        pathname.startsWith("/leave-requests")
      )
    ) {
      return NextResponse.redirect(new URL("/employee", request.url));
    }

    // Only organization owners/admins can access Admin pages.
    if (
      pathname.startsWith("/admin") &&
      role !== "owner" &&
      role !== "admin"
    ) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    // Creating peer administrators is an Owner-only responsibility.
    if (pathname.startsWith("/admin/admins") && role !== "owner") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    // Organization settings are limited to Owners and Admins.
    if (
      pathname.startsWith("/settings") &&
      role !== "owner" &&
      role !== "admin"
    ) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    // HR tools are limited to HR members.
    if (pathname.startsWith("/hr") && role !== "hr") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    // Only employees can access the employee portal.
    if (
      (pathname === "/employee" || pathname.startsWith("/employee/")) &&
      role !== "employee"
    ) {
      const destination =
        role === "hr" ? "/hr" : "/dashboard";

      return NextResponse.redirect(new URL(destination, request.url));
    }

    // Employees visiting the old homepage go to their own portal.
    if (pathname === "/" && role === "employee") {
      return NextResponse.redirect(new URL("/employee", request.url));
    }
  } catch (error) {
    console.error("Proxy authorization check failed:", error);

    return NextResponse.json(
      { success: false, message: "Unable to verify account access." },
      { status: 503 }
    );
  }
});

export const config = {
  matcher: [
    "/",
    "/dashboard/:path*",
    "/employees/:path*",
    "/admin/:path*",
    "/employee/:path*",
    "/settings/:path*",
    "/hr/:path*",
    "/leave-requests/:path*",
    "/change-password",
  ],
};
