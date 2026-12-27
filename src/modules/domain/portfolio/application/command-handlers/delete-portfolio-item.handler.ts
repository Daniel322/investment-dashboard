import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import type { IContext } from '@common/context/context.interface';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { Transactional } from '@infrastructure/database/transactional.decorator';
import { IEventRepository } from '@domain/event/infrastructure/repositories/event.repository.interface';
import { Quantity } from '@common/value-objects/quantity';
import type { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { PortfolioItemDeletedEvent } from '@domain/portfolio/application/events/portfolio-item.deleted.event';
import { DeletePortfolioItemCommand } from '@domain/portfolio/application/commands/delete-portfolio-item.cmd';

@Injectable()
export class DeletePortfolioItemCommandHandler implements CommandHandler<
  DeletePortfolioItemCommand,
  PortfolioItemRecord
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
    command: DeletePortfolioItemCommand,
  ): Promise<Result<PortfolioItemRecord, Error>> {
    context.startSection('delete-portfolio-item.handler.handle');
    try {
      return await this.deleteItem(context, command);
    } finally {
      context.endSection('delete-portfolio-item.handler.handle');
    }
  }

  /**
   * Берёт блокировку дерева, читает элемент под блокировкой строки, стирает
   * строку и его прежние события, после чего пишет portfolio-item.deleted —
   * всё в одной транзакции.
   */
  @Transactional()
  private async deleteItem(
    context: IContext,
    command: DeletePortfolioItemCommand,
  ): Promise<Result<PortfolioItemRecord, Error>> {
    const locked = await this.portfolioRepository.lockTree(context);
    if (locked.isExceptional()) {
      return Result.fail(locked.exception);
    }

    const portfolio = await this.portfolioRepository.findById(
      context,
      command.portfolioId,
    );
    if (portfolio.isExceptional()) {
      return Result.fail(portfolio.exception);
    }

    if (portfolio.value === undefined) {
      return Result.fail(
        new NotFoundError(`Portfolio ${command.portfolioId} not found`),
      );
    }

    const found = await this.portfolioItemRepository.findByIdForUpdate(
      context,
      command.id,
    );
    if (found.isExceptional()) {
      return Result.fail(found.exception);
    }

    if (
      found.value === undefined ||
      found.value.portfolio_id !== command.portfolioId
    ) {
      return Result.fail(
        new NotFoundError(`Portfolio item ${command.id} not found`),
      );
    }
    const item = found.value;

    const deleted = await this.portfolioItemRepository.deleteById(
      context,
      command.id,
    );
    if (deleted.isExceptional()) {
      return Result.fail(deleted.exception);
    }

    const cleared = await this.eventRepository.deleteByPayload(
      context,
      command.id,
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

    return Result.success(item);
  }
}

/** Количество в событиях — строкой без хвостовых нулей, как в ответах API. */
function normalizeQuantity(quantity: string): string {
  const parsed = Quantity.fromDecimal(quantity);

  return parsed.isExceptional() ? quantity : parsed.value.toString();
}
