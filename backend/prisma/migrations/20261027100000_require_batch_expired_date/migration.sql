DO $$
DECLARE
    batches_without_expiration INTEGER[];
BEGIN
    SELECT ARRAY_AGG("id_batch" ORDER BY "id_batch")
    INTO batches_without_expiration
    FROM "batch_produk"
    WHERE "expired_date" IS NULL;

    IF batches_without_expiration IS NOT NULL THEN
        RAISE EXCEPTION
            'Cannot require batch_produk.expired_date: set dates for batch IDs %',
            batches_without_expiration;
    END IF;
END $$;

ALTER TABLE "batch_produk"
ALTER COLUMN "expired_date" SET NOT NULL;
