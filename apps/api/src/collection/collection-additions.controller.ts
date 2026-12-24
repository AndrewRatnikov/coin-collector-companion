import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type {
  CollectionAdditionResponse,
  UndoCollectionAdditionResponse,
} from '@coin-collector/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { CollectionAdditionsService } from './collection-additions.service';
import { CreateCollectionAdditionDto } from './dto/create-collection-addition.dto';
import { UndoCollectionAdditionDto } from './dto/undo-collection-addition.dto';

@ApiTags('collection')
@ApiBearerAuth()
@Controller('collection/additions')
export class CollectionAdditionsController {
  constructor(private readonly additionsService: CollectionAdditionsService) {}

  @Post()
  @ApiOperation({
    summary:
      'Add copies of many coins to what you own, all or nothing; repeating the same id never adds twice',
  })
  @ApiCreatedResponse({
    description:
      'Each coin with the copies added, whether it was owned before and its values now; `replayed` is true for a repeated id',
  })
  @ApiBadRequestResponse({ description: 'Validation failed; nothing saved' })
  @ApiNotFoundResponse({
    description: 'A coin is not in the catalog for you; nothing saved',
  })
  @ApiConflictResponse({
    description: 'A coin would pass 9,999 copies; nothing saved',
  })
  @ApiUnprocessableEntityResponse({
    description: 'The id was already used for different coins',
  })
  add(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCollectionAdditionDto,
  ): Promise<CollectionAdditionResponse> {
    return this.additionsService.add(user.userId, dto);
  }

  @Post(':id/undo')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Take back exactly what one addition added (repeating it takes nothing back twice)',
  })
  @ApiOkResponse({
    description: 'Each coin of the addition with whether it is still owned and its copies',
  })
  @ApiNotFoundResponse({ description: 'No such addition of yours' })
  @ApiConflictResponse({
    description:
      'A coin that was new to you has details saved since; send removeDetails: true to remove it anyway',
  })
  undo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoCollectionAdditionDto,
  ): Promise<UndoCollectionAdditionResponse> {
    return this.additionsService.undo(user.userId, id, dto.removeDetails === true);
  }
}
