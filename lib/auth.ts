
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import pool from "@/lib/db";
import { writeAuditLog } from "@/lib/audit-log";
import {
  checkRateLimit,
  getHeadersIp,
  resetRateLimit,
} from "@/lib/rate-limit";

type OrganizationRole = "owner" | "admin" | "hr" | "employee";
type PlatformRole = "user" | "platform_super_admin";
type LegacySource = "hr_users" | "employee_users";

type MembershipRow = {
  id: string;
  organization_id: string;
  organization_slug: string;
  organization_role: OrganizationRole;
  permissions: Record<string, unknown> | null;
  legacy_source: LegacySource | null;
  legacy_account_id: string | null;
  employee_id: string | null;
};

function normalizePermissions(
  value: Record<string, unknown> | null
): Record<string, boolean> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, boolean] =>
        typeof entry[1] === "boolean"
    )
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: {
    strategy: "jwt",
  },

  pages: {
    signIn: "/signin",
  },

  providers: [
    Credentials({
      name: "PeopleHub Credentials",

      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },

      async authorize(credentials) {
        const email =
          typeof credentials?.email === "string"
            ? credentials.email.trim().toLowerCase()
            : "";

        const password =
          typeof credentials?.password === "string"
            ? credentials.password
            : "";

        if (!email || !password) return null;

        let ipAddress = "unknown";

        try {
          ipAddress = getHeadersIp(await headers());
        } catch {
          // Request headers are unavailable outside a request scope.
        }

        const loginKey = `login:${ipAddress}:${email}`;

        // Limit both the account/IP pair and the raw IP so an attacker
        // cannot cheaply rotate emails to exhaust password hashing.
        const accountLimit = checkRateLimit(
          loginKey,
          10,
          15 * 60 * 1000
        );
        const ipLimit = checkRateLimit(
          `login-ip:${ipAddress}`,
          300,
          15 * 60 * 1000
        );

        if (!accountLimit.allowed || !ipLimit.allowed) {
          return null;
        }

        try {
          // 1. Find the global identity.
          const userResult = await pool.query(
            `SELECT
               id,
               email,
               display_name,
               password_hash,
               platform_role,
               is_active,
               must_change_password
             FROM users
             WHERE LOWER(email) = $1
             LIMIT 1`,
            [email]
          );

          const globalUser = userResult.rows[0];

          if (
            !globalUser ||
            !globalUser.is_active ||
            !globalUser.password_hash
          ) {
            await writeAuditLog({
              action: "auth.sign_in_failed",
              metadata: { email, reason: "invalid_credentials" },
            });

            return null;
          }

          // 2. Verify the global password.
          const passwordMatches = await bcrypt.compare(
            password,
            globalUser.password_hash
          );

          if (!passwordMatches) {
            await writeAuditLog({
              action: "auth.sign_in_failed",
              actorUserId: globalUser.id,
              metadata: { email, reason: "invalid_credentials" },
            });

            return null;
          }

          // 3. Find active memberships in active organizations.
          // Prefer the user's saved active organization.
          const membershipResult = await pool.query<MembershipRow>(
            `SELECT
               m.id::text AS id,
               m.organization_id::text AS organization_id,
               o.slug AS organization_slug,
               m.role AS organization_role,
               m.permissions,
               lim.source_table AS legacy_source,
               lim.legacy_id::text AS legacy_account_id,
               COALESCE(m.employee_id, lim.legacy_employee_id)::text AS employee_id
             FROM organization_memberships m
             INNER JOIN organizations o
               ON o.id = m.organization_id
             LEFT JOIN user_active_organizations uao
               ON uao.user_id = m.user_id
             LEFT JOIN legacy_identity_mappings lim
               ON lim.user_id = m.user_id
              AND lim.organization_id = m.organization_id
             WHERE m.user_id = $1
               AND m.is_active = TRUE
               AND o.status = 'active'
             ORDER BY
               (uao.organization_id = m.organization_id) DESC,
               m.id ASC`,
            [globalUser.id]
          );

          const membership = membershipResult.rows[0];

          // An active global identity without an active
          // organization membership cannot enter an organization.
          if (!membership) {
            await writeAuditLog({
              action: "auth.sign_in_failed",
              actorUserId: globalUser.id,
              metadata: {
                email,
                reason: "no_active_membership",
              },
            });

            return null;
          }

          // 4. Resolve the legacy-compatible role.
          const organizationRole = membership.organization_role;

          const compatibilityRole =
            organizationRole === "owner" ||
            organizationRole === "admin"
              ? "admin"
              : organizationRole;

          resetRateLimit(loginKey);

          await writeAuditLog({
            action: "auth.signed_in",
            organizationId: membership.organization_id,
            actorUserId: globalUser.id,
            actorMembershipId: membership.id,
          });

          // 5. Return the global identity and active organization context.
          return {
            id: String(globalUser.id),
            name: globalUser.display_name,
            email: globalUser.email,

            role: compatibilityRole,
            employeeId: membership.employee_id ?? undefined,
            mustChangePassword: globalUser.must_change_password,

            platformRole: globalUser.platform_role as PlatformRole,
            activeOrganizationId: membership.organization_id,
            organizationSlug: membership.organization_slug,
            membershipId: membership.id,
            organizationRole,
            permissions: normalizePermissions(membership.permissions),

            legacySource: membership.legacy_source ?? undefined,
            legacyAccountId: membership.legacy_account_id ?? undefined,
          };
        } catch (error) {
          console.error("Global authentication failed:", error);
          return null;
        }
      },
    }),
  ],

  callbacks: {
    
async jwt({ token, user, session }) {
  // 1. Initial sign-in: preserve the existing authentication flow.
  if (user) {
    token.sub = user.id;
    token.name = user.name;
    token.email = user.email;

    token.role = user.role;
    token.employeeId = user.employeeId;
    token.mustChangePassword = user.mustChangePassword;

    token.platformRole = user.platformRole;
    token.activeOrganizationId = user.activeOrganizationId;
    token.organizationSlug = user.organizationSlug;
    token.membershipId = user.membershipId;
    token.organizationRole = user.organizationRole;
    token.permissions = user.permissions;

    token.legacySource = user.legacySource;
    token.legacyAccountId = user.legacyAccountId;
  }

  // 2. Refresh organization context after a session update.
  if (
  session?.refreshOrganization === true &&
  token.sub
) {
    const result = await pool.query<
      MembershipRow & {
        display_name: string;
        email: string;
        platform_role: PlatformRole;
        must_change_password: boolean;
      }
    >(
      `SELECT
         u.display_name,
         u.email,
         u.platform_role,
         u.must_change_password,

         m.id::text AS id,
         m.organization_id::text AS organization_id,
         o.slug AS organization_slug,
         m.role AS organization_role,
         m.permissions,

         lim.source_table AS legacy_source,
         lim.legacy_id::text AS legacy_account_id,

         COALESCE(
           m.employee_id,
           lim.legacy_employee_id
         )::text AS employee_id

       FROM users u

       INNER JOIN user_active_organizations uao
         ON uao.user_id = u.id

       INNER JOIN organization_memberships m
         ON m.user_id = u.id
        AND m.organization_id = uao.organization_id

       INNER JOIN organizations o
         ON o.id = m.organization_id

       LEFT JOIN legacy_identity_mappings lim
         ON lim.user_id = u.id
        AND lim.organization_id = m.organization_id

       WHERE u.id = $1
         AND u.is_active = TRUE
         AND m.is_active = TRUE
         AND o.status = 'active'

       LIMIT 1`,
      [token.sub]
    );

    const membership = result.rows[0];

    if (membership) {
      // 3. Resolve the compatibility role.
      const organizationRole = membership.organization_role;

      const compatibilityRole =
        organizationRole === "owner" ||
        organizationRole === "admin"
          ? "admin"
          : organizationRole;

      // 4. Refresh the JWT exclusively from database values.
      token.name = membership.display_name;
      token.email = membership.email;

      token.role = compatibilityRole;
      token.employeeId = membership.employee_id ?? undefined;
      token.mustChangePassword =
        membership.must_change_password;

      token.platformRole = membership.platform_role;
      token.activeOrganizationId = membership.organization_id;
      token.organizationSlug = membership.organization_slug;
      token.membershipId = membership.id;
      token.organizationRole = organizationRole;
      token.permissions = normalizePermissions(
        membership.permissions
      );

      token.legacySource =
        membership.legacy_source ?? undefined;
      token.legacyAccountId =
        membership.legacy_account_id ?? undefined;
    } else {
      // 5. Never retain stale organization access
      // if the saved active membership is no longer valid.
      token.role = undefined;
      token.employeeId = undefined;
      token.activeOrganizationId = undefined;
      token.organizationSlug = undefined;
      token.membershipId = undefined;
      token.organizationRole = undefined;
      token.permissions = undefined;
      token.legacySource = undefined;
      token.legacyAccountId = undefined;
    }
  }

  return token;
},


    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";

        session.user.name = token.name;
        session.user.email = token.email ?? "";

        session.user.role = token.role as string;
        session.user.employeeId =
          token.employeeId as string | undefined;
        session.user.mustChangePassword =
          token.mustChangePassword as boolean | undefined;

        session.user.platformRole =
          token.platformRole as PlatformRole | undefined;
        session.user.activeOrganizationId =
          token.activeOrganizationId as string | undefined;
        session.user.organizationSlug =
          token.organizationSlug as string | undefined;
        session.user.membershipId =
          token.membershipId as string | undefined;
        session.user.organizationRole =
          token.organizationRole as OrganizationRole | undefined;
        session.user.permissions =
          token.permissions as Record<string, boolean> | undefined;

        session.user.legacySource =
          token.legacySource as LegacySource | undefined;
        session.user.legacyAccountId =
          token.legacyAccountId as string | undefined;
      }

      return session;
    },
  },
});
