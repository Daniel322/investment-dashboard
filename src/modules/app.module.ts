import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { EnvConfig } from '@infrastructure/config/config';
import { APP_PIPE } from '@nestjs/core';
import { DatabaseModule } from '@infrastructure/database/database.module';
import { HealthModule } from '@infrastructure/health/health.module';
import { BybitModule } from '@infrastructure/bybit/bybit.module';
import { TInvestmentsModule } from '@infrastructure/t-investments/t-investments.module';
import { AssetModule } from '@domain/asset/asset.module';
import { PortfolioModule } from '@domain/portfolio/portfolio.module';
import { EventModule } from '@domain/event/event.module';
import { SchedulerModule } from '@application/scheduler/scheduler.module';
import { PositionsSyncModule } from '@application/positions-sync/positions-sync.module';
import { HistoryModule } from '@application/history/history.module';

@Module({
  imports: [
    ConfigModule.forRoot(EnvConfig),
    EventEmitterModule.forRoot(),
    DatabaseModule.forRoot(),
    HealthModule,
    BybitModule,
    TInvestmentsModule,
    SchedulerModule,
    AssetModule,
    PortfolioModule,
    EventModule,
    PositionsSyncModule,
    HistoryModule,
  ],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({ transform: true }),
    },
  ],
})
export class AppModule {}
