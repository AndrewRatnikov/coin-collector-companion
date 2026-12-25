import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

/**
 * True when the request carries no signed-in user and no Authorization header at all. Only such
 * requests may be answered from, or stored in, the public cache; anything with a token keeps its
 * own queries, even on a route whose answer doesn't depend on the user.
 */
export function isAnonymousRequest(request: { user?: unknown; headers?: Record<string, unknown> }): boolean {
  return !request.user && !request.headers?.authorization;
}

export const AnonymousRequest = createParamDecorator((_data: unknown, ctx: ExecutionContext): boolean =>
  isAnonymousRequest(ctx.switchToHttp().getRequest()),
);
