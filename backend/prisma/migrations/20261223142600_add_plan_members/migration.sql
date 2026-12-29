-- Create the Plan membership table while retaining rencana_kanvas.id_karyawan
-- for the temporary compatibility period.
CREATE TABLE "rencana_kanvas_karyawan" (
    "id_rencana" INTEGER NOT NULL,
    "id_karyawan" INTEGER NOT NULL,
    "role" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT false
);

ALTER TABLE "rencana_kanvas_karyawan"
ADD CONSTRAINT "rencana_kanvas_karyawan_id_rencana_fkey"
FOREIGN KEY ("id_rencana") REFERENCES "rencana_kanvas"("id_rencana")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "rencana_kanvas_karyawan"
ADD CONSTRAINT "rencana_kanvas_karyawan_id_karyawan_fkey"
FOREIGN KEY ("id_karyawan") REFERENCES "karyawan"("id_karyawan")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "rencana_kanvas_karyawan_id_rencana_id_karyawan_key"
ON "rencana_kanvas_karyawan"("id_rencana", "id_karyawan");

CREATE INDEX "rencana_kanvas_karyawan_id_karyawan_idx"
ON "rencana_kanvas_karyawan"("id_karyawan");

INSERT INTO "rencana_kanvas_karyawan" (
    "id_rencana",
    "id_karyawan",
    "role",
    "is_primary"
)
SELECT
    "id_rencana",
    "id_karyawan",
    NULL,
    true
FROM "rencana_kanvas"
ON CONFLICT ("id_rencana", "id_karyawan") DO NOTHING;

-- PostgreSQL supports partial unique indexes. Prisma schema does not model
-- this predicate, so preserve this index in future migrations.
CREATE UNIQUE INDEX "rencana_kanvas_karyawan_one_primary_per_plan_key"
ON "rencana_kanvas_karyawan"("id_rencana")
WHERE "is_primary" = true;
