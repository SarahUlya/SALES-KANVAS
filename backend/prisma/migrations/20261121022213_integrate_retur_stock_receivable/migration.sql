/*
  Warnings:

  - A unique constraint covering the columns `[id_retur]` on the table `kartu_piutang_outlet` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "invoice_retur_produk" DROP CONSTRAINT "invoice_retur_produk_id_invoice_fkey";

-- DropForeignKey
ALTER TABLE "kartu_piutang_outlet" DROP CONSTRAINT "kartu_piutang_outlet_id_invoice_fkey";

-- AlterTable
ALTER TABLE "invoice_retur_produk" ADD COLUMN     "id_outlet" INTEGER,
ADD COLUMN     "jenis_transaksi" VARCHAR(20),
ALTER COLUMN "id_invoice" DROP NOT NULL;

-- Backfill data retur lama
UPDATE "invoice_retur_produk" r
SET
  "id_outlet" = i."id_outlet",
  "jenis_transaksi" = 'KREDIT'
FROM "invoice_outlet" i
WHERE r."id_invoice" = i."id_invoice";

-- AlterTable
ALTER TABLE "kartu_piutang_outlet" ADD COLUMN     "id_retur" INTEGER,
ALTER COLUMN "id_invoice" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "kartu_piutang_outlet_id_retur_key" ON "kartu_piutang_outlet"("id_retur");

-- AddForeignKey
ALTER TABLE "invoice_retur_produk" ADD CONSTRAINT "invoice_retur_produk_id_invoice_fkey" FOREIGN KEY ("id_invoice") REFERENCES "invoice_outlet"("id_invoice") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_retur_produk" ADD CONSTRAINT "invoice_retur_produk_id_outlet_fkey" FOREIGN KEY ("id_outlet") REFERENCES "outlet"("id_outlet") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kartu_piutang_outlet" ADD CONSTRAINT "kartu_piutang_outlet_id_invoice_fkey" FOREIGN KEY ("id_invoice") REFERENCES "invoice_outlet"("id_invoice") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kartu_piutang_outlet" ADD CONSTRAINT "kartu_piutang_outlet_id_retur_fkey" FOREIGN KEY ("id_retur") REFERENCES "invoice_retur_produk"("id_retur") ON DELETE SET NULL ON UPDATE CASCADE;
