import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import type { IContext } from '@common/context/context.interface';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { Transactional } from '@infrastructure/database/transactional.decorator';
import { IEventRepository } from '@domain/event/infrastructure/repositories/event.repository.interface';
import { Quantity } from '@common/value-objects/quantity';
import type { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { PortfolioDeletedEvent } from '@domain/portfolio/application/events/portfolio-deleted.event';
import { PortfolioItemDeletedEvent } from '@domain/portfolio/application/events/portfolio-item.deleted.event';
import { DeletePortfolioCommand } from '@domain/portfolio/application/commands/delete-portfolio.cmd';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';

@Injectable()
export class DeletePortfolioCommandHandler implements CommandHandler<
  DeletePortfolioCommand,
  PortfolioRecord
> {
  // Поле database читает Transactional: он берёт соединение из него.
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(IPortfolioItemRepository)
    private readonly portfolioItemRepository: IPortfolioItemRepository,
    @Inject(IEventRepository)
    private readonly eventRepository: IEventRepository,
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
    @Inject(IEventPublisher)
    private readonly eventPublisher: IEventPublisher,
  ) {}

  public async handle(
    context: IContext,
    command: DeletePortfolioCommand,
  ): Promise<Result<PortfolioRecord, Error>> {
    context.startSection('delete-portfolio.handler.handle');
    try {
      return await this.deletePortfolio(context, command);
    } finally {
      context.endSection('delete-portfolio.handler.handle');
    }
  }

  /**
   * Берёт блокировку дерева и в одной транзакции удаляет баланс без дочерних:
   * перед удалением стирает историю каждого элемента и пишет portfolio-item.deleted,
   * последним — portfolio.deleted.
   */
  @Transactional()
  private async deletePortfolio(
    context: IContext,
    command: DeletePortfolioCommand,
  ): Promise<Result<PortfolioRecord, Error>> {
    const locked = await this.portfolioRepository.lockTree(context);
    if (locked.isExceptional()) {
      return Result.fail(locked.exception);
    }

    const found = await this.portfolioRepository.findById(context, command.id);
    if (found.isExceptional()) {
      return Result.fail(found.exception);
    }

    if (found.value === undefined) {
      return Result.fail(
        new NotFoundError(`Portfolio ${command.id} not found`),
      );
    }

    const descendants = await this.portfolioRepository.findDescendantIds(
      context,
      command.id,
    );
    if (descendants.isExceptional()) {
      return Result.fail(descendants.exception);
    }

    if (descendants.value.length > 0) {
      return Result.fail(
        new ConflictError('Cannot delete a portfolio with children'),
      );
    }

    const items = await this.portfolioItemRepository.findByPortfolio(
      context,
      command.id,
    );
    if (items.isExceptional()) {
      return Result.fail(items.exception);
    }

    for (const item of items.value) {
      const cleared = await this.eventRepository.deleteByPayload(
        context,
        item.id,
      );
      if (cleared.isExceptional()) {
        return Result.fail(cleared.exception);
      }

      const published = await this.eventPublisher.publish(
        context,
        new PortfolioItemDeletedEvent({
          id: item.id,
          portfolio_id: item.portfolio_id,
          asset_id: item.asset_id,
          quantity: normalizeQuantity(item.quantity),
        }),
      );
      if (published.isExceptional()) {
        return Result.fail(published.exception);
      }
    }

    const deleted = await this.portfolioRepository.deleteById(
      context,
      command.id,
    );
    if (deleted.isExceptional()) {
      return Result.fail(deleted.exception);
    }

    const published = await this.eventPublisher.publish(
      context,
      new PortfolioDeletedEvent(found.value),
    );
    if (published.isExceptional()) {
      return Result.fail(published.exception);
    }

    return Result.success(found.value);
  }
}

/** Количество в событиях — строкой без хвостовых нулей, как в ответах API. */
function normalizeQuantity(quantity: string): string {
  const parsed = Quantity.fromDecimal(quantity);

  return parsed.isExceptional() ? quantity : parsed.value.toString();
}
