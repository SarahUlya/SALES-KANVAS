/*
  Warnings:

  - A unique constraint covering the columns `[id_pembayaran]` on the table `kartu_piutang_outlet` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "kartu_piutang_outlet" ADD COLUMN     "id_pembayaran" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "kartu_piutang_outlet_id_pembayaran_key" ON "kartu_piutang_outlet"("id_pembayaran");

-- AddForeignKey
ALTER TABLE "kartu_piutang_outlet" ADD CONSTRAINT "kartu_piutang_outlet_id_pembayaran_fkey" FOREIGN KEY ("id_pembayaran") REFERENCES "pembayaran_invoice"("id_pembayaran") ON DELETE RESTRICT ON UPDATE CASCADE;
