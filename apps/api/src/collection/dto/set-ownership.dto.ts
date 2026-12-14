import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import {
  COIN_GRADES,
  MAX_COPIES,
  NOTE_MAX_LENGTH,
  OWNERSHIP_CURRENCIES,
  type CoinGrade,
  type OwnershipCurrency,
} from '@coin-collector/shared';
import {
  IsOwnershipCurrency,
  IsOwnershipNote,
  IsOwnershipPrice,
  IsOwnershipQuantity,
} from './ownership-details.validators';

export class SetOwnershipDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  owned!: boolean;

  @ApiPropertyOptional({
    enum: [...COIN_GRADES],
    nullable: true,
    description: 'Omit to keep the current grade; null clears it. Ignored when owned is false.',
  })
  @IsOptional()
  @IsIn(COIN_GRADES)
  grade?: CoinGrade | null;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_COPIES,
    example: 2,
    description: 'Number of copies owned. Omit to keep it; null is rejected. Ignored when owned is false.',
  })
  @IsOwnershipQuantity()
  quantity?: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '1450.00',
    description:
      'Total paid for all copies, with 2 decimals. Omit to keep it; null clears the price and its currency. ' +
      'A price needs a currency, sent with it or already stored. Ignored when owned is false.',
  })
  @IsOwnershipPrice()
  pricePaid?: string | null;

  @ApiPropertyOptional({
    enum: [...OWNERSHIP_CURRENCIES],
    nullable: true,
    description: 'Currency of the price. Only valid with a price, sent or stored. Ignored when owned is false.',
  })
  @IsOwnershipCurrency()
  currency?: OwnershipCurrency | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: NOTE_MAX_LENGTH,
    description:
      'Private note, trimmed with line breaks normalised before the length check. Empty or null clears it. ' +
      'Ignored when owned is false.',
  })
  @IsOwnershipNote()
  note?: string | null;
}
