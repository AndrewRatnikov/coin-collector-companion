import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_ADDITION_COINS, MAX_COPIES } from '@coin-collector/shared';

export class CollectionAdditionItemDto {
  @ApiProperty({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  @IsUUID()
  coinId!: string;

  @ApiProperty({
    example: 1,
    minimum: 1,
    maximum: MAX_COPIES,
    description: 'Copies to add to what is owned',
  })
  @IsInt()
  @Min(1)
  @Max(MAX_COPIES)
  copies!: number;
}

export class CreateCollectionAdditionDto {
  @ApiProperty({
    example: '9b2f4c1e-3d7a-4b8e-9f10-2a6c5d4e3b21',
    description: 'Client-generated UUID v4; repeating it never adds twice',
  })
  @IsUUID('4')
  id!: string;

  @ApiProperty({
    type: [CollectionAdditionItemDto],
    description: `Coins and copies to add (1 to ${MAX_ADDITION_COINS}, each coin once)`,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ADDITION_COINS)
  @ArrayUnique((item: CollectionAdditionItemDto | null | undefined) => item?.coinId, {
    message: 'items must not list the same coin twice',
  })
  @ValidateNested({ each: true })
  @Type(() => CollectionAdditionItemDto)
  items!: CollectionAdditionItemDto[];
}
