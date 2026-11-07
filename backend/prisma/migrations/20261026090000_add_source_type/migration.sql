CREATE TYPE "SourceTypeProdukIn" AS ENUM (
    'PRODUKSI',
    'SALES_KANVAS',
    'TOKO'
);

CREATE TYPE "SourceTypeProdukOut" AS ENUM (
    'TOKO',
    'SALES_COUNTER',
    'SALES_KANVAS'
);

ALTER TABLE "produk_in"
    ADD COLUMN "source_type" "SourceTypeProdukIn";

ALTER TABLE "produk_out"
    ADD COLUMN "source_type" "SourceTypeProdukOut";
