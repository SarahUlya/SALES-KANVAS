-- CreateEnum
CREATE TYPE "StatusDetailProdukIn" AS ENUM ('AKTIF', 'DIBATALKAN');

-- AlterTable
ALTER TABLE "detail_produk_in" ADD COLUMN     "status" "StatusDetailProdukIn" NOT NULL DEFAULT 'AKTIF';
