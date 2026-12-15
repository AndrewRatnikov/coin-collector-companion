import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class FindMyReportsQueryDto {
  // Narrows the list to one coin (the coin page's card and drawer).
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  coinId?: string;
}
