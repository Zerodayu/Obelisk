-- NOTE: F01 curriculum-map fields on CLOs — nullable, fall back to no Bloom's level / 70.00 target.
ALTER TABLE "clo" ADD COLUMN "blooms_level" TEXT;
ALTER TABLE "clo" ADD COLUMN "target_attainment_pct" DECIMAL(5, 2);
