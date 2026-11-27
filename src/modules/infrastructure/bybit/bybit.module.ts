import { Module } from '@nestjs/common';
import { BybitController } from './infrastructure/controllers/bybit.controller';
import { BybitService } from './infrastructure/services/bybit.service';
import { IBybitService } from './application/bybit.service.interface';
import { bybitServiceProvider } from './infrastructure/services/bybit.service.provider';

@Module({
  controllers: [BybitController],
  providers: [BybitService, bybitServiceProvider],
  exports: [IBybitService],
})
export class BybitModule {}
