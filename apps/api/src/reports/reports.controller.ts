import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { MyDataReport } from '@coin-collector/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { CreateDataReportDto } from './dto/create-data-report.dto';
import { FindMyReportsQueryDto } from './dto/find-my-reports-query.dto';
import { ReportsService } from './reports.service';

// Signed-in collectors only (the global JwtAuthGuard; neither route is @Public()).
@ApiTags('reports')
@ApiBearerAuth()
@Controller()
@ApiUnauthorizedResponse({ description: 'No or invalid access token' })
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  // Anti-spam (R12): 5 reports per hour per client. The global ThrottlerGuard runs before the
  // auth guard and the ValidationPipe, so every request counts, whatever its answer.
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('catalog/:id/reports')
  @ApiOperation({ summary: 'Report a data issue on an approved catalog coin' })
  @ApiCreatedResponse({ description: 'The new report, as the reporter sees it' })
  @ApiBadRequestResponse({ description: 'Invalid body or malformed coin id' })
  @ApiNotFoundResponse({ description: 'Coin not found (missing or not approved)' })
  @ApiConflictResponse({ description: 'The caller already has an open report for this coin and category' })
  @ApiTooManyRequestsResponse({ description: 'More than 5 reports in an hour from this client' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateDataReportDto,
  ): Promise<MyDataReport> {
    return this.reportsService.create(user.userId, id, dto);
  }

  @Get('reports/mine')
  @ApiOperation({ summary: "The caller's own reports, newest first, optionally for one coin" })
  @ApiOkResponse({ description: 'A plain array of reports (no paging)' })
  @ApiBadRequestResponse({ description: 'coinId is not a uuid' })
  findMine(@CurrentUser() user: AuthenticatedUser, @Query() query: FindMyReportsQueryDto): Promise<MyDataReport[]> {
    return this.reportsService.findMine(user.userId, query.coinId);
  }
}
