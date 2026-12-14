type HeaderReader = Pick<Headers, "get">;

/**
 * Resolve the caller IP from the standard proxy headers. Deployments must
 * only trust these headers when a trusted reverse proxy sets or overwrites
 * them before requests reach the application.
 */
export function getClientIpFromHeaders(headerStore: HeaderReader): string {
  const forwarded = headerStore.get("x-forwarded-for");

  if (forwarded) {
    return forwarded.split(",")[0]?.trim().slice(0, 64) || "unknown";
  }

  return headerStore.get("x-real-ip")?.trim().slice(0, 64) || "unknown";
}

export function getClientIpFromRequest(request: Request): string {
  return getClientIpFromHeaders(request.headers);
}
