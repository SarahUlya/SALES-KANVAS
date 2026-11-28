-- 1. Tambahkan enum kondisi stok sales
CREATE TYPE "KondisiStokSales" AS ENUM ('NORMAL', 'RETUR');

-- 2. Tambahkan kondisi pada stok dan mutasi.
-- Data lama otomatis dianggap NORMAL.
ALTER TABLE "stok_sales"
ADD COLUMN "kondisi" "KondisiStokSales" NOT NULL DEFAULT 'NORMAL';

ALTER TABLE "mutasi_stok_sales"
ADD COLUMN "kondisi" "KondisiStokSales" NOT NULL DEFAULT 'NORMAL';

-- 3. Tambahkan relasi Plan pada retur sebagai nullable dahulu.
ALTER TABLE "invoice_retur_produk"
ADD COLUMN "id_rencana" INTEGER;

-- 4. Backfill Plan dari invoice lama.
UPDATE "invoice_retur_produk" AS r
SET "id_rencana" = i."id_rencana"
FROM "invoice_outlet" AS i
WHERE r."id_invoice" = i."id_invoice";

-- 5. Wajibkan id_rencana setelah backfill.
ALTER TABLE "invoice_retur_produk"
ALTER COLUMN "id_rencana" SET NOT NULL;

ALTER TABLE "invoice_retur_produk"
ADD CONSTRAINT "invoice_retur_produk_id_rencana_fkey"
FOREIGN KEY ("id_rencana")
REFERENCES "rencana_kanvas"("id_rencana")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- 6. Tambahkan referensi mutasi ke detail retur.
ALTER TABLE "mutasi_stok_sales"
ADD COLUMN "id_detail_retur" INTEGER;

ALTER TABLE "mutasi_stok_sales"
ADD CONSTRAINT "mutasi_stok_sales_id_detail_retur_fkey"
FOREIGN KEY ("id_detail_retur")
REFERENCES "detail_invoice_retur_produk"("id_detail_retur")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- 7. Hapus foreign key lama sebelum menghapus unique index lama.
ALTER TABLE "mutasi_stok_sales"
DROP CONSTRAINT "mutasi_stok_sales_id_rencana_id_batch_fkey";

-- 8. Ubah unique StokSales agar NORMAL dan RETUR
-- dapat memiliki baris stok terpisah pada Plan dan batch yang sama.
DROP INDEX "stok_sales_id_rencana_id_batch_key";

CREATE UNIQUE INDEX "stok_sales_id_rencana_id_batch_kondisi_key"
ON "stok_sales"("id_rencana", "id_batch", "kondisi");

ALTER TABLE "mutasi_stok_sales"
ADD CONSTRAINT "mutasi_stok_sales_id_rencana_id_batch_kondisi_fkey"
FOREIGN KEY ("id_rencana", "id_batch", "kondisi")
REFERENCES "stok_sales"("id_rencana", "id_batch", "kondisi")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- 9. Sesuaikan index riwayat mutasi dengan kondisi stok.
DROP INDEX "mutasi_stok_sales_id_rencana_id_batch_created_at_idx";

CREATE INDEX "mutasi_stok_sales_id_rencana_id_batch_kondisi_created_at_idx"
ON "mutasi_stok_sales"("id_rencana", "id_batch", "kondisi", "created_at");
