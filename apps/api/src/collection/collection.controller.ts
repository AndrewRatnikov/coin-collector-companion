import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type {
  BulkSetOwnershipResponse,
  CollectionMelt,
  OwnershipItem,
  SetOwnershipResponse,
} from '@coin-collector/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { CollectionService } from './collection.service';
import { SetOwnershipDto } from './dto/set-ownership.dto';
import { BulkSetOwnershipDto } from './dto/bulk-set-ownership.dto';
import { FindCollectionQueryDto } from './dto/find-collection-query.dto';

@ApiTags('collection')
@ApiBearerAuth()
@Controller('collection')
export class CollectionController {
  constructor(private readonly collectionService: CollectionService) {}

  @Get()
  @ApiOperation({ summary: "List the current user's full collection, optionally filtered" })
  @ApiOkResponse({ description: 'Ownership rows with coin detail' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: FindCollectionQueryDto,
  ): Promise<OwnershipItem[]> {
    return this.collectionService.findAll(user.userId, query);
  }

  @Get('melt')
  @ApiOperation({
    summary: "Metal value of the current user's silver and gold coins at the latest spot prices, counting copies",
  })
  @ApiOkResponse({
    description:
      'Totals in USD per metal and overall, with each spot price; a total is null when coins are owned but no price is stored',
  })
  getMelt(@CurrentUser() user: AuthenticatedUser): Promise<CollectionMelt> {
    return this.collectionService.getMelt(user.userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Set owned status for many coins in one request (idempotent)' })
  @ApiOkResponse({
    description:
      'The de-duplicated coin ids and the owned state applied; when owned is false, `removed` holds the deleted values',
  })
  setOwnershipBulk(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkSetOwnershipDto,
  ): Promise<BulkSetOwnershipResponse> {
    return this.collectionService.setOwnershipBulk(user.userId, dto.coinIds, dto.owned);
  }

  @Patch(':coinId')
  @ApiOperation({
    summary:
      'Set owned status for a coin (idempotent), and its grade, copies, total paid with currency and private note',
  })
  @ApiOkResponse({
    description:
      'The resulting ownership state with its values; when owned is false, `removed` holds the deleted values (null when the coin was not owned)',
  })
  @ApiBadRequestResponse({
    description:
      'Validation failed, or a price without a currency (or the reverse) that the stored row cannot complete; nothing written',
  })
  setOwnership(
    @CurrentUser() user: AuthenticatedUser,
    @Param('coinId', ParseUUIDPipe) coinId: string,
    @Body() dto: SetOwnershipDto,
  ): Promise<SetOwnershipResponse> {
    return this.collectionService.setOwnership(user.userId, coinId, dto.owned, {
      grade: dto.grade,
      quantity: dto.quantity,
      pricePaid: dto.pricePaid,
      currency: dto.currency,
      note: dto.note,
    });
  }
}
