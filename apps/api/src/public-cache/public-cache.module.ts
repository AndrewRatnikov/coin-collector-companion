import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CacheClearController } from './cache-clear.controller';
import {
  DEFAULT_PUBLIC_CACHE_SETTINGS,
  PUBLIC_CACHE_SETTINGS,
  PublicCacheService,
  publicCacheEnabled,
} from './public-cache.service';
import type { PublicCacheSettings } from './public-cache.service';

// Global: the catalog, sets, admin, auth and spot price services all read or clear it.
@Global()
@Module({
  controllers: [CacheClearController],
  providers: [
    {
      provide: PUBLIC_CACHE_SETTINGS,
      inject: [ConfigService],
      useFactory: (config: ConfigService): PublicCacheSettings => ({
        ...DEFAULT_PUBLIC_CACHE_SETTINGS,
        enabled: publicCacheEnabled(config.get<string>('PUBLIC_CACHE')),
      }),
    },
    PublicCacheService,
  ],
  exports: [PublicCacheService],
})
export class PublicCacheModule {}
