DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "mutasi_stok_sales"
        WHERE "reversal_of_id" IS NOT NULL
        GROUP BY "reversal_of_id"
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Cannot enforce one reversal per MutasiStokSales: duplicate reversals already exist';
    END IF;
END;
$$;

CREATE TYPE "StatusProdukIn" AS ENUM ('POSTED', 'BATAL');

ALTER TABLE "produk_in"
ADD COLUMN "status" "StatusProdukIn" NOT NULL DEFAULT 'POSTED';

ALTER TABLE "detail_produk_out"
ADD CONSTRAINT "detail_produk_out_id_detail_out_id_produk_id_batch_key"
UNIQUE ("id_detail_out", "id_produk", "id_batch");

ALTER TABLE "detail_produk_in"
ADD COLUMN "id_detail_out" INTEGER;

CREATE INDEX "detail_produk_in_id_detail_out_idx"
ON "detail_produk_in"("id_detail_out");

ALTER TABLE "detail_produk_in"
ADD CONSTRAINT "detail_produk_in_id_detail_out_id_produk_id_batch_fkey"
FOREIGN KEY ("id_detail_out", "id_produk", "id_batch")
REFERENCES "detail_produk_out"("id_detail_out", "id_produk", "id_batch")
ON DELETE RESTRICT
ON UPDATE CASCADE;

ALTER TABLE "mutasi_batch"
ADD COLUMN "id_detail_in" INTEGER,
ADD COLUMN "reversal_of_id" INTEGER;

CREATE INDEX "mutasi_batch_id_detail_in_idx"
ON "mutasi_batch"("id_detail_in");

CREATE UNIQUE INDEX "mutasi_batch_reversal_of_id_key"
ON "mutasi_batch"("reversal_of_id");

ALTER TABLE "mutasi_batch"
ADD CONSTRAINT "mutasi_batch_reversal_not_self_check"
CHECK ("reversal_of_id" IS NULL OR "reversal_of_id" <> "id_mutasi");

ALTER TABLE "mutasi_batch"
ADD CONSTRAINT "mutasi_batch_id_detail_in_fkey"
FOREIGN KEY ("id_detail_in") REFERENCES "detail_produk_in"("id_detail_in")
ON DELETE RESTRICT
ON UPDATE CASCADE;

ALTER TABLE "mutasi_batch"
ADD CONSTRAINT "mutasi_batch_reversal_of_id_fkey"
FOREIGN KEY ("reversal_of_id") REFERENCES "mutasi_batch"("id_mutasi")
ON DELETE RESTRICT
ON UPDATE CASCADE;

ALTER TABLE "mutasi_stok_sales"
ADD COLUMN "id_detail_in" INTEGER;

ALTER TABLE "mutasi_stok_sales"
DROP CONSTRAINT "mutasi_stok_sales_source_kind_check";

ALTER TABLE "mutasi_stok_sales"
ADD CONSTRAINT "mutasi_stok_sales_source_kind_check" CHECK (
    (
        "reversal_of_id" IS NULL
        AND (
            (
                "jenis" = 'MASUK'
                AND "id_detail_out" IS NOT NULL
                AND "id_detail_invoice" IS NULL
                AND "id_detail_in" IS NULL
            )
            OR
            (
                "jenis" = 'KELUAR'
                AND "id_detail_out" IS NULL
                AND (
                    (
                        "id_detail_invoice" IS NOT NULL
                        AND "id_detail_in" IS NULL
                    )
                    OR
                    (
                        "id_detail_invoice" IS NULL
                        AND "id_detail_in" IS NOT NULL
                    )
                )
            )
        )
    )
    OR
    (
        "reversal_of_id" IS NOT NULL
        AND "id_detail_out" IS NULL
        AND "id_detail_invoice" IS NULL
        AND "id_detail_in" IS NULL
    )
);

CREATE INDEX "mutasi_stok_sales_id_detail_in_idx"
ON "mutasi_stok_sales"("id_detail_in");

DROP INDEX "mutasi_stok_sales_reversal_of_id_idx";

CREATE UNIQUE INDEX "mutasi_stok_sales_reversal_of_id_key"
ON "mutasi_stok_sales"("reversal_of_id");

ALTER TABLE "mutasi_stok_sales"
ADD CONSTRAINT "mutasi_stok_sales_id_detail_in_fkey"
FOREIGN KEY ("id_detail_in") REFERENCES "detail_produk_in"("id_detail_in")
ON DELETE RESTRICT
ON UPDATE CASCADE;
