import { ApiPropertyOptional } from '@nestjs/swagger';
import type { ApplySetSourceUpdatesRequest } from '@coin-collector/shared';
import { IsArray, IsOptional, IsUUID } from 'class-validator';

/**
 * Body of PATCH /sets/:id/source-updates. The DTO accepts `{}`: the "at least one non-empty
 * array" rule and the "only ids in the current new-coins list" rule are checked in the service.
 */
export class ApplySourceUpdatesDto implements ApplySetSourceUpdatesRequest {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  add?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  dismiss?: string[];
}
