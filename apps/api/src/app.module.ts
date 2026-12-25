import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { SetsModule } from './sets/sets.module';
import { CollectionModule } from './collection/collection.module';
import { CollectionImportModule } from './collection-import/collection-import.module';
import { FeedbackModule } from './feedback/feedback.module';
import { AdminModule } from './admin/admin.module';
import { ReportsModule } from './reports/reports.module';
import { SpotPricesModule } from './spot-prices/spot-prices.module';
import { QuickAddModule } from './quick-add/quick-add.module';
import { PublicCacheModule } from './public-cache/public-cache.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';

// v2 domain modules (Catalog, Sets, Collection) land per docs/build-roadmap.md — Auth is
// back early as hand-rolled JWT (CLAUDE.md Architecture section), restored from the v1
// module rather than built against Neon Auth's JWKS endpoint. Remaining stub awaiting Day
// 2/5 work; see CLAUDE.md's Project status pivot note.
@Module({
  imports: [
    SentryModule.forRoot(),
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    PublicCacheModule,
    AuthModule,
    CatalogModule,
    SetsModule,
    CollectionModule,
    CollectionImportModule,
    FeedbackModule,
    AdminModule,
    ReportsModule,
    SpotPricesModule,
    QuickAddModule,
  ],
  controllers: [HealthController],
  providers: [
    // Reports unhandled (non-HttpException) errors to Sentry; must come before other filters.
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    // SD D2 guard order: ThrottlerGuard -> JwtAuthGuard -> ValidationPipe
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
