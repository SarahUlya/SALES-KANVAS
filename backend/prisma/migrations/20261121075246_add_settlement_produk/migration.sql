-- CreateTable
CREATE TABLE "settlement_produk" (
    "id_settlement" SERIAL NOT NULL,
    "id_rencana" INTEGER NOT NULL,
    "tanggal" DATE NOT NULL,
    "catatan" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlement_produk_pkey" PRIMARY KEY ("id_settlement")
);

-- CreateTable
CREATE TABLE "detail_settlement_produk" (
    "id_detail_settlement" SERIAL NOT NULL,
    "id_settlement" INTEGER NOT NULL,
    "id_produk" INTEGER NOT NULL,
    "qty_kasbon" INTEGER NOT NULL,
    "qty_tunai" INTEGER NOT NULL,
    "qty_kredit" INTEGER NOT NULL,
    "qty_sample" INTEGER NOT NULL,
    "qty_sisa_teoritis" INTEGER NOT NULL,
    "qty_sisa_aktual" INTEGER NOT NULL,
    "selisih" INTEGER NOT NULL,
    "catatan" VARCHAR(255),

    CONSTRAINT "detail_settlement_produk_pkey" PRIMARY KEY ("id_detail_settlement")
);

-- CreateIndex
CREATE UNIQUE INDEX "settlement_produk_id_rencana_key" ON "settlement_produk"("id_rencana");

-- CreateIndex
CREATE UNIQUE INDEX "detail_settlement_produk_id_settlement_id_produk_key" ON "detail_settlement_produk"("id_settlement", "id_produk");

-- AddForeignKey
ALTER TABLE "settlement_produk" ADD CONSTRAINT "settlement_produk_id_rencana_fkey" FOREIGN KEY ("id_rencana") REFERENCES "rencana_kanvas"("id_rencana") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detail_settlement_produk" ADD CONSTRAINT "detail_settlement_produk_id_settlement_fkey" FOREIGN KEY ("id_settlement") REFERENCES "settlement_produk"("id_settlement") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detail_settlement_produk" ADD CONSTRAINT "detail_settlement_produk_id_produk_fkey" FOREIGN KEY ("id_produk") REFERENCES "produk"("id_produk") ON DELETE RESTRICT ON UPDATE CASCADE;
