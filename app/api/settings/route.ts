import { NextRequest, NextResponse } from "next/server";
import { getAppSettings } from "@/lib/app-settings";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const settings = await getAppSettings();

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

    const existing = await getAppSettings();
    const settings = await prisma.appSettings.update({
      where: { id: "default" },
      data: {
        dongleId: dongleId || existing.dongleId,
        mapboxToken: mapboxToken || existing.mapboxToken,
        commaJwt: commaJwt || existing.commaJwt,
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
