CREATE TYPE "JenisMutasiStokSales" AS ENUM ('MASUK', 'KELUAR');

CREATE TABLE "stok_sales" (
    "id_stok_sales" SERIAL NOT NULL,
    "id_rencana" INTEGER NOT NULL,
    "id_batch" INTEGER NOT NULL,
    "stok" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stok_sales_pkey" PRIMARY KEY ("id_stok_sales"),
    CONSTRAINT "stok_sales_stok_nonnegative_check" CHECK ("stok" >= 0)
);

CREATE UNIQUE INDEX "stok_sales_id_rencana_id_batch_key"
ON "stok_sales"("id_rencana", "id_batch");

ALTER TABLE "stok_sales"
ADD CONSTRAINT "stok_sales_id_rencana_fkey"
FOREIGN KEY ("id_rencana") REFERENCES "rencana_kanvas"("id_rencana")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "stok_sales"
ADD CONSTRAINT "stok_sales_id_batch_fkey"
FOREIGN KEY ("id_batch") REFERENCES "batch_produk"("id_batch")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "mutasi_stok_sales" (
    "id_mutasi_stok_sales" SERIAL NOT NULL,
    "id_rencana" INTEGER NOT NULL,
    "id_batch" INTEGER NOT NULL,
    "jenis" "JenisMutasiStokSales" NOT NULL,
    "qty" INTEGER NOT NULL,
    "id_detail_out" INTEGER,
    "id_detail_invoice" INTEGER,
    "reversal_of_id" INTEGER,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "keterangan" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mutasi_stok_sales_pkey" PRIMARY KEY ("id_mutasi_stok_sales"),
    CONSTRAINT "mutasi_stok_sales_qty_positive_check" CHECK ("qty" > 0),
    CONSTRAINT "mutasi_stok_sales_reversal_not_self_check"
    CHECK (
        "reversal_of_id" IS NULL
        OR "reversal_of_id" <> "id_mutasi_stok_sales"
    ),
    CONSTRAINT "mutasi_stok_sales_source_kind_check" CHECK (
        (
            "reversal_of_id" IS NULL
            AND (
                ("jenis" = 'MASUK' AND "id_detail_out" IS NOT NULL AND "id_detail_invoice" IS NULL)
                OR
                ("jenis" = 'KELUAR' AND "id_detail_out" IS NULL AND "id_detail_invoice" IS NOT NULL)
            )
        )
        OR
        (
            "reversal_of_id" IS NOT NULL
            AND "id_detail_out" IS NULL
            AND "id_detail_invoice" IS NULL
        )
    )
);

CREATE UNIQUE INDEX "mutasi_stok_sales_idempotency_key_key"
ON "mutasi_stok_sales"("idempotency_key");

CREATE INDEX "mutasi_stok_sales_id_rencana_id_batch_created_at_idx"
ON "mutasi_stok_sales"("id_rencana", "id_batch", "created_at");

CREATE INDEX "mutasi_stok_sales_id_detail_out_idx"
ON "mutasi_stok_sales"("id_detail_out");

CREATE INDEX "mutasi_stok_sales_id_detail_invoice_idx"
ON "mutasi_stok_sales"("id_detail_invoice");

CREATE INDEX "mutasi_stok_sales_reversal_of_id_idx"
ON "mutasi_stok_sales"("reversal_of_id");

ALTER TABLE "mutasi_stok_sales"
ADD CONSTRAINT "mutasi_stok_sales_id_rencana_id_batch_fkey"
FOREIGN KEY ("id_rencana", "id_batch")
REFERENCES "stok_sales"("id_rencana", "id_batch")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "mutasi_stok_sales"
ADD CONSTRAINT "mutasi_stok_sales_id_detail_out_fkey"
FOREIGN KEY ("id_detail_out") REFERENCES "detail_produk_out"("id_detail_out")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "mutasi_stok_sales"
ADD CONSTRAINT "mutasi_stok_sales_id_detail_invoice_fkey"
FOREIGN KEY ("id_detail_invoice") REFERENCES "detail_invoice_outlet"("id_detail_invoice")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "mutasi_stok_sales"
ADD CONSTRAINT "mutasi_stok_sales_reversal_of_id_fkey"
FOREIGN KEY ("reversal_of_id") REFERENCES "mutasi_stok_sales"("id_mutasi_stok_sales")
ON DELETE RESTRICT ON UPDATE CASCADE;
