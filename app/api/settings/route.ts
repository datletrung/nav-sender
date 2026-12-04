import { NextRequest, NextResponse } from "next/server";
import { getAppSettings } from "@/lib/app-settings";
import { getCurrentSession } from "@/lib/auth-session";
import { sendAthenaCommand } from "@/lib/comma-athena";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    }

    const settings = await getAppSettings(session.user.id);

    return NextResponse.json({
      dongleId: settings.dongleId,
      mapboxToken: settings.mapboxToken,
      hasCommaJwt: Boolean(settings.commaJwt),
    });
  } catch (error) {
    console.error("Settings could not be loaded:", error);
    return NextResponse.json(
      { error: "Settings could not be loaded." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid settings." }, { status: 400 });
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid settings." }, { status: 400 });
    }

    const input = body as Record<string, unknown>;
    const dongleId =
      typeof input.dongleId === "string" ? input.dongleId.trim() : "";
    const mapboxToken =
      typeof input.mapboxToken === "string" ? input.mapboxToken.trim() : "";
    const commaJwt =
      typeof input.commaJwt === "string" ? input.commaJwt.trim() : "";

    if (
      dongleId.length > 128 ||
      mapboxToken.length > 512 ||
      commaJwt.length > 4096
    ) {
      return NextResponse.json(
        { error: "One or more values exceed the allowed length." },
        { status: 400 }
      );
    }

    const existing = await getAppSettings(session.user.id);
    const updatedDongleId = dongleId || existing.dongleId;
    const updatedCommaJwt = commaJwt || existing.commaJwt;
    if (mapboxToken && mapboxToken !== existing.mapboxToken) {
      if (!updatedDongleId || !updatedCommaJwt) {
        return NextResponse.json(
          {
            error:
              "Add your Comma JWT and dongle ID before updating the Mapbox token on your device.",
          },
          { status: 400 }
        );
      }

      const command = await sendAthenaCommand({
        dongleId: updatedDongleId,
        jwt: updatedCommaJwt,
        method: "setMapboxToken",
        params: { token: mapboxToken },
      });
      if (!command.success) {
        return NextResponse.json(
          { error: `Could not update the Mapbox token on your device: ${command.error}` },
          { status: 502 }
        );
      }
    }

    const settings = await prisma.appSettings.update({
      where: { userId: session.user.id },
      data: {
        dongleId: updatedDongleId,
        mapboxToken: mapboxToken || existing.mapboxToken,
        commaJwt: updatedCommaJwt,
      },
    });

    return NextResponse.json({
      dongleId: settings.dongleId,
      mapboxToken: settings.mapboxToken,
      hasCommaJwt: Boolean(settings.commaJwt),
    });
  } catch (error) {
    console.error("Settings could not be saved:", error);
    return NextResponse.json(
      { error: "Settings could not be saved." },
      { status: 500 }
    );
  }
}
