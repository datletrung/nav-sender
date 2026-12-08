
import { NextRequest, NextResponse } from "next/server";
import { getAppSettings } from "@/lib/app-settings";
import { getCurrentSession } from "@/lib/auth-session";
import { decryptCommaJwt } from "@/lib/comma-credential";
import { sendAthenaCommand } from "@/lib/comma-athena";

type Waypoint = {
  latitude: number;
  longitude: number;
  via: boolean;
};

function isValidCoordinate(latitude: number, longitude: number) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export async function POST(request: NextRequest) {
  try {
    const session = await getCurrentSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Sign in to continue." },
        { status: 401 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid route request." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: "Invalid route request." },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;
    const settings = await getAppSettings(session.user.id);
    const credentialKey =
      typeof input.credentialKey === "string" ? input.credentialKey : "";
    const dongleId = settings.dongleId;

    if (!settings.commaJwtEncrypted || !settings.commaJwtIv || !dongleId) {
      return NextResponse.json(
        {
          success: false,
          error: "Add your Comma JWT and dongle ID in Settings first.",
        },
        { status: 400 }
      );
    }

    if (!credentialKey) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This browser cannot unlock your saved Comma JWT. Re-enter it in Settings.",
        },
        { status: 400 }
      );
    }

    const latitude =
      typeof input.latitude === "number" ? input.latitude : Number.NaN;

    const longitude =
      typeof input.longitude === "number" ? input.longitude : Number.NaN;

    if (!isValidCoordinate(latitude, longitude)) {
      return NextResponse.json(
        { success: false, error: "Invalid destination coordinates." },
        { status: 400 }
      );
    }

    const waypoints: Waypoint[] = [];

    if (input.waypoints !== undefined) {
      if (!Array.isArray(input.waypoints)) {
        return NextResponse.json(
          { success: false, error: "Waypoints must be an array." },
          { status: 400 }
        );
      }

      if (input.waypoints.length > 20) {
        return NextResponse.json(
          { success: false, error: "Too many waypoints." },
          { status: 400 }
        );
      }

      for (const waypoint of input.waypoints) {
        if (
          !waypoint ||
          typeof waypoint !== "object" ||
          Array.isArray(waypoint)
        ) {
          return NextResponse.json(
            { success: false, error: "Invalid waypoint." },
            { status: 400 }
          );
        }

        const point = waypoint as Record<string, unknown>;

        const waypointLatitude =
          typeof point.latitude === "number"
            ? point.latitude
            : Number.NaN;

        const waypointLongitude =
          typeof point.longitude === "number"
            ? point.longitude
            : Number.NaN;

        if (
          !isValidCoordinate(waypointLatitude, waypointLongitude)
        ) {
          return NextResponse.json(
            { success: false, error: "Invalid waypoint coordinates." },
            { status: 400 }
          );
        }

        if (
          point.via !== undefined &&
          typeof point.via !== "boolean"
        ) {
          return NextResponse.json(
            { success: false, error: "Invalid waypoint via value." },
            { status: 400 }
          );
        }

        waypoints.push({
          latitude: waypointLatitude,
          longitude: waypointLongitude,
          via: typeof point.via === "boolean" ? point.via : false,
        });
      }
    }

    const hasWaypoints = waypoints.length > 0;
    let jwt: string;
    try {
      jwt = decryptCommaJwt(
        settings.commaJwtEncrypted,
        settings.commaJwtIv,
        credentialKey
      );
    } catch {
      return NextResponse.json(
        {
          success: false,
          error:
            "Could not unlock the saved Comma JWT. Re-enter it in Settings.",
        },
        { status: 400 }
      );
    }

    const command = await sendAthenaCommand({
      dongleId,
      jwt,
      method: hasWaypoints ? "setNavRoute" : "setNavDestination",
      params: {
        latitude,
        longitude,
        ...(hasWaypoints ? { waypoints } : {}),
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
      message: hasWaypoints
        ? "Route sent successfully."
        : "Destination sent successfully.",
      destination: {
        latitude,
        longitude,
      },
      waypoints,
      waypointCount: waypoints.length,
      result: command.result,
    });
  } catch (error) {
    console.error("Route delivery failed:", error);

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

export async function DELETE(request: NextRequest) {
  try {
    const session = await getCurrentSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Sign in to continue." },
        { status: 401 }
      );
    }

    const settings = await getAppSettings(session.user.id);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid route request." },
        { status: 400 }
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      typeof (body as Record<string, unknown>).credentialKey !== "string"
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid route request." },
        { status: 400 }
      );
    }
    const credentialKey = (body as Record<string, string>).credentialKey;

    if (
      !settings.commaJwtEncrypted ||
      !settings.commaJwtIv ||
      !settings.dongleId
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Add your Comma JWT and dongle ID in Settings first.",
        },
        { status: 400 }
      );
    }

    if (!credentialKey) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This browser cannot unlock your saved Comma JWT. Re-enter it in Settings.",
        },
        { status: 400 }
      );
    }

    let jwt: string;
    try {
      jwt = decryptCommaJwt(
        settings.commaJwtEncrypted,
        settings.commaJwtIv,
        credentialKey
      );
    } catch {
      return NextResponse.json(
        {
          success: false,
          error:
            "Could not unlock the saved Comma JWT. Re-enter it in Settings.",
        },
        { status: 400 }
      );
    }

    const command = await sendAthenaCommand({
      dongleId: settings.dongleId,
      jwt,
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
      message: "Navigation cleared.",
      result: command.result,
    });
  } catch (error) {
    console.error("Route clear failed:", error);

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
