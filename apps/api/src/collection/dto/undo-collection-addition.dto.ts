import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class UndoCollectionAdditionDto {
  @ApiPropertyOptional({
    example: false,
    description:
      'Also remove a coin that was new to you when details were saved since (default false)',
  })
  @IsOptional()
  @IsBoolean()
  removeDetails?: boolean;
}
