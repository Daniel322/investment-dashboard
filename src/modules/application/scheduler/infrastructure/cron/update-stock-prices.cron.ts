import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Context } from '@common/context/context';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IUpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler.provider';
import { UpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler';
import { UpdateAssetPricesCommand } from '@application/scheduler/application/commands/update-asset-prices.cmd';

const JOB_NAME = 'update-stock-prices';
const CRON_EXPRESSION = '*/5 * * * *';

/**
 * Запускает обновление цен акций по расписанию.
 *
 * Каждый тик получает свой контекст, как HTTP-запрос, и создаёт команду с типом
 * ассета джоба. Брошенное исключение ловит и логирует @nestjs/schedule, поэтому
 * здесь обрабатывается только исключительный результат. Опция waitForCompletion
 * пропускает тик, пока выполняется предыдущий.
 *
 * Джоб ходит круглосуточно, а не по часам торгов. Часы и календарь у каждой
 * площадки свои: бумаги в рублях торгуются на Мосбирже, в долларах — на
 * СПБ Бирже. Вне сессии адаптер берёт последнюю цену сделки, а если сделок давно
 * не было — цену закрытия, так что проход всё равно даёт актуальную цену.
 * Стоит он N + 1 запросов к API: по одному на ассет и один на курс доллара.
 */
@Injectable()
export class UpdateStockPricesCron {
  private readonly logger = new Logger(UpdateStockPricesCron.name);

  constructor(
    @Inject(IUpdateAssetPricesCommandHandler)
    private readonly handler: UpdateAssetPricesCommandHandler,
  ) {}

  @Cron(CRON_EXPRESSION, {
    name: JOB_NAME,
    timeZone: 'UTC',
    waitForCompletion: true,
  })
  public async run(): Promise<void> {
    const context = new Context(randomUUID());
    const command = new UpdateAssetPricesCommand(EAssetType.Stock);
    const result = await this.handler.handle(context, command);
    if (result.isExceptional()) {
      this.logger.error(
        `Cron job "${JOB_NAME}" failed: ${result.exception.message}`,
        result.exception.stack,
      );
    }
  }
}
