-- CreateEnum
CREATE TYPE "DestinationKind" AS ENUM ('HOME', 'WORK', 'SAVED');

-- CreateTable
CREATE TABLE "AppSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "dongleId" TEXT NOT NULL DEFAULT '',
    "mapboxToken" TEXT NOT NULL DEFAULT '',
    "commaJwt" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedDestination" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "DestinationKind" NOT NULL,
    "slot" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedDestination_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SavedDestination_slot_key" ON "SavedDestination"("slot");

-- CreateIndex
CREATE INDEX "SavedDestination_kind_createdAt_idx" ON "SavedDestination"("kind", "createdAt");
