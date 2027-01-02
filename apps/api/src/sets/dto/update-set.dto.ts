import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, ValidateIf } from 'class-validator';
import { COIN_GRADES, type CoinGrade } from '@coin-collector/shared';

export class UpdateSetDto {
  @ApiPropertyOptional({ example: 'My Renamed Set' })
  // Not @IsOptional(): that would let `name: null` through to a NOT NULL column.
  @ValidateIf((o: UpdateSetDto) => o.name !== undefined)
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ApiPropertyOptional({
    enum: [...COIN_GRADES],
    nullable: true,
    description: 'Owner-only goal; null clears it.',
  })
  @IsOptional()
  @IsIn(COIN_GRADES)
  minGrade?: CoinGrade | null;

  @ApiPropertyOptional({
    example: true,
    description: "Owner-only switch; true leaves collector-only coins out of the owner's numbers.",
  })
  // Not @IsOptional(): that would let `circulationOnly: null` through to a NOT NULL column.
  @ValidateIf((o: UpdateSetDto) => o.circulationOnly !== undefined)
  @IsBoolean()
  circulationOnly?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Owner-only switch; true lets anyone with the link see which coins of the set the owner has.',
  })
  // Not @IsOptional(): that would let `shareProgress: null` through to a NOT NULL column.
  @ValidateIf((o: UpdateSetDto) => o.shareProgress !== undefined)
  @IsBoolean()
  shareProgress?: boolean;
}
