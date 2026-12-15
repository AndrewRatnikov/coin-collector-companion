import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Validate,
  ValidateIf,
  ValidatorConstraint,
} from 'class-validator';
import type { ValidationArguments, ValidatorConstraintInterface } from 'class-validator';
import {
  DATA_REPORT_CATEGORIES,
  DATA_REPORT_LIMITS,
  dataReportMaxYear,
  isDataReportSourceUrl,
  type DataReportCategory,
} from '@coin-collector/shared';

// Trims a string; an empty result means "no value" (undefined). Anything else is left for the
// type rules to reject. Note that @Transform only runs when the key is present.
const trimToUndefined = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  return text === '' ? undefined : text;
};

const DIGITS = /^\d+$/;

/** Why a suggested value is wrong for the category (R4), or null when it is fine. Every message starts with the field name. */
function suggestedValueProblem(category: unknown, value: unknown): string | null {
  if (typeof value !== 'string') return 'suggestedValue must be a string';
  switch (category as DataReportCategory) {
    case 'mintage':
      return DIGITS.test(value) && Number(value) <= DATA_REPORT_LIMITS.mintageMax
        ? null
        : `suggestedValue must be a whole number from 0 to ${DATA_REPORT_LIMITS.mintageMax}`;
    case 'year': {
      const max = dataReportMaxYear();
      return DIGITS.test(value) && Number(value) >= DATA_REPORT_LIMITS.yearMin && Number(value) <= max
        ? null
        : `suggestedValue must be a year from ${DATA_REPORT_LIMITS.yearMin} to ${max}`;
    }
    case 'key_date':
      return value === 'yes' || value === 'no' ? null : 'suggestedValue must be yes or no';
    case 'mint_mark':
      return lengthProblem(value, DATA_REPORT_LIMITS.mintMarkMaxLength);
    case 'specs':
      return lengthProblem(value, DATA_REPORT_LIMITS.specsMaxLength);
    case 'duplicate':
      return lengthProblem(value, DATA_REPORT_LIMITS.duplicateMaxLength);
    default:
      return 'suggestedValue is not allowed for this category';
  }
}

function lengthProblem(value: string, max: number): string | null {
  return value.length <= max ? null : `suggestedValue must be shorter than or equal to ${max} characters`;
}

@ValidatorConstraint({ name: 'suggestedValueForCategory' })
class SuggestedValueForCategory implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    return suggestedValueProblem((args.object as CreateDataReportDto).category, value) === null;
  }

  defaultMessage(args: ValidationArguments): string {
    return suggestedValueProblem((args.object as CreateDataReportDto).category, args.value) ?? 'suggestedValue is invalid';
  }
}

@ValidatorConstraint({ name: 'dataReportSourceUrl' })
class DataReportSourceUrl implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'string' && isDataReportSourceUrl(value);
  }

  defaultMessage(): string {
    return 'sourceUrl must be an http or https link';
  }
}

export class CreateDataReportDto {
  @ApiProperty({ enum: [...DATA_REPORT_CATEGORIES], example: 'mintage' })
  @IsIn(DATA_REPORT_CATEGORIES)
  category!: DataReportCategory;

  // The correct value (R4). Its rule depends on the category; a category with no field takes none.
  @ApiPropertyOptional({ example: '484000' })
  @Transform(trimToUndefined)
  @IsOptional()
  @Validate(SuggestedValueForCategory)
  suggestedValue?: string;

  @ApiPropertyOptional({ example: 'https://example.com/mintage-report' })
  @Transform(trimToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(DATA_REPORT_LIMITS.sourceUrlMaxLength)
  @Validate(DataReportSourceUrl)
  sourceUrl?: string;

  // Optional, except for "other", where it is the whole report. @ValidateIf (not @IsOptional) so
  // the rule also runs when the key is absent, which @Transform alone would never see.
  @ApiPropertyOptional({ example: 'The mint report says 500,000.' })
  @Transform(trimToUndefined)
  @ValidateIf((o: CreateDataReportDto) => o.category === 'other' || (o.note !== undefined && o.note !== null))
  @IsString()
  @IsNotEmpty({ message: 'note is required for this category' })
  @MaxLength(DATA_REPORT_LIMITS.noteMaxLength)
  note?: string;
}
