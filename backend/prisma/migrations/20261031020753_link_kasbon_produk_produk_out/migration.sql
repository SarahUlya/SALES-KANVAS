/*
  Warnings:

  - A unique constraint covering the columns `[id_rencana]` on the table `kasbon_operasional` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[id_rencana]` on the table `kasbon_produk` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[id_kasbon_produk]` on the table `produk_out` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "produk_out" ADD COLUMN     "id_kasbon_produk" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "kasbon_operasional_id_rencana_key" ON "kasbon_operasional"("id_rencana");

-- CreateIndex
CREATE UNIQUE INDEX "kasbon_produk_id_rencana_key" ON "kasbon_produk"("id_rencana");

-- CreateIndex
CREATE UNIQUE INDEX "produk_out_id_kasbon_produk_key" ON "produk_out"("id_kasbon_produk");

-- AddForeignKey
ALTER TABLE "produk_out" ADD CONSTRAINT "produk_out_id_kasbon_produk_fkey" FOREIGN KEY ("id_kasbon_produk") REFERENCES "kasbon_produk"("id_kasbon_produk") ON DELETE SET NULL ON UPDATE CASCADE;
