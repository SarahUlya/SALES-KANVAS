-- CreateTable
CREATE TABLE "sales_kanvas_visit" (
    "id_visit" SERIAL NOT NULL,
    "id_outlet" INTEGER NOT NULL,
    "tanggal" DATE NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "catatan" VARCHAR(255),
    "idempotency_key" VARCHAR(128),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "id_user" INTEGER NOT NULL,
    "ip" TEXT NOT NULL,

    CONSTRAINT "sales_kanvas_visit_pkey" PRIMARY KEY ("id_visit")
);

-- CreateIndex
CREATE UNIQUE INDEX "sales_kanvas_visit_idempotency_key_key" ON "sales_kanvas_visit"("idempotency_key");

-- CreateIndex
CREATE INDEX "sales_kanvas_visit_tanggal_idx" ON "sales_kanvas_visit"("tanggal");

-- AddForeignKey
ALTER TABLE "sales_kanvas_visit" ADD CONSTRAINT "sales_kanvas_visit_id_outlet_fkey" FOREIGN KEY ("id_outlet") REFERENCES "outlet"("id_outlet") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_kanvas_visit" ADD CONSTRAINT "sales_kanvas_visit_id_user_fkey" FOREIGN KEY ("id_user") REFERENCES "user"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;
