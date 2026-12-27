import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { Context } from '@common/context/context';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IUpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler.provider';
import { UpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler';
import { UpdateAssetPricesCommand } from '@application/scheduler/application/commands/update-asset-prices.cmd';

/**
 * Общий тик джобов цен: контекст, команда с типом ассета и лог ошибки.
 *
 * Каждый тик получает свой контекст, как HTTP-запрос. Брошенное исключение
 * ловит и логирует @nestjs/schedule, поэтому здесь обрабатывается только
 * исключительный результат.
 *
 * Расписание и имя джоба остаются на наследниках: декоратор @Cron читает
 * метаданные конкретного метода, поэтому он объявлен в каждом наследнике.
 */
export abstract class UpdateAssetPricesCron {
  private readonly logger: Logger;

  constructor(
    private readonly handler: UpdateAssetPricesCommandHandler,
    loggerName: string,
  ) {
    this.logger = new Logger(loggerName);
  }

  protected async tick(jobName: string, type: EAssetType): Promise<void> {
    const context = new Context(randomUUID());
    const command = new UpdateAssetPricesCommand(type);
    const result = await this.handler.handle(context, command);
    if (result.isExceptional()) {
      this.logger.error(
        `Cron job "${jobName}" failed: ${result.exception.message}`,
        result.exception.stack,
      );
    }
  }
}
