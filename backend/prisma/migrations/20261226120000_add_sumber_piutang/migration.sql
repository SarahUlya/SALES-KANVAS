CREATE TYPE "sumber_piutang" AS ENUM (
    'INVOICE_AWAL',
    'PEMBAYARAN',
    'RETUR',
    'MANUAL'
);

ALTER TABLE "kartu_piutang_outlet"
    ADD COLUMN "sumber" "sumber_piutang";
