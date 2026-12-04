import { prisma } from "@/lib/prisma";

export async function getAppSettings(userId: string) {
  return prisma.appSettings.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}
