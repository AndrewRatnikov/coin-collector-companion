import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type {
  QuickAddSearchResponse,
  QuickAddTypeCoinsResponse,
  QuickAddTypesResponse,
} from '@coin-collector/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { CoinTypeQueryDto } from './dto/coin-type-query.dto';
import { QuickAddSearchQueryDto } from './dto/quick-add-search-query.dto';
import { QuickAddService } from './quick-add.service';

@ApiTags('quick-add')
@ApiBearerAuth()
@Controller('quick-add')
export class QuickAddController {
  constructor(private readonly quickAddService: QuickAddService) {}

  @Get('search')
  @ApiOperation({
    summary: 'Find coins to add by year, mint mark and words, with the copies you own',
  })
  @ApiOkResponse({
    description:
      'The total, the first 20 matches, the one year typed and other coins of that year when one or no coin matched',
  })
  @ApiBadRequestResponse({
    description: 'q is empty or longer than 100 characters',
  })
  search(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QuickAddSearchQueryDto,
  ): Promise<QuickAddSearchResponse> {
    return this.quickAddService.search(user.userId, query.q);
  }

  @Get('types')
  @ApiOperation({
    summary: 'Every coin type with how many of its coins you own, and your 3 recent types',
  })
  @ApiOkResponse({ description: 'Recent types and every type, by name' })
  types(@CurrentUser() user: AuthenticatedUser): Promise<QuickAddTypesResponse> {
    return this.quickAddService.types(user.userId);
  }

  @Get('types/coins')
  @ApiOperation({ summary: 'Every coin of one type with the copies you own' })
  @ApiOkResponse({
    description: 'The type and its coins by year, variety and mint mark',
  })
  @ApiBadRequestResponse({
    description: 'country, denomination or name is missing',
  })
  @ApiNotFoundResponse({ description: 'The type has no approved coin' })
  typeCoins(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: CoinTypeQueryDto,
  ): Promise<QuickAddTypeCoinsResponse> {
    return this.quickAddService.typeCoins(user.userId, {
      country: query.country,
      denomination: query.denomination,
      name: query.name,
    });
  }
}
