import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IUpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler.provider';
import { UpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler';
import { UpdateAssetPricesCron } from './update-asset-prices.cron';

const JOB_NAME = 'update-crypto-prices';
const CRON_EXPRESSION = '*/5 * * * *';

/**
 * Запускает обновление криптоцен по расписанию. Опция waitForCompletion
 * пропускает тик, пока выполняется предыдущий.
 */
@Injectable()
export class UpdateCryptoPricesCron extends UpdateAssetPricesCron {
  constructor(
    @Inject(IUpdateAssetPricesCommandHandler)
    handler: UpdateAssetPricesCommandHandler,
  ) {
    super(handler, UpdateCryptoPricesCron.name);
  }

  @Cron(CRON_EXPRESSION, {
    name: JOB_NAME,
    timeZone: 'UTC',
    waitForCompletion: true,
  })
  public async run(): Promise<void> {
    await this.tick(JOB_NAME, EAssetType.Crypto);
  }
}
