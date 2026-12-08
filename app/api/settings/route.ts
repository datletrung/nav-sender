import { NextRequest, NextResponse } from "next/server";
import { getAppSettings } from "@/lib/app-settings";
import { getCurrentSession } from "@/lib/auth-session";
import { decryptCommaJwt } from "@/lib/comma-credential";
import { setMapboxToken, validateCommaJwt } from "@/lib/comma-athena";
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
      hasCommaJwt: Boolean(settings.commaJwtEncrypted && settings.commaJwtIv),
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
    const encryptedCommaJwt =
      typeof input.encryptedCommaJwt === "string"
        ? input.encryptedCommaJwt
        : "";
    const commaJwtIv = typeof input.commaJwtIv === "string" ? input.commaJwtIv : "";
    const credentialKey =
      typeof input.credentialKey === "string" ? input.credentialKey : "";

    if (
      dongleId.length > 128 ||
      mapboxToken.length > 512 ||
      encryptedCommaJwt.length > 8192 ||
      commaJwtIv.length > 32 ||
      credentialKey.length > 64 ||
      Boolean(encryptedCommaJwt) !== Boolean(commaJwtIv)
    ) {
      return NextResponse.json(
        { error: "One or more values exceed the allowed length." },
        { status: 400 }
      );
    }

    const existing = await getAppSettings(session.user.id);
    const updatedDongleId = dongleId || existing.dongleId;
    const hasNewCommaJwt = Boolean(encryptedCommaJwt);
    const updatedEncryptedCommaJwt =
      encryptedCommaJwt || existing.commaJwtEncrypted;
    const updatedCommaJwtIv = commaJwtIv || existing.commaJwtIv;
    let updatedCommaJwt: string | null = null;

    if (hasNewCommaJwt) {
      if (!credentialKey) {
        return NextResponse.json(
          { error: "A local encryption key is required to save your Comma JWT." },
          { status: 400 }
        );
      }

      try {
        updatedCommaJwt = decryptCommaJwt(
          encryptedCommaJwt,
          commaJwtIv,
          credentialKey
        );
      } catch {
        return NextResponse.json(
          { error: "Could not unlock this Comma JWT. Re-enter it in Settings." },
          { status: 400 }
        );
      }

      const validation = await validateCommaJwt(updatedCommaJwt);
      if (!validation.success) {
        return NextResponse.json(
          { error: validation.error },
          { status: validation.status }
        );
      }
    }

    if (mapboxToken && mapboxToken !== existing.mapboxToken) {
      if (!updatedDongleId || (!updatedCommaJwt && !existing.commaJwtEncrypted)) {
        return NextResponse.json(
          {
            error:
              "Add your Comma JWT and dongle ID before updating the Mapbox token on your device.",
          },
          { status: 400 }
        );
      }

      if (!updatedCommaJwt) {
        if (!credentialKey) {
          return NextResponse.json(
            {
              error:
                "This browser cannot unlock your saved Comma JWT. Re-enter it in Settings to continue.",
            },
            { status: 400 }
          );
        }
        try {
          updatedCommaJwt = decryptCommaJwt(
            existing.commaJwtEncrypted,
            existing.commaJwtIv,
            credentialKey
          );
        } catch {
          return NextResponse.json(
            {
              error:
                "Could not unlock the saved Comma JWT. Re-enter it in Settings.",
            },
            { status: 400 }
          );
        }
      }

      const command = await setMapboxToken({
        dongleId: updatedDongleId,
        jwt: updatedCommaJwt,
        token: mapboxToken,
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
        commaJwtEncrypted: updatedEncryptedCommaJwt,
        commaJwtIv: updatedCommaJwtIv,
      },
    });

    return NextResponse.json({
      dongleId: settings.dongleId,
      mapboxToken: settings.mapboxToken,
      hasCommaJwt: Boolean(settings.commaJwtEncrypted && settings.commaJwtIv),
    });
  } catch (error) {
    console.error("Settings could not be saved:", error);
    return NextResponse.json(
      { error: "Settings could not be saved." },
      { status: 500 }
    );
  }
}
