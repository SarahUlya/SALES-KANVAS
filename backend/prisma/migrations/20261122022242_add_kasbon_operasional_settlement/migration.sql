-- AlterEnum
ALTER TYPE "StatusKasbon" ADD VALUE 'SELESAI';

-- AlterTable
ALTER TABLE "kasbon_operasional" ADD COLUMN     "sisa_uang" DECIMAL(14,2),
ADD COLUMN     "tanggal_settlement" DATE,
ADD COLUMN     "total_pengeluaran" DECIMAL(14,2);
