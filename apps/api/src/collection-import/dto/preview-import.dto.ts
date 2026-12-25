import { IMPORT_SOURCES } from '@coin-collector/shared';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

// Multipart text fields that accompany the uploaded `file`.
export class PreviewImportDto {
  @ApiPropertyOptional({
    description: 'JSON object of field -> 0-based column index; omit to use the suggested mapping',
    example: '{"year":0,"country":1,"denomination":2}',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  mapping?: string;

  // Never rejected for its value (no @IsIn, no @MaxLength): an unknown value maps like a
  // spreadsheet (importSourceOf), and multer's fieldSize caps its length. @IsString keeps it
  // through the whitelist.
  @ApiPropertyOptional({
    description: `Where the list comes from: one of ${IMPORT_SOURCES.join(', ')}; missing or unknown means spreadsheet`,
    example: 'spreadsheet',
  })
  @IsOptional()
  @IsString()
  source?: string;
}
