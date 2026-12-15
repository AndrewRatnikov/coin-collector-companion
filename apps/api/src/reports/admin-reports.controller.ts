import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AdminDataReport, AdminDataReportsOpenCount, AdminDataReportsResponse } from '@coin-collector/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { FindAdminReportsQueryDto } from './dto/find-admin-reports-query.dto';
import { ResolveDataReportDto } from './dto/resolve-data-report.dto';
import { ReportsService } from './reports.service';

// Not public: the global JwtAuthGuard answers anonymous callers with 401 first, then the
// class-level RolesGuard re-reads the caller's role and answers 403 for anyone not an admin.
// No route here is throttled beyond the global default (R12).
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/reports')
@Roles('admin')
@UseGuards(RolesGuard)
@ApiUnauthorizedResponse({ description: 'No or invalid access token' })
@ApiForbiddenResponse({ description: 'The caller is not an admin' })
export class AdminReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get()
  @ApiOperation({ summary: 'The 200 oldest matching reports, grouped by coin' })
  @ApiOkResponse({ description: 'Groups plus the open count, the total and whether the list was cut' })
  findAll(@Query() query: FindAdminReportsQueryDto): Promise<AdminDataReportsResponse> {
    return this.reportsService.findForAdmin(query);
  }

  @Get('open-count')
  @ApiOperation({ summary: 'How many reports are open' })
  @ApiOkResponse({ description: '{ open: number }' })
  openCount(): Promise<AdminDataReportsOpenCount> {
    return this.reportsService.openCount();
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Resolve a report (fixed, wont_fix, duplicate) or reopen it' })
  @ApiOkResponse({ description: 'The updated report' })
  @ApiBadRequestResponse({ description: 'Invalid body or id, or a reply sent with a reopen' })
  @ApiNotFoundResponse({ description: 'Report not found' })
  @ApiConflictResponse({ description: 'Already resolved, already open, or the reopen collides with an open report' })
  resolve(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveDataReportDto,
  ): Promise<AdminDataReport> {
    return this.reportsService.resolve(id, admin.userId, dto);
  }
}
