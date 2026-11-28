/*
  Warnings:

  - Made the column `id_outlet` on table `invoice_retur_produk` required. This step will fail if there are existing NULL values in that column.
  - Made the column `jenis_transaksi` on table `invoice_retur_produk` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "invoice_retur_produk" DROP CONSTRAINT "invoice_retur_produk_id_outlet_fkey";

-- AlterTable
ALTER TABLE "invoice_retur_produk" ALTER COLUMN "id_outlet" SET NOT NULL,
ALTER COLUMN "jenis_transaksi" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "invoice_retur_produk" ADD CONSTRAINT "invoice_retur_produk_id_outlet_fkey" FOREIGN KEY ("id_outlet") REFERENCES "outlet"("id_outlet") ON DELETE RESTRICT ON UPDATE CASCADE;
