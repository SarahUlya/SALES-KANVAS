ALTER TABLE "mutasi_batch"
ADD COLUMN "id_produk_out" INTEGER;

CREATE INDEX "mutasi_batch_id_produk_out_idx"
ON "mutasi_batch"("id_produk_out");

ALTER TABLE "mutasi_batch"
ADD CONSTRAINT "mutasi_batch_id_produk_out_fkey"
FOREIGN KEY ("id_produk_out") REFERENCES "produk_out"("id_produk_out")
ON DELETE SET NULL
ON UPDATE CASCADE;
