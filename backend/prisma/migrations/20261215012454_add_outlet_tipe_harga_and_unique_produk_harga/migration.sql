/*
  Warnings:

  - A unique constraint covering the columns `[id_produk,id_tipe_harga]` on the table `produk_harga` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "outlet" ADD COLUMN     "id_tipe_harga" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "produk_harga_id_produk_id_tipe_harga_key" ON "produk_harga"("id_produk", "id_tipe_harga");

-- AddForeignKey
ALTER TABLE "outlet" ADD CONSTRAINT "outlet_id_tipe_harga_fkey" FOREIGN KEY ("id_tipe_harga") REFERENCES "tipe_harga"("id_tipe_harga") ON DELETE RESTRICT ON UPDATE CASCADE;
