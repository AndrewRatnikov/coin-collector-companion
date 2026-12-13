import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, Min, ValidateBy, ValidateIf } from 'class-validator';
import {
  MAX_COPIES,
  NOTE_MAX_LENGTH,
  OWNERSHIP_CURRENCIES,
  PRICE_PATTERN,
  cleanOwnershipNote,
} from '@coin-collector/shared';

// Property decorators for the four ownership details, shared by the single-coin PATCH DTO and
// the import confirm DTOs. Formats and ranges only: the price-with-currency rules that depend
// on the stored row live in the services.

export interface OwnershipFieldOptions {
  /**
   * Import confirm: null (and, for the note, a blank text) counts as absent, so nothing is ever
   * cleared. PATCH: null clears the price, currency and note, and is a 400 for the quantity.
   */
  nullIsAbsent?: boolean;
}

/** Whole number from 1 to MAX_COPIES. */
export function IsOwnershipQuantity(options: OwnershipFieldOptions = {}): PropertyDecorator {
  return applyDecorators(
    // @IsOptional() would also skip null, which the PATCH must reject.
    options.nullIsAbsent ? IsOptional() : ValidateIf((_object: unknown, value: unknown) => value !== undefined),
    IsInt(),
    Min(1),
    Max(MAX_COPIES),
  );
}

/** A 2-decimal string matching PRICE_PATTERN ('0.00' to '99999999.99'), or null. */
export function IsOwnershipPrice(): PropertyDecorator {
  return applyDecorators(IsOptional(), IsString(), Matches(PRICE_PATTERN));
}

/** One of OWNERSHIP_CURRENCIES, or null. */
export function IsOwnershipCurrency(): PropertyDecorator {
  return applyDecorators(IsOptional(), IsIn(OWNERSHIP_CURRENCIES));
}

// R8: the limit counts JavaScript string length after clean-up (class-validator's MaxLength
// counts a surrogate pair as one character).
function NoteLength(): PropertyDecorator {
  return ValidateBy({
    name: 'noteLength',
    validator: {
      validate: (value: unknown): boolean => typeof value === 'string' && value.length <= NOTE_MAX_LENGTH,
      defaultMessage: () => `note must be at most ${NOTE_MAX_LENGTH} characters`,
    },
  });
}

/** Plain text, cleaned with cleanOwnershipNote before the length check; at most NOTE_MAX_LENGTH. */
export function IsOwnershipNote(options: OwnershipFieldOptions = {}): PropertyDecorator {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) => {
      if (typeof value !== 'string') return options.nullIsAbsent && value === null ? undefined : value;
      const cleaned = cleanOwnershipNote(value);
      return options.nullIsAbsent && cleaned === '' ? undefined : cleaned;
    }),
    IsOptional(),
    IsString(),
    NoteLength(),
  );
}
