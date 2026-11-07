-- AlterTable
ALTER TABLE "kasbon_operasional" ADD COLUMN     "id_rencana" INTEGER;

-- AlterTable
ALTER TABLE "kasbon_produk" ADD COLUMN     "id_rencana" INTEGER;

-- AddForeignKey
ALTER TABLE "kasbon_produk" ADD CONSTRAINT "kasbon_produk_id_rencana_fkey" FOREIGN KEY ("id_rencana") REFERENCES "rencana_kanvas"("id_rencana") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kasbon_operasional" ADD CONSTRAINT "kasbon_operasional_id_rencana_fkey" FOREIGN KEY ("id_rencana") REFERENCES "rencana_kanvas"("id_rencana") ON DELETE SET NULL ON UPDATE CASCADE;
