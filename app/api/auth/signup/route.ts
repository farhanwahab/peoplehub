
import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      message:
        "Public registration is disabled. Contact your HR administrator to create an account.",
    },
    { status: 403 }
  );
}
