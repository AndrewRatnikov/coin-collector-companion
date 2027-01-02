import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  CanonicalSetDetail,
  CanonicalSetSummary,
  ChecklistProgressItem,
  GapViewResponse,
  PublicSetsResponse,
  SetMembership,
  SetSourceUpdates,
  SharedSetProgress,
  UserSetCoinSummary,
  UserSetDetail,
  UserSetListItem,
  UserSetsSummaryResponse,
  UserSetSummary,
  WantListResponse,
} from '@coin-collector/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { AnonymousRequest } from '../public-cache/anonymous-request.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { SetsService } from './sets.service';
import { CreateSetDto } from './dto/create-set.dto';
import { UpdateSetDto } from './dto/update-set.dto';
import { PatchSetCoinsDto } from './dto/patch-set-coins.dto';
import { FindPublicSetsQueryDto } from './dto/find-public-sets-query.dto';
import { ApplySourceUpdatesDto } from './dto/apply-source-updates.dto';

@ApiTags('sets')
@ApiBearerAuth()
@Controller('sets')
export class SetsController {
  constructor(private readonly setsService: SetsService) {}

  @Get()
  @ApiOperation({ summary: "List the current user's own sets" })
  @ApiOkResponse({ description: "The caller's UserSet rows with their progress" })
  findAll(@CurrentUser() user: AuthenticatedUser): Promise<UserSetListItem[]> {
    return this.setsService.findAllForUser(user.userId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a set (blank, or cloned from a canonical/user set)' })
  @ApiOkResponse({ description: 'The newly created set' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSetDto,
  ): Promise<UserSetSummary> {
    return this.setsService.create(user.userId, dto);
  }

  @Get('summary')
  @ApiOperation({
    summary: "Summary of the current user's sets: unique missing coins, collection size, suggested checklist",
  })
  @ApiOkResponse({ description: 'Summary for the My sets page' })
  getSummary(@CurrentUser() user: AuthenticatedUser): Promise<UserSetsSummaryResponse> {
    return this.setsService.getSummary(user.userId);
  }

  @Get('wants')
  @ApiOperation({
    summary: "The caller's combined want list: missing coins and upgrade wants across all their sets, each coin once",
  })
  @ApiOkResponse({ description: "Want list across all of the caller's sets" })
  getWantList(@CurrentUser() user: AuthenticatedUser): Promise<WantListResponse> {
    return this.setsService.getWantList(user.userId);
  }

  @Get('memberships')
  @ApiOperation({ summary: "Which coins each of the caller's sets holds (coin ids only)" })
  @ApiOkResponse({
    description:
      "The caller's sets with id, name, minGrade and coinIds; sets with no coins included. notCountedCoinIds only on sets with circulationOnly on",
  })
  getMemberships(@CurrentUser() user: AuthenticatedUser): Promise<SetMembership[]> {
    return this.setsService.getMemberships(user.userId);
  }

  // Declared before every ':id' route. Called only by the import's Done step.
  @Get('checklist-progress')
  @ApiOperation({
    summary: 'Curated checklists the caller owns at least one coin of, with owned and total counts and their newest clone',
  })
  @ApiOkResponse({ description: 'Checklists sorted by owned coins, then name' })
  getChecklistProgress(@CurrentUser() user: AuthenticatedUser): Promise<ChecklistProgressItem[]> {
    return this.setsService.getChecklistProgress(user.userId);
  }

  @Public()
  @Get('canonical')
  @ApiOperation({ summary: 'List all canonical sets', security: [] })
  @ApiOkResponse({ description: 'All CanonicalSet rows' })
  findAllCanonical(@AnonymousRequest() anonymous: boolean): Promise<CanonicalSetSummary[]> {
    return this.setsService.findAllCanonical(anonymous);
  }

  @Public()
  @Get('canonical/:id')
  @ApiOperation({ summary: 'Get a canonical set with its ordered coin list', security: [] })
  @ApiOkResponse({ description: 'Canonical set detail' })
  findCanonicalById(
    @Param('id', ParseUUIDPipe) id: string,
    @AnonymousRequest() anonymous: boolean,
  ): Promise<CanonicalSetDetail> {
    return this.setsService.findCanonicalById(id, anonymous);
  }

  @Get('canonical/:id/gaps')
  @ApiOperation({
    summary: "The caller's own progress on a canonical checklist: owned/not-owned per coin and completion %",
  })
  @ApiOkResponse({ description: 'Gap view for the checklist (minGrade is always null; no upgrade fields)' })
  getCanonicalGaps(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GapViewResponse> {
    return this.setsService.getCanonicalGaps(user.userId, id);
  }

  @Public()
  @Get('public')
  @ApiOperation({
    summary: 'List every public (user) set across all users: searchable by name, filterable by origin, sorted, paginated',
    security: [],
  })
  @ApiOkResponse({
    description:
      'Paginated list of UserSet rows with coinCount. total is the count after q and origin; counts holds the origin counts over every public set (all = unfiltered total)',
  })
  findAllPublic(
    @Query() query: FindPublicSetsQueryDto,
    @AnonymousRequest() anonymous: boolean,
  ): Promise<PublicSetsResponse> {
    return this.setsService.findAllPublic(query, anonymous);
  }

  @Public()
  @Get('public/:id')
  @ApiOperation({ summary: 'Get a public set with its ordered coin list', security: [] })
  @ApiOkResponse({ description: 'Public set detail' })
  findPublicById(
    @Param('id', ParseUUIDPipe) id: string,
    @AnonymousRequest() anonymous: boolean,
  ): Promise<UserSetDetail> {
    return this.setsService.findPublicById(id, anonymous);
  }

  // The header is written before the handler runs, so the 404 carries it too.
  @Public()
  @Get('public/:id/progress')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: "Get the owner's progress on a set, when its owner shares it", security: [] })
  @ApiOkResponse({ description: 'Totals and one status per coin; 404 when not shared or not found' })
  getPublicProgress(
    @Param('id', ParseUUIDPipe) id: string,
    @AnonymousRequest() anonymous: boolean,
  ): Promise<SharedSetProgress> {
    return this.setsService.getPublicProgress(id, anonymous);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Rename a set, set its minimum grade, count circulation coins only and/or share its progress (owner only)',
  })
  @ApiOkResponse({ description: 'The updated set' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSetDto,
  ): Promise<UserSetSummary> {
    return this.setsService.update(user.userId, id, dto);
  }

  @Patch(':id/coins')
  @ApiOperation({ summary: 'Add/remove coin IDs from a set (owner only)' })
  @ApiOkResponse({ description: "The set's current coin list" })
  patchCoins(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PatchSetCoinsDto,
  ): Promise<UserSetCoinSummary[]> {
    return this.setsService.patchCoins(user.userId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a set (owner only)' })
  @ApiOkResponse({ description: 'Set deleted' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.setsService.remove(user.userId, id);
  }

  @Get(':id/gaps')
  @ApiOperation({
    summary:
      'Coin list with owned/not-owned status and completion %, computed against the caller — not owner-restricted',
  })
  @ApiOkResponse({
    description:
      "Gap view for the requested set. Only the owner's view follows the set's circulationOnly switch and has its fields",
  })
  getGaps(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GapViewResponse> {
    return this.setsService.getGaps(user.userId, id);
  }

  @Get(':id/source-updates')
  @ApiOperation({
    summary:
      "Coins added to the set's source (canonical or user set) since the clone, minus coins in the set and dismissed coins — owner only",
  })
  @ApiOkResponse({ description: 'The source and its new coins; source is null for a blank set or a deleted source' })
  getSourceUpdates(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SetSourceUpdates> {
    return this.setsService.getSourceUpdates(user.userId, id);
  }

  @Patch(':id/source-updates')
  @ApiOperation({
    summary:
      'Add (appended in source order) and/or dismiss coins from the current new-coins list — owner only',
  })
  @ApiOkResponse({ description: 'The updated source updates' })
  applySourceUpdates(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApplySourceUpdatesDto,
  ): Promise<SetSourceUpdates> {
    return this.setsService.applySourceUpdates(user.userId, id, dto);
  }
}
