import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Context } from '@common/context/context';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IUpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler.provider';
import { UpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler';
import { UpdateAssetPricesCommand } from '@application/scheduler/application/commands/update-asset-prices.cmd';

const JOB_NAME = 'update-crypto-prices';
const CRON_EXPRESSION = '*/5 * * * *';

/**
 * Запускает обновление криптоцен по расписанию.
 *
 * Каждый тик получает свой контекст, как HTTP-запрос, и создаёт команду с типом
 * ассета джоба. Брошенное исключение ловит и логирует @nestjs/schedule, поэтому
 * здесь обрабатывается только исключительный результат. Опция waitForCompletion
 * пропускает тик, пока выполняется предыдущий.
 */
@Injectable()
export class UpdateCryptoPricesCron {
  private readonly logger = new Logger(UpdateCryptoPricesCron.name);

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
    const command = new UpdateAssetPricesCommand(EAssetType.Crypto);
    const result = await this.handler.handle(context, command);
    if (result.isExceptional()) {
      this.logger.error(
        `Cron job "${JOB_NAME}" failed: ${result.exception.message}`,
        result.exception.stack,
      );
    }
  }
}
