-- Create enum khusus status kasbon
CREATE TYPE "StatusKasbon" AS ENUM (
  'DRAFT',
  'DISETUJUI',
  'BATAL',
  'REVISI'
);

-- Ubah tipe status kasbon operasional tanpa menghapus data
ALTER TABLE "kasbon_operasional"
  ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "kasbon_operasional"
  ALTER COLUMN "status" TYPE "StatusKasbon"
  USING (UPPER(BTRIM("status")))::"StatusKasbon";

ALTER TABLE "kasbon_operasional"
  ALTER COLUMN "status" SET DEFAULT 'DRAFT';

-- Ubah tipe status kasbon produk tanpa menghapus data
ALTER TABLE "kasbon_produk"
  ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "kasbon_produk"
  ALTER COLUMN "status" TYPE "StatusKasbon"
  USING (UPPER(BTRIM("status")))::"StatusKasbon";

ALTER TABLE "kasbon_produk"
  ALTER COLUMN "status" SET DEFAULT 'DRAFT';