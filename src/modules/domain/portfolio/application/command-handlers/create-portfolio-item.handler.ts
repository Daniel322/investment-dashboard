import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import type { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { Transactional } from '@infrastructure/database/transactional.decorator';
import { isUniqueViolation } from '@infrastructure/database/database.error';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import type { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { PortfolioItem } from '@domain/portfolio/domain/portfolio-item.model';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { PortfolioItemCreatedEvent } from '@domain/portfolio/application/events/portfolio-item.created.event';
import { CreatePortfolioItemCommand } from '@domain/portfolio/application/commands/create-portfolio-item.cmd';

@Injectable()
export class CreatePortfolioItemCommandHandler implements CommandHandler<
  CreatePortfolioItemCommand,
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
    command: CreatePortfolioItemCommand,
  ): Promise<Result<PortfolioItemRecord, Error>> {
    context.startSection('create-portfolio-item.handler.handle');
    try {
      if (!command.quantity.isPositive()) {
        return Result.fail(
          new AppError('Portfolio item quantity must be positive'),
        );
      }

      return await this.createItem(context, command);
    } finally {
      context.endSection('create-portfolio-item.handler.handle');
    }
  }

  /**
   * Берёт блокировку дерева, проверяет портфель и ассет, сохраняет элемент
   * и событие portfolio-item.created в одной транзакции.
   */
  @Transactional()
  private async createItem(
    context: IContext,
    command: CreatePortfolioItemCommand,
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

    const asset = await this.assetRepository.findById(context, command.assetId);
    if (asset.isExceptional()) {
      return Result.fail(asset.exception);
    }

    if (asset.value === undefined) {
      return Result.fail(
        new NotFoundError(`Asset ${command.assetId} not found`),
      );
    }

    const price = command.price ?? Price.fromMinor(asset.value.price);
    const priceSource = command.price === undefined ? 'market' : 'user';

    const item = PortfolioItem.create({
      portfolioId: command.portfolioId,
      assetId: command.assetId,
      quantity: command.quantity,
    });
    const saved = await this.portfolioItemRepository.save(
      context,
      item.toRecord(),
    );
    if (saved.isExceptional()) {
      if (isUniqueViolation(saved.exception)) {
        return Result.fail(
          new ConflictError(
            `Asset ${command.assetId} already exists in portfolio ${command.portfolioId}`,
          ),
        );
      }

      return Result.fail(saved.exception);
    }

    const published = await this.eventPublisher.publish(
      context,
      new PortfolioItemCreatedEvent({
        id: saved.value.id,
        portfolio_id: saved.value.portfolio_id,
        asset_id: saved.value.asset_id,
        quantity_before: '0',
        quantity_after: item.quantity.toString(),
        quantity_delta: item.quantity.toString(),
        price: price.minor,
        price_source: priceSource,
        price_updated_at: asset.value.updated_at,
        ...(command.purchasedAt !== undefined && {
          purchased_at: command.purchasedAt,
        }),
      }),
    );
    if (published.isExceptional()) {
      return Result.fail(published.exception);
    }

    return saved;
  }
}
