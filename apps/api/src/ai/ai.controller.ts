import { Controller, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { pipeTextStreamToResponse, toTextStream } from 'ai';
import type { Response } from 'express';
import { AiService } from './ai.service';

// No @Public(): the global JwtAuthGuard keeps every AI route sign-in only.
@ApiTags('ai')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  // Each call costs money: 10 descriptions a minute per client IP.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('coins/:id/description')
  @ApiOperation({ summary: 'Stream a short AI description of an approved catalog coin (plain text)' })
  @ApiOkResponse({ description: 'text/plain stream of the description' })
  @ApiNotFoundResponse({ description: 'AI features are off, or no approved coin has this id' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async describe(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response): Promise<void> {
    // describeCoin throws its 404 before streaming starts, so Nest still sends a normal error.
    // An error after the first chunk just ends the response early (logged by the service).
    const result = await this.ai.describeCoin(id);
    await pipeTextStreamToResponse({ response: res, stream: toTextStream({ stream: result.stream }) });
  }
}
