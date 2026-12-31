import { Module } from '@nestjs/common';
import { HealthController } from '@infrastructure/health/infrastructure/controllers/health.controller';

/** Ручка /health: компоуз по ней видит, что сервис жив. */
@Module({
  controllers: [HealthController],
})
export class HealthModule {}
