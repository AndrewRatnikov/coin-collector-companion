import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn } from 'class-validator';
import {
  DATA_REPORT_CATEGORIES,
  DATA_REPORT_STATUS_FILTERS,
  type DataReportCategoryFilter,
  type DataReportStatusFilter,
} from '@coin-collector/shared';

const CATEGORY_FILTERS: readonly string[] = [...DATA_REPORT_CATEGORIES, 'all'];

// The admin list never answers 400 for a filter (R21): an absent key keeps the class-field
// default, and any value that isn't a known filter (an unknown word, another case, an array from a
// repeated key, null) falls back to that default. The @IsIn rules then always pass; they keep the
// fields through the ValidationPipe's whitelist.
export class FindAdminReportsQueryDto {
  @ApiPropertyOptional({ enum: [...DATA_REPORT_STATUS_FILTERS], default: 'open' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && (DATA_REPORT_STATUS_FILTERS as readonly string[]).includes(value) ? value : 'open',
  )
  @IsIn(DATA_REPORT_STATUS_FILTERS)
  status: DataReportStatusFilter = 'open';

  @ApiPropertyOptional({ enum: CATEGORY_FILTERS, default: 'all' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && CATEGORY_FILTERS.includes(value) ? value : 'all',
  )
  @IsIn(CATEGORY_FILTERS)
  category: DataReportCategoryFilter = 'all';
}
