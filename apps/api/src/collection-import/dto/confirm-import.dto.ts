import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateBy,
  ValidateNested,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';
import {
  COIN_GRADES,
  IMPORT_MAX_ROWS,
  IMPORT_MAX_SUBMISSIONS,
  sanitizeIdentityField,
  type CoinGrade,
} from '@coin-collector/shared';

const MAX_YEAR = new Date().getFullYear() + 1; // computed once at module load, as in CreateCoinDto

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

// coinIds may be empty only when at least one submission is sent.
function NonEmptyUnlessSubmissions(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'nonEmptyUnlessSubmissions',
      validator: {
        validate: (value: unknown, args?: ValidationArguments): boolean => {
          if (!Array.isArray(value)) return false;
          if (value.length > 0) return true;
          const submissions = (args?.object as { submissions?: unknown } | undefined)?.submissions;
          return Array.isArray(submissions) && submissions.length > 0;
        },
        defaultMessage: () => 'coinIds must contain at least 1 element unless submissions are sent',
      },
    },
    options,
  );
}

export class ImportConfirmGradeDto {
  @ApiProperty({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  @IsUUID('4')
  coinId!: string;

  @ApiProperty({ enum: [...COIN_GRADES], example: 'VF' })
  @IsIn(COIN_GRADES)
  grade!: CoinGrade;
}

// An unmatched row added as the caller's own pending coin. Identity facts only: the global
// ValidationPipe's whitelist strips every other property.
export class ImportConfirmSubmissionDto {
  @ApiProperty({ example: 12, description: 'The row line in the uploaded file' })
  @IsInt()
  @Min(1)
  line!: number;

  @ApiProperty({ example: 'France' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  country!: string;

  @ApiProperty({ example: '1 Franc' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  denomination!: string;

  @ApiProperty({ example: 1960 })
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(MAX_YEAR)
  year!: number;

  // The `= ''` default is what normalises an omitted key (@Transform runs only for present keys).
  @ApiPropertyOptional({ example: 'A' })
  @Transform(({ value }) => sanitizeIdentityField(value))
  @IsString()
  mintMark: string = '';

  @ApiPropertyOptional({ example: 'Proof' })
  @Transform(({ value }) => sanitizeIdentityField(value))
  @IsString()
  variety: string = '';

  @ApiPropertyOptional({ enum: [...COIN_GRADES], example: 'VF' })
  @IsOptional()
  @IsIn(COIN_GRADES)
  grade?: CoinGrade;
}

export class ConfirmImportDto {
  @ApiProperty({
    type: [String],
    maxItems: IMPORT_MAX_ROWS,
    description: 'Coins to mark owned; may be empty only when submissions are sent',
    example: ['3fa85f64-5717-4562-b3fc-2c963f66afa6'],
  })
  @IsArray()
  @NonEmptyUnlessSubmissions()
  @ArrayMaxSize(IMPORT_MAX_ROWS)
  @IsUUID('4', { each: true })
  coinIds!: string[];

  // Only coins with a recognised grade are sent; omitted coins keep their current grade.
  @ApiProperty({
    type: [ImportConfirmGradeDto],
    required: false,
    maxItems: IMPORT_MAX_ROWS,
    description: 'Grades to set on the confirmed coins; each coinId must be one of coinIds, once',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(IMPORT_MAX_ROWS)
  @ValidateNested({ each: true })
  @Type(() => ImportConfirmGradeDto)
  grades?: ImportConfirmGradeDto[];

  @ApiProperty({
    type: [ImportConfirmSubmissionDto],
    required: false,
    maxItems: IMPORT_MAX_SUBMISSIONS,
    description: "Unmatched rows to add as the caller's own pending coins (identity facts only)",
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(IMPORT_MAX_SUBMISSIONS)
  @ValidateNested({ each: true })
  @Type(() => ImportConfirmSubmissionDto)
  submissions?: ImportConfirmSubmissionDto[];
}
