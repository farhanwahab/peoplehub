import { headers } from "next/headers";
import pool from "@/lib/db";
import { getClientIpFromHeaders } from "@/lib/request-ip";

type AuditEntry = {
  action: string;
  organizationId?: string | number | null;
  actorUserId?: string | number | null;
  actorMembershipId?: string | number | null;
  targetType?: string | null;
  targetId?: string | number | null;
  metadata?: Record<string, unknown>;
};

function normalizeNumericId(
  value: string | number | null | undefined
): string | null {
  if (value === null || value === undefined || value === "") return null;

  return String(value).slice(0, 100);
}

function serializeMetadata(
  metadata: Record<string, unknown> | undefined
): string {
  try {
    return JSON.stringify(metadata ?? {}, (_key, value) =>
      typeof value === "bigint" ? value.toString() : value
    );
  } catch {
    return "{}";
  }
}

/**
 * Persist a security-relevant action. Audit logging must never make the
 * primary operation fail, so every error is contained and reported here.
 */
export async function writeAuditLog(
  entry: AuditEntry,
  request?: Request
): Promise<void> {
  try {
    let headerStore: Headers | null = request?.headers ?? null;

    if (!headerStore) {
      try {
        headerStore = await headers();
      } catch {
        headerStore = null;
      }
    }

    const ipAddress = headerStore
      ? getClientIpFromHeaders(headerStore)
      : null;
    const userAgent = headerStore
      ?.get("user-agent")
      ?.trim()
      .slice(0, 512);

    await pool.query(
      `INSERT INTO audit_logs (
         organization_id,
         actor_user_id,
         actor_membership_id,
         action,
         target_type,
         target_id,
         metadata,
         ip_address,
         user_agent
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
      [
        normalizeNumericId(entry.organizationId),
        normalizeNumericId(entry.actorUserId),
        normalizeNumericId(entry.actorMembershipId),
        entry.action.slice(0, 80),
        entry.targetType?.slice(0, 60) ?? null,
        entry.targetId === null || entry.targetId === undefined
          ? null
          : String(entry.targetId).slice(0, 200),
        serializeMetadata(entry.metadata),
        ipAddress,
        userAgent ?? null,
      ]
    );
  } catch (error) {
    console.error("Audit log write failed:", error);
  }
}
