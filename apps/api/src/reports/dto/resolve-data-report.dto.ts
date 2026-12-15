import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { DATA_REPORT_LIMITS, DATA_REPORT_STATUSES, type DataReportStatus } from '@coin-collector/shared';

export class ResolveDataReportDto {
  @ApiProperty({ enum: [...DATA_REPORT_STATUSES], example: 'fixed' })
  @IsIn(DATA_REPORT_STATUSES)
  status!: DataReportStatus;

  // Trimmed; a blank reply stays '' and the service stores it as null. "No reply when reopening"
  // is checked in ReportsService.resolve, which must see a present-but-empty value.
  @ApiPropertyOptional({ example: 'Fixed in the catalog fixtures.' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(DATA_REPORT_LIMITS.replyMaxLength)
  reply?: string | null;
}
