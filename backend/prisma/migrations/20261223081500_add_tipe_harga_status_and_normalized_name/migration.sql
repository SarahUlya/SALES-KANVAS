ALTER TABLE "tipe_harga"
ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT false;

UPDATE "tipe_harga"
SET "is_active" = true
WHERE lower(
  regexp_replace(
    regexp_replace("nama_tipe", '^[[:space:]]+|[[:space:]]+$', '', 'g'),
    '[[:space:]]+',
    ' ',
    'g'
  )
) IN ('normal', 'promo', 'member', 'sumbangan');

-- Prisma schema cannot represent this normalized expression index; preserve it in later migrations.
CREATE UNIQUE INDEX "tipe_harga_nama_tipe_normalized_key"
ON "tipe_harga" (
  lower(
    regexp_replace(
      regexp_replace("nama_tipe", '^[[:space:]]+|[[:space:]]+$', '', 'g'),
      '[[:space:]]+',
      ' ',
      'g'
    )
  )
);
