CREATE TABLE "pembayaran_invoice_idempotency_receipt" (
    "id_receipt" SERIAL NOT NULL,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "fingerprint" VARCHAR(64) NOT NULL,
    "response_snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pembayaran_invoice_idempotency_receipt_pkey" PRIMARY KEY ("id_receipt")
);

CREATE UNIQUE INDEX "pembayaran_invoice_idempotency_receipt_idempotency_key_key"
ON "pembayaran_invoice_idempotency_receipt"("idempotency_key");
