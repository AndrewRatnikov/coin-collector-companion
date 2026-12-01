import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import {
  DEFAULT_PUBLIC_SET_SORT,
  PUBLIC_SET_ORIGINS,
  PUBLIC_SET_SORTS,
  type PublicSetOrigin,
  type PublicSetSort,
} from '@coin-collector/shared';

export class FindPublicSetsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit: number = 20;

  // Case-insensitive name search. Not trimmed here (@Transform doesn't run for an absent key);
  // SetsService trims it and ignores a blank value.
  @ApiPropertyOptional({ example: 'wheat' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: [...PUBLIC_SET_ORIGINS] })
  @IsOptional()
  @IsIn(PUBLIC_SET_ORIGINS)
  origin?: PublicSetOrigin;

  // A class-field initializer, not @Transform: @Transform doesn't run for an absent key.
  @ApiPropertyOptional({ enum: [...PUBLIC_SET_SORTS], default: DEFAULT_PUBLIC_SET_SORT })
  @IsOptional()
  @IsIn(PUBLIC_SET_SORTS)
  sort: PublicSetSort = DEFAULT_PUBLIC_SET_SORT;
}
