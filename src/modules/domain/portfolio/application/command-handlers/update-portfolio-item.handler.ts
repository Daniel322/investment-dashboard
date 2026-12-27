import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import type { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { Transactional } from '@infrastructure/database/transactional.decorator';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import type { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { PortfolioItem } from '@domain/portfolio/domain/portfolio-item.model';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { PortfolioItemUpdatedEvent } from '@domain/portfolio/application/events/portfolio-item.updated.event';
import { UpdatePortfolioItemCommand } from '@domain/portfolio/application/commands/update-portfolio-item.cmd';

@Injectable()
export class UpdatePortfolioItemCommandHandler implements CommandHandler<
  UpdatePortfolioItemCommand,
  PortfolioItemRecord
> {
  // Поле database читает Transactional: он берёт соединение из него.
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
    @Inject(IPortfolioItemRepository)
    private readonly portfolioItemRepository: IPortfolioItemRepository,
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
    @Inject(IEventPublisher)
    private readonly eventPublisher: IEventPublisher,
  ) {}

  public async handle(
    context: IContext,
    command: UpdatePortfolioItemCommand,
  ): Promise<Result<PortfolioItemRecord, Error>> {
    context.startSection('update-portfolio-item.handler.handle');
    try {
      if (!command.quantity.isPositive()) {
        return Result.fail(
          new AppError('Portfolio item quantity must be positive'),
        );
      }

      return await this.updateItem(context, command);
    } finally {
      context.endSection('update-portfolio-item.handler.handle');
    }
  }

  /**
   * Берёт блокировку дерева, читает элемент под блокировкой строки и
   * сохраняет новое количество с событием portfolio-item.updated (рыночная
   * цена) в одной транзакции.
   */
  @Transactional()
  private async updateItem(
    context: IContext,
    command: UpdatePortfolioItemCommand,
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
    const item = PortfolioItem.fromRecord(found.value);
    const before = item.quantity;

    const asset = await this.assetRepository.findById(context, item.assetId);
    if (asset.isExceptional()) {
      return Result.fail(asset.exception);
    }

    if (asset.value === undefined) {
      return Result.fail(new NotFoundError(`Asset ${item.assetId} not found`));
    }

    item.changeQuantity(command.quantity);
    const saved = await this.portfolioItemRepository.save(
      context,
      item.toRecord(),
    );
    if (saved.isExceptional()) {
      return Result.fail(saved.exception);
    }

    const published = await this.eventPublisher.publish(
      context,
      new PortfolioItemUpdatedEvent({
        id: saved.value.id,
        portfolio_id: saved.value.portfolio_id,
        asset_id: saved.value.asset_id,
        quantity_before: before.toString(),
        quantity_after: command.quantity.toString(),
        quantity_delta: command.quantity.minus(before).toString(),
        price: Price.fromMinor(asset.value.price).minor,
        price_source: 'market',
        price_updated_at: asset.value.updated_at,
      }),
    );
    if (published.isExceptional()) {
      return Result.fail(published.exception);
    }

    return saved;
  }
}
