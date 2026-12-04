
import { NextRequest, NextResponse } from "next/server";
import { getAppSettings } from "@/lib/app-settings";
import { getCurrentSession } from "@/lib/auth-session";

const ATHENA_URL = "https://athena.comma.ai";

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

    const rpcRequest = {
      jsonrpc: "2.0",
      id: 0,
      method: "setNavDestination",
      params: {
        latitude,
        longitude,
      },
    };

    const response = await fetch(`${ATHENA_URL}/${dongleId}`, {
      method: "POST",
      headers: {
        Authorization: `JWT ${jwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(rpcRequest),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });

    const responseText = await response.text();

    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          error: `Athena HTTP ${response.status}: ${responseText.slice(0, 300)}`,
        },
        { status: 502 }
      );
    }

    let rpcResponse: {
      error?: { message?: string; code?: number };
      result?: unknown;
    };

    try {
      rpcResponse = JSON.parse(responseText) as typeof rpcResponse;
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON response from Athena." },
        { status: 502 }
      );
    }

    if (rpcResponse.error) {
      return NextResponse.json(
        {
          success: false,
          error: rpcResponse.error.message || "Athena RPC failed.",
          code: rpcResponse.error.code,
        },
        { status: 502 }
      );
    }

    const result = rpcResponse.result;

    if (
      result &&
      typeof result === "object" &&
      "success" in result &&
      result.success === 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "error" in result && typeof result.error === "string"
              ? result.error
              : "Device rejected the destination.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Destination sent successfully.",
      destination: { latitude, longitude },
      result,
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
