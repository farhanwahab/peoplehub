const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(
  value: unknown,
  maxLength = 254
): value is string {
  return (
    typeof value === "string" &&
    value.length <= maxLength &&
    EMAIL_PATTERN.test(value.trim())
  );
}

export function isValidPersonName(
  value: unknown,
  maxLength = 100
): value is string {
  if (typeof value !== "string") return false;

  const name = value.trim();

  return (
    name.length >= 2 &&
    name.length <= maxLength &&
    /^[\p{L}\p{M}][\p{L}\p{M} .'’\-]*$/u.test(name)
  );
}

// Departments, designations and other short organization labels may
// contain punctuation (for example "R&D" or "Sales - North"), but never
// control characters.
export function isValidOrganizationLabel(
  value: unknown,
  maxLength = 100
): value is string {
  if (typeof value !== "string") return false;

  const label = value.trim();

  return (
    label.length >= 1 &&
    label.length <= maxLength &&
    /[\p{L}\p{N}]/u.test(label) &&
    !/[\u0000-\u001F\u007F]/.test(label)
  );
}

export function isValidPhone(value: unknown): value is string {
  return typeof value === "string" && /^[0-9]{10}$/.test(value);
}

export function isValidIsoDate(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

export function isValidSalary(value: unknown): boolean {
  const text = String(value ?? "");

  return (
    /^\d+(\.\d{1,2})?$/.test(text) &&
    Number.isFinite(Number(text)) &&
    Number(text) >= 0 &&
    Number(text) <= 9_999_999_999.99
  );
}

export function parsePositiveId(value: unknown): number | null {
  const text = String(value ?? "");

  if (!/^[1-9]\d*$/.test(text)) return null;

  const parsed = Number(text);

  return Number.isSafeInteger(parsed) ? parsed : null;
}
