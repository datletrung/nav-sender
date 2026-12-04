
import { NextRequest, NextResponse } from "next/server";
import { getAppSettings } from "@/lib/app-settings";
import { getCurrentSession } from "@/lib/auth-session";
import { sendAthenaCommand } from "@/lib/comma-athena";

export async function POST(request: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Sign in to continue." },
        { status: 401 }
      );
    }

    const settings = await getAppSettings(session.user.id);
    const jwt = settings.commaJwt;
    const dongleId = settings.dongleId;

    if (!jwt || !dongleId) {
      return NextResponse.json(
        {
          success: false,
          error: "Add your Comma JWT and dongle ID in Settings first.",
        },
        { status: 500 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid destination request." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: "Invalid destination request." },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;

    const latitude =
      typeof input.latitude === "number" ? input.latitude : Number.NaN;
    const longitude =
      typeof input.longitude === "number" ? input.longitude : Number.NaN;

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid destination coordinates." },
        { status: 400 }
      );
    }

    const command = await sendAthenaCommand({
      dongleId,
      jwt,
      method: "setNavDestination",
      params: {
        latitude,
        longitude,
      },
    });

    if (!command.success) {
      return NextResponse.json(
        { success: false, error: command.error },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Destination sent successfully.",
      destination: { latitude, longitude },
      result: command.result,
    });
  } catch (error) {
    console.error("Destination delivery failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unknown server error.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Sign in to continue." },
        { status: 401 }
      );
    }

    const settings = await getAppSettings(session.user.id);
    if (!settings.commaJwt || !settings.dongleId) {
      return NextResponse.json(
        {
          success: false,
          error: "Add your Comma JWT and dongle ID in Settings first.",
        },
        { status: 500 }
      );
    }

    const command = await sendAthenaCommand({
      dongleId: settings.dongleId,
      jwt: settings.commaJwt,
      method: "clearNavDestination",
    });
    if (!command.success) {
      return NextResponse.json(
        { success: false, error: command.error },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Destination cleared.",
      result: command.result,
    });
  } catch (error) {
    console.error("Destination clear failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Unknown server error.",
      },
      { status: 500 }
    );
  }
}
