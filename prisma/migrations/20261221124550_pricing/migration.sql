-- AlterTable
ALTER TABLE "MenuItem" ADD COLUMN     "targetFoodCostPct" DECIMAL(5,2);

-- AlterTable
ALTER TABLE "Restaurant" ADD COLUMN     "pricesIncludeGst" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "roundingMode" TEXT NOT NULL DEFAULT 'up',
ADD COLUMN     "roundingStep" DECIMAL(10,2) NOT NULL DEFAULT 10;

-- CreateTable
CREATE TABLE "CategoryTarget" (
    "restaurantId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "targetFoodCostPct" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "CategoryTarget_pkey" PRIMARY KEY ("restaurantId","category")
);

-- CreateTable
CREATE TABLE "MenuPrice" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "price" DECIMAL(14,2) NOT NULL,
    "includesGst" BOOLEAN NOT NULL,
    "gstPercent" DECIMAL(5,2) NOT NULL,
    "netPrice" DECIMAL(14,4) NOT NULL,
    "cost" DECIMAL(14,4) NOT NULL,
    "foodCostPct" DECIMAL(7,2),
    "targetPct" DECIMAL(5,2) NOT NULL,
    "costComplete" BOOLEAN NOT NULL,
    "snapshot" JSONB NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "note" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MenuPrice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MenuPrice_restaurantId_menuItemId_effectiveDate_createdAt_idx" ON "MenuPrice"("restaurantId", "menuItemId", "effectiveDate" DESC, "createdAt" DESC);

-- CreateIndex
CREATE INDEX "MenuPrice_menuItemId_idx" ON "MenuPrice"("menuItemId");

-- AddForeignKey
ALTER TABLE "CategoryTarget" ADD CONSTRAINT "CategoryTarget_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuPrice" ADD CONSTRAINT "MenuPrice_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuPrice" ADD CONSTRAINT "MenuPrice_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
