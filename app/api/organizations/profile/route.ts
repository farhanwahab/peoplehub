
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { writeAuditLog } from "@/lib/audit-log";
import { requireActiveUser } from "@/lib/require-active-user";

type ProfileBody = Record<string, unknown>;

function isValidOptionalText(
  value: unknown,
  maxLength: number
): value is string | null {
  if (value === null) return true;

  if (typeof value !== "string") return false;

  const trimmed = value.trim();

  return (
    trimmed.length <= maxLength &&
    !/[\u0000-\u001F\u007F]/.test(trimmed)
  );
}

function normalizeOptionalText(value: unknown): string | null {
  if (value === null || typeof value !== "string") return null;

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

// GET: Retrieve the active organization's profile
export async function GET() {
  try {
    const access = await requireActiveUser();

    if (access.response) {
      return access.response;
    }

    const organizationRole = access.user.organization_role;

    if (!["owner", "admin"].includes(organizationRole)) {
      return NextResponse.json(
        {
          success: false,
          message: "You do not have permission to view organization settings.",
        },
        { status: 403 }
      );
    }

    const result = await pool.query(
      `SELECT
         id::text AS id,
         name,
         slug,
         status,
         contact_email,
         contact_phone,
         website,
         address_line1,
         address_line2,
         city,
         state,
         country,
         postal_code,
         created_at,
         updated_at
       FROM organizations
       WHERE id = $1
       LIMIT 1`,
      [access.user.organization_id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Organization not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      organization: result.rows[0],
    });
  } catch (error) {
    console.error("GET organization profile error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to retrieve organization profile.",
      },
      { status: 500 }
    );
  }
}

// PUT: Update the active organization's profile
export async function PUT(request: NextRequest) {
  try {
    const access = await requireActiveUser();

    if (access.response) {
      return access.response;
    }

    // Owners and Admins can update the organization profile.
    if (
      !["owner", "admin"].includes(access.user.organization_role)
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Only organization Owners and Admins can update its profile.",
        },
        { status: 403 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid request body.",
        },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        {
          success: false,
          message: "Request body must be a valid JSON object.",
        },
        { status: 400 }
      );
    }

    const profile = body as ProfileBody;

    // Organization name remains required.
    const name =
      typeof profile.name === "string" ? profile.name.trim() : "";

    if (
      name.length < 2 ||
      name.length > 100 ||
      !/[\p{L}\p{N}]/u.test(name) ||
      /[\u0000-\u001F\u007F]/.test(name)
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Organization name must be valid and contain 2–100 characters.",
        },
        { status: 400 }
      );
    }

    const hasField = (field: string) =>
      Object.prototype.hasOwnProperty.call(profile, field);

    const optionalFields = [
      { key: "contact_email", max: 254 },
      { key: "contact_phone", max: 30 },
      { key: "website", max: 255 },
      { key: "address_line1", max: 255 },
      { key: "address_line2", max: 255 },
      { key: "city", max: 100 },
      { key: "state", max: 100 },
      { key: "country", max: 100 },
      { key: "postal_code", max: 20 },
    ];

    // Validate optional profile fields only when supplied.
    for (const field of optionalFields) {
      if (
        hasField(field.key) &&
        !isValidOptionalText(profile[field.key], field.max)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: `${field.key} must be a valid value of at most ${field.max} characters.`,
          },
          { status: 400 }
        );
      }
    }

    const contactEmail = normalizeOptionalText(profile.contact_email);
    const contactPhone = normalizeOptionalText(profile.contact_phone);
    const website = normalizeOptionalText(profile.website);

    if (
      contactEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid company email address.",
        },
        { status: 400 }
      );
    }

    if (
      contactPhone &&
      !/^[+\d().\-\s]+$/.test(contactPhone)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid contact number.",
        },
        { status: 400 }
      );
    }

    if (contactPhone) {
      const digitCount = contactPhone.replace(/\D/g, "").length;

      if (digitCount < 7 || digitCount > 20) {
        return NextResponse.json(
          {
            success: false,
            message: "Contact number must contain 7–20 digits.",
          },
          { status: 400 }
        );
      }
    }

    if (website) {
      try {
        const parsedWebsite = new URL(website);

        if (
          !["http:", "https:"].includes(parsedWebsite.protocol)
        ) {
          throw new Error("Unsupported website protocol.");
        }
      } catch {
        return NextResponse.json(
          {
            success: false,
            message: "Please enter a valid website URL beginning with http:// or https://.",
          },
          { status: 400 }
        );
      }
    }

    const result = await pool.query(
      `UPDATE organizations
       SET
         name = $1,

         contact_email = CASE
           WHEN $2 THEN $3::varchar
           ELSE contact_email
         END,

         contact_phone = CASE
           WHEN $4 THEN $5::varchar
           ELSE contact_phone
         END,

         website = CASE
           WHEN $6 THEN $7::varchar
           ELSE website
         END,

         address_line1 = CASE
           WHEN $8 THEN $9::varchar
           ELSE address_line1
         END,

         address_line2 = CASE
           WHEN $10 THEN $11::varchar
           ELSE address_line2
         END,

         city = CASE
           WHEN $12 THEN $13::varchar
           ELSE city
         END,

         state = CASE
           WHEN $14 THEN $15::varchar
           ELSE state
         END,

         country = CASE
           WHEN $16 THEN $17::varchar
           ELSE country
         END,

         postal_code = CASE
           WHEN $18 THEN $19::varchar
           ELSE postal_code
         END,

         updated_at = NOW()

       WHERE id = $20

       RETURNING
         id::text AS id,
         name,
         slug,
         status,
         contact_email,
         contact_phone,
         website,
         address_line1,
         address_line2,
         city,
         state,
         country,
         postal_code,
         created_at,
         updated_at`,
      [
        name,

        hasField("contact_email"),
        contactEmail,

        hasField("contact_phone"),
        contactPhone,

        hasField("website"),
        website,

        hasField("address_line1"),
        normalizeOptionalText(profile.address_line1),

        hasField("address_line2"),
        normalizeOptionalText(profile.address_line2),

        hasField("city"),
        normalizeOptionalText(profile.city),

        hasField("state"),
        normalizeOptionalText(profile.state),

        hasField("country"),
        normalizeOptionalText(profile.country),

        hasField("postal_code"),
        normalizeOptionalText(profile.postal_code),

        access.user.organization_id,
      ]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Organization not found.",
        },
        { status: 404 }
      );
    }

    await writeAuditLog(
      {
        action: "organization.profile_updated",
        organizationId: access.user.organization_id,
        actorUserId: access.user.global_user_id,
        actorMembershipId: access.user.membership_id,
        targetType: "organization",
        targetId: access.user.organization_id,
        metadata: { name },
      },
      request
    );

    return NextResponse.json({
      success: true,
      message: "Organization profile updated successfully.",
      organization: result.rows[0],
    });
  } catch (error) {
    console.error("PUT organization profile error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update organization profile.",
      },
      { status: 500 }
    );
  }
}
