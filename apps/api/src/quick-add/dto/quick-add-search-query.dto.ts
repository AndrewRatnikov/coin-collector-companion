import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class QuickAddSearchQueryDto {
  @ApiProperty({
    example: '1921 D morgan',
    description: 'Year, mint mark and words in any order (1 to 100 characters after trimming)',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  q!: string;
}
