
import "next-auth";
import "next-auth/jwt";
import type { DefaultSession } from "next-auth";

type OrganizationRole = "owner" | "admin" | "hr" | "employee";

type PlatformRole = "user" | "platform_super_admin";

declare module "next-auth" {
  interface User {
    role: string;
    employeeId?: string;
    mustChangePassword?: boolean;

    platformRole?: PlatformRole;
    activeOrganizationId?: string;
    membershipId?: string;
    organizationRole?: OrganizationRole;
    permissions?: Record<string, boolean>;
    legacySource?: "hr_users" | "employee_users";
legacyAccountId?: string;
organizationSlug?: string;
  }

  
interface Session {
  user: {
    id?: string;
    role: string;
    employeeId?: string;
    mustChangePassword?: boolean;

    platformRole?: PlatformRole;
    activeOrganizationId?: string;
    membershipId?: string;
    organizationRole?: OrganizationRole;
    permissions?: Record<string, boolean>;

    legacySource?: "hr_users" | "employee_users";
    legacyAccountId?: string;
    organizationSlug?: string;
  } & DefaultSession["user"];
}

}

declare module "next-auth/jwt" {
  interface JWT {
    role?: string;
    employeeId?: string;
    mustChangePassword?: boolean;

    platformRole?: PlatformRole;
    activeOrganizationId?: string;
    membershipId?: string;
    organizationRole?: OrganizationRole;
    permissions?: Record<string, boolean>;
    legacySource?: "hr_users" | "employee_users";
legacyAccountId?: string;
organizationSlug?: string;
  }
}
