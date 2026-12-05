-- CreateEnum
CREATE TYPE "CoinSide" AS ENUM ('obverse', 'reverse');

-- CreateEnum
CREATE TYPE "CoinImageHalf" AS ENUM ('left', 'right');

-- AlterTable
ALTER TABLE "Coin" ADD COLUMN     "combinedImageLicense" TEXT,
ADD COLUMN     "combinedImageSource" TEXT,
ADD COLUMN     "combinedImageUrl" TEXT,
ADD COLUMN     "combinedObverseHalf" "CoinImageHalf" NOT NULL DEFAULT 'left',
ADD COLUMN     "defaultSide" "CoinSide" NOT NULL DEFAULT 'obverse',
ADD COLUMN     "obverseImageLicense" TEXT,
ADD COLUMN     "obverseImageSource" TEXT,
ADD COLUMN     "obverseImageUrl" TEXT,
ADD COLUMN     "reverseImageLicense" TEXT,
ADD COLUMN     "reverseImageSource" TEXT,
ADD COLUMN     "reverseImageUrl" TEXT;

-- Expand only: the old "imageUrl", "imageSource" and "imageLicense" columns stay (deprecated,
-- omitted from every Prisma read) until a follow-up contract migration drops them, together
-- with the coin_image_side function below.

-- Which side a photo URL shows, from its Commons file name. Mirrors
-- detectSide(commonsFileName(url)) in scripts/import-catalog (lib/image.ts, lib/image-match.ts):
--   * file name: the URL without its query and fragment, then the last path segment;
--   * percent-decoded as UTF-8, or left as it is when that fails (as decodeURIComponent throws);
--   * NFKC, lowercased, apostrophes removed, split on runs of non-letters/digits.
-- ICU collation keeps lowercasing and letter classes Unicode-correct whatever the database
-- locale (the existing obverse file starts with an uppercase Cyrillic "А").
-- Returns 'obverse', 'reverse', 'both' or 'unknown'; NULL for NULL.
CREATE OR REPLACE FUNCTION "coin_image_side"(url text) RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT
AS $$
DECLARE
  raw_name text;
  file_name text;
  decoded bytea := ''::bytea;
  i integer := 1;
  n integer;
  ch text;
  hex text;
  valid boolean := true;
  normalized text;
  tokens text[];
  has_reverse boolean;
  has_obverse boolean;
BEGIN
  raw_name := regexp_replace(regexp_replace(url, '[?#].*$', ''), '^.*/', '');
  n := char_length(raw_name);

  WHILE i <= n LOOP
    ch := substr(raw_name, i, 1);
    IF ch = '%' THEN
      hex := substr(raw_name, i + 1, 2);
      IF hex ~ '^[0-9A-Fa-f]{2}$' THEN
        decoded := decoded || decode(hex, 'hex');
        i := i + 3;
      ELSE
        valid := false;
        EXIT;
      END IF;
    ELSE
      decoded := decoded || convert_to(ch, 'UTF8');
      i := i + 1;
    END IF;
  END LOOP;

  file_name := raw_name;
  IF valid THEN
    BEGIN
      file_name := convert_from(decoded, 'UTF8');
    EXCEPTION WHEN OTHERS THEN
      file_name := raw_name;
    END;
  END IF;

  normalized := lower(normalize(file_name, NFKC) COLLATE "und-x-icu");
  normalized := translate(normalized, '''’ʼ', '');
  tokens := regexp_split_to_array(normalized COLLATE "und-x-icu", '[^[:alnum:]]+');

  has_reverse := tokens && ARRAY['reverse', 'rev', 'revers', 'реверс']::text[];
  has_obverse := tokens && ARRAY['obverse', 'obv', 'avers', 'аверс']::text[];

  IF has_reverse AND has_obverse THEN
    RETURN 'both';
  ELSIF has_reverse THEN
    RETURN 'reverse';
  ELSIF has_obverse THEN
    RETURN 'obverse';
  END IF;
  RETURN 'unknown';
END;
$$;

-- Copy the existing single photo to a side (R6): an obverse file name goes to the obverse,
-- every other photo to the reverse. Source and licence are copied as they are.
UPDATE "Coin"
SET "obverseImageUrl" = "imageUrl",
    "obverseImageSource" = "imageSource",
    "obverseImageLicense" = "imageLicense"
WHERE "imageUrl" IS NOT NULL AND "coin_image_side"("imageUrl") = 'obverse';

UPDATE "Coin"
SET "reverseImageUrl" = "imageUrl",
    "reverseImageSource" = "imageSource",
    "reverseImageLicense" = "imageLicense"
WHERE "imageUrl" IS NOT NULL AND "coin_image_side"("imageUrl") <> 'obverse';

-- Design series show their reverse first (R4). Same (country, denomination, name) as the
-- catalog fixtures with a file-level "defaultSide": "reverse"; a spec checks the two lists match.
UPDATE "Coin"
SET "defaultSide" = 'reverse'
WHERE status = 'approved'
  AND (country, denomination, name) IN (
    ('USA', 'Quarter', '50 State Quarters'),
    ('USA', 'Quarter', 'DC and US Territories Quarters'),
    ('USA', 'Quarter', 'America the Beautiful Quarters'),
    ('USA', 'Quarter', 'American Women Quarters'),
    ('USA', 'Quarter', 'Semiquincentennial Quarters'),
    ('USA', 'Quarter', 'Washington Crossing the Delaware Quarter'),
    ('USA', 'Dollar', 'Presidential Dollars'),
    ('USA', 'Dollar', 'American Innovation Dollars'),
    ('USA', 'Dollar', 'Sacagawea and Native American Dollars'),
    ('USA', 'Cent', 'Lincoln Bicentennial Cent'),
    ('Ukraine', '1 Hryvnia', 'Ukraine Commemorative 1 Hryvnia'),
    ('Ukraine', '10 Hryvnias', 'Ukraine Commemorative 10 Hryvnias')
  );
