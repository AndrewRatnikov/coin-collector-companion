-- Contract step of 20261203230000_add_coin_sides: drop the old single-photo columns, which that
-- migration copied into the per-side columns and no code has read or written since.
ALTER TABLE "Coin" DROP COLUMN "imageLicense",
DROP COLUMN "imageSource",
DROP COLUMN "imageUrl";

-- Only add_coin_sides used this function. Written by hand: Prisma's diff doesn't see functions.
DROP FUNCTION "coin_image_side"(text);
