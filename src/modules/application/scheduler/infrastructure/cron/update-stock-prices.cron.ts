import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IUpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler.provider';
import { UpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler';
import { UpdateAssetPricesCron } from './update-asset-prices.cron';

const JOB_NAME = 'update-stock-prices';
const CRON_EXPRESSION = '*/5 * * * *';

/**
 * Запускает обновление цен акций по расписанию.
 *
 * Джоб ходит круглосуточно, а не по часам торгов. Часы и календарь у каждой
 * площадки свои: бумаги в рублях торгуются на Мосбирже, в долларах — на
 * СПБ Бирже. Вне сессии адаптер берёт последнюю цену сделки, а если сделок давно
 * не было — цену закрытия, так что проход всё равно даёт актуальную цену.
 * Стоит он N + 1 запросов к API: по одному на ассет и один на курс доллара.
 */
@Injectable()
export class UpdateStockPricesCron extends UpdateAssetPricesCron {
  constructor(
    @Inject(IUpdateAssetPricesCommandHandler)
    handler: UpdateAssetPricesCommandHandler,
  ) {
    super(handler, UpdateStockPricesCron.name);
  }

  @Cron(CRON_EXPRESSION, {
    name: JOB_NAME,
    timeZone: 'UTC',
    waitForCompletion: true,
  })
  public async run(): Promise<void> {
    await this.tick(JOB_NAME, EAssetType.Stock);
  }
}
