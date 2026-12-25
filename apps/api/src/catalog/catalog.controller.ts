import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type {
  CatalogCoin,
  CatalogFacets,
  CatalogListItem,
  PaginatedResponse,
  SubmittedCoin,
} from '@coin-collector/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { OptionalCurrentUser } from '../auth/decorators/optional-current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { AnonymousRequest } from '../public-cache/anonymous-request.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { CatalogService } from './catalog.service';
import { FindCatalogQueryDto } from './dto/find-catalog-query.dto';
import { CatalogFacetsQueryDto } from './dto/catalog-facets-query.dto';
import { CreateCoinDto } from './dto/create-coin.dto';

@ApiTags('catalog')
@ApiBearerAuth()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get()
  @ApiOperation({ summary: 'List/filter the coin catalog', security: [] })
  @ApiOkResponse({ description: 'Paginated list of catalog coins' })
  findAll(
    @Query() query: FindCatalogQueryDto,
    @OptionalCurrentUser() user: AuthenticatedUser | undefined,
    @AnonymousRequest() anonymous: boolean,
  ): Promise<PaginatedResponse<CatalogListItem | SubmittedCoin>> {
    return this.catalogService.findAll(query, user?.userId, anonymous);
  }

  // Must stay declared before findOne: Nest registers routes in declaration order, and
  // `:id` with ParseUUIDPipe would otherwise turn /catalog/facets into a 400.
  @Public()
  @Get('facets')
  @ApiOperation({
    summary: 'Distinct countries and denominations for the catalog filter sidebar',
    security: [],
  })
  @ApiOkResponse({ description: 'Facet lists: countries A–Z, denominations (scoped to ?country=) by numeral' })
  findFacets(
    @Query() query: CatalogFacetsQueryDto,
    @AnonymousRequest() anonymous: boolean,
  ): Promise<CatalogFacets> {
    return this.catalogService.findFacets(query.country, anonymous);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get a single catalog coin by id', security: [] })
  @ApiOkResponse({ description: 'Catalog coin detail' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @AnonymousRequest() anonymous: boolean,
  ): Promise<CatalogCoin> {
    return this.catalogService.findOne(id, anonymous);
  }

  // Anti-spam: 20 coin submissions per hour per client IP.
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @Post()
  @ApiOperation({ summary: 'Submit a new coin to the catalog (created as pending review)' })
  @ApiCreatedResponse({ description: 'The newly submitted coin' })
  @ApiConflictResponse({ description: 'A coin with this natural key already exists' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCoinDto): Promise<CatalogCoin> {
    return this.catalogService.create(user.userId, dto);
  }
}
