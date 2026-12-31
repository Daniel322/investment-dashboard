import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Context } from '@common/context/context';
import { SyncPortfolioCommand } from '@application/positions-sync/application/commands/sync-portfolio.cmd';
import { ISyncPortfolioCommandHandler } from '@application/positions-sync/application/command-handlers/sync-portfolio.handler.provider';
import { SyncPortfolioCommandHandler } from '@application/positions-sync/application/command-handlers/sync-portfolio.handler';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';

const JOB_NAME = 'sync-positions';
const CRON_EXPRESSION = '*/5 * * * *';

/**
 * Сверяет все привязанные балансы с их источниками позиций.
 *
 * Каждый баланс синхронизируется в своём контексте и независимо: сбой одного
 * не останавливает остальные и попадает в лог. Опция waitForCompletion
 * пропускает тик, пока выполняется предыдущий.
 */
@Injectable()
export class SyncPositionsCron {
  private readonly logger = new Logger(SyncPositionsCron.name);

  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolios: IPortfolioRepository,
    @Inject(ISyncPortfolioCommandHandler)
    private readonly syncHandler: SyncPortfolioCommandHandler,
  ) {}

  @Cron(CRON_EXPRESSION, {
    name: JOB_NAME,
    timeZone: 'UTC',
    waitForCompletion: true,
  })
  public async run(): Promise<void> {
    const context = new Context(randomUUID());

    const bound = await this.portfolios.listBound(context);
    if (bound.isExceptional()) {
      this.logger.error(
        `Cron job "${JOB_NAME}" failed: ${bound.exception.message}`,
        bound.exception.stack,
      );
      return;
    }

    for (const portfolio of bound.value) {
      // Сбой одного баланса не останавливает остальные: и Result, и баг-уровня
      // исключение гасятся здесь и попадают в лог.
      try {
        const result = await this.syncHandler.handle(
          new Context(randomUUID()),
          new SyncPortfolioCommand(portfolio.id),
        );
        if (result.isExceptional()) {
          this.logger.error(
            `Cron job "${JOB_NAME}" failed for portfolio "${portfolio.id}": ${result.exception.message}`,
            result.exception.stack,
          );
        }
      } catch (error) {
        this.logger.error(
          `Cron job "${JOB_NAME}" failed for portfolio "${portfolio.id}": ${
            error instanceof Error ? error.message : String(error)
          }`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }
  }
}
