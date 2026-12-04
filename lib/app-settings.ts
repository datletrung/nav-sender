import { prisma } from "@/lib/prisma";

export async function getAppSettings() {
  return prisma.appSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      dongleId: process.env.COMMA_DONGLE_ID?.trim() ?? "",
      mapboxToken: process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim() ?? "",
      commaJwt: process.env.COMMA_JWT?.trim() ?? "",
    },
    update: {},
  });
}
