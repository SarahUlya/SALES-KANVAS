-- AlterTable
ALTER TABLE "invoice_outlet" ADD COLUMN "idempotency_key" VARCHAR(128);

-- CreateIndex
CREATE UNIQUE INDEX "invoice_outlet_idempotency_key_key" ON "invoice_outlet"("idempotency_key");
