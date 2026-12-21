-- AlterTable
ALTER TABLE "Ingredient" ADD COLUMN     "density" DECIMAL(10,4) NOT NULL DEFAULT 1,
ADD COLUMN     "packCount" DECIMAL(14,4) NOT NULL DEFAULT 1,
ADD COLUMN     "pieceQty" DECIMAL(14,4),
ADD COLUMN     "pieceUnit" TEXT;

-- AlterTable
ALTER TABLE "PrepItem" ADD COLUMN     "density" DECIMAL(10,4) NOT NULL DEFAULT 1,
ADD COLUMN     "pieceQty" DECIMAL(14,4),
ADD COLUMN     "pieceUnit" TEXT;
