import { DestinationKind } from "@/generated/prisma";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";

const allowedKinds = new Set<string>(Object.values(DestinationKind));
const MAX_ADDRESS_LENGTH = 300;

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    }

    const destinations = await prisma.savedDestination.findMany({
      where: { userId: session.user.id },
      orderBy: [{ kind: "asc" }, { createdAt: "asc" }],
    });

    return NextResponse.json(destinations);
  } catch (error) {
    console.error("Destinations could not be loaded:", error);
    return NextResponse.json(
      { error: "Destinations could not be loaded." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid destination." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid destination." },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const kind = typeof input.kind === "string" ? input.kind : "";
    const latitude =
      typeof input.latitude === "number" ? input.latitude : Number.NaN;
    const longitude =
      typeof input.longitude === "number" ? input.longitude : Number.NaN;
    // Optional. Empty or non-string values are stored as null.
    const rawAddress =
      typeof input.address === "string" ? input.address.trim() : "";
    const address = rawAddress || null;

    if (
      !name ||
      name.length > 160 ||
      (address !== null && address.length > MAX_ADDRESS_LENGTH) ||
      !allowedKinds.has(kind) ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return NextResponse.json(
        { error: "Enter a name and a valid destination." },
        { status: 400 }
      );
    }

    const destinationKind = kind as DestinationKind;
    const slot =
      destinationKind === DestinationKind.HOME
        ? "home"
        : destinationKind === DestinationKind.WORK
          ? "work"
          : null;
    const data = {
      userId: session.user.id,
      name,
      kind: destinationKind,
      slot,
      latitude,
      longitude,
      address,
    };

    const destination = slot
      ? await prisma.savedDestination.upsert({
          where: { userId_slot: { userId: session.user.id, slot } },
          create: data,
          update: { name, latitude, longitude, address },
        })
      : await prisma.savedDestination.create({ data });

    return NextResponse.json(destination, { status: 201 });
  } catch (error) {
    console.error("Destination could not be saved:", error);
    return NextResponse.json(
      { error: "Destination could not be saved." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }

  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json(
      { error: "Destination ID is required." },
      { status: 400 }
    );
  }

  try {
    const result = await prisma.savedDestination.deleteMany({
      where: { id, userId: session.user.id },
    });
    if (result.count === 0) {
      return NextResponse.json(
        { error: "Destination was not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Destination could not be deleted:", error);
    return NextResponse.json(
      { error: "Destination could not be deleted." },
      { status: 500 }
    );
  }
}