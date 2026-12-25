import { Body, Controller, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  IMPORT_MAX_FILE_BYTES,
  IMPORT_SOURCES,
  type ImportConfirmResponse,
  type ImportPreviewResponse,
} from '@coin-collector/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { CollectionImportService, type UploadedCsvFile } from './collection-import.service';
import { ConfirmImportDto } from './dto/confirm-import.dto';
import { PreviewImportDto } from './dto/preview-import.dto';

// Both routes sit behind the global JwtAuthGuard (no @Public()).
@ApiTags('collection')
@ApiBearerAuth()
@Controller('collection/import')
export class CollectionImportController {
  constructor(private readonly collectionImportService: CollectionImportService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Parse and match an uploaded CSV against the catalog; writes nothing' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        mapping: { type: 'string', description: 'Optional JSON column mapping' },
        source: {
          type: 'string',
          enum: [...IMPORT_SOURCES],
          description: 'Optional: where the list comes from; missing or unknown values mean spreadsheet',
        },
      },
    },
  })
  @ApiOkResponse({ description: 'Per-row preview and summary' })
  // Memory storage only (multer's default): the upload never touches disk. At most two text
  // fields: `mapping` and `source`.
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: IMPORT_MAX_FILE_BYTES, files: 1, fields: 2, fieldSize: 4096 },
    }),
  )
  preview(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedCsvFile | undefined,
    @Body() body: PreviewImportDto,
  ): Promise<ImportPreviewResponse> {
    return this.collectionImportService.preview(user.userId, file, body.mapping, body.source);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('confirm')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Mark the confirmed coins as owned, set the grades and details (copies, total paid with currency, note) sent with them, and add the submitted rows as own pending coins',
  })
  @ApiOkResponse({ description: 'Ownership, submission and skip counts' })
  @ApiBadRequestResponse({
    description:
      'Validation failed, IMPORT_UNKNOWN_COIN, IMPORT_INVALID_GRADES, IMPORT_INVALID_DETAILS or IMPORT_TOO_MANY_PENDING; nothing written',
  })
  @ApiConflictResponse({
    description: 'A submitted coin was created by someone else at the same time; nothing written',
  })
  confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ConfirmImportDto,
  ): Promise<ImportConfirmResponse> {
    return this.collectionImportService.confirm(
      user.userId,
      dto.coinIds,
      dto.grades ?? [],
      dto.submissions ?? [],
      dto.details ?? [],
    );
  }
}
