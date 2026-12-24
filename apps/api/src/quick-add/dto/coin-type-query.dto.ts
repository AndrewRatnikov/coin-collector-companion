import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** A coin type (R21): country, denomination and name, matched exactly. */
export class CoinTypeQueryDto {
  @ApiProperty({ example: 'USA' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  country!: string;

  @ApiProperty({ example: 'Dollar' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  denomination!: string;

  @ApiProperty({ example: 'Morgan Dollar' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;
}
