import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { ADMIN_COIN_SOURCES, type AdminCoinSource } from '@coin-collector/shared';
import type { CoinStatus } from '../../generated/prisma/client';

const COIN_STATUSES: CoinStatus[] = ['approved', 'pending', 'rejected'];

export class FindAdminCoinsQueryDto {
  @ApiPropertyOptional({ enum: COIN_STATUSES, default: 'pending' })
  @IsOptional()
  @IsIn(COIN_STATUSES)
  status: CoinStatus = 'pending';

  // Where the submissions came from: the submit form (default), the CSV import, or both.
  @ApiPropertyOptional({ enum: [...ADMIN_COIN_SOURCES], default: 'form' })
  @IsOptional()
  @IsIn(ADMIN_COIN_SOURCES)
  source: AdminCoinSource = 'form';

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  // Clamped to 100 in AdminService, same as the catalog list.
  @ApiPropertyOptional({ default: 20, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit: number = 20;
}
