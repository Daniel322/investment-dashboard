import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import type { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { Transactional } from '@infrastructure/database/transactional.decorator';
import { Portfolio } from '@domain/portfolio/domain/portfolio.model';
import type { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { UpdatePortfolioCommand } from '@domain/portfolio/application/commands/update-portfolio.cmd';

@Injectable()
export class UpdatePortfolioCommandHandler implements CommandHandler<
  UpdatePortfolioCommand,
  PortfolioRecord
> {
  // Поле database читает Transactional: он берёт соединение из него.
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
  ) {}

  public async handle(
    context: IContext,
    command: UpdatePortfolioCommand,
  ): Promise<Result<PortfolioRecord, Error>> {
    context.startSection('update-portfolio.handler.handle');
    try {
      if (command.name !== undefined && command.name.trim() === '') {
        return Result.fail(new AppError('Portfolio name cannot be empty'));
      }

      const nothingPassed =
        command.name === undefined &&
        command.parentId === undefined &&
        command.positionFieldsAbsent;
      if (nothingPassed) {
        return Result.fail(
          new AppError('Nothing to update: pass a name or a parent'),
        );
      }

      if (
        command.accountId !== undefined &&
        command.accountId !== null &&
        command.positionSource === undefined
      ) {
        return Result.fail(
          new AppError('Account id requires a position source'),
        );
      }

      if (
        command.positionSource === 'tinvest' &&
        (command.accountId === undefined || command.accountId === null)
      ) {
        return Result.fail(
          new AppError(
            'Account id is required for the tintvest position source',
          ),
        );
      }

      if (
        command.positionSource === 'bybit' &&
        command.accountId !== undefined &&
        command.accountId !== null
      ) {
        return Result.fail(
          new AppError(
            'Account id must be empty for the bybit position source',
          ),
        );
      }

      return await this.updatePortfolio(context, command);
    } finally {
      context.endSection('update-portfolio.handler.handle');
    }
  }

  /**
   * Берёт блокировку дерева и пишет изменённый баланс в одной транзакции.
   * Изменение имени и родителя в events не фиксируется.
   */
  @Transactional()
  private async updatePortfolio(
    context: IContext,
    command: UpdatePortfolioCommand,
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
    const portfolio = Portfolio.fromRecord(found.value);

    const parentChanged =
      command.parentId !== undefined && command.parentId !== portfolio.parentId;
    if (parentChanged) {
      const moved = await this.move(context, portfolio, command.parentId);
      if (moved.isExceptional()) {
        return Result.fail(moved.exception);
      }
    }

    let changed = parentChanged;
    if (command.name !== undefined && command.name !== portfolio.name) {
      portfolio.rename(command.name);
      changed = true;
    }

    if (command.positionSource !== undefined) {
      portfolio.bindPosition(command.positionSource, command.accountId ?? null);
      changed = true;
    }
    if (command.autoAdd !== undefined) {
      portfolio.autoAdd = command.autoAdd;
      changed = true;
    }
    if (command.autoDelete !== undefined) {
      portfolio.autoDelete = command.autoDelete;
      changed = true;
    }

    if (!changed) {
      // Имя, родитель и привязка не изменились: возвращаем запись без записи в базу.
      return Result.success(portfolio.toRecord());
    }

    return await this.portfolioRepository.save(context, portfolio.toRecord());
  }

  /** Ищет нового родителя и переносит баланс, если цикла не получается. */
  private async move(
    context: IContext,
    portfolio: Portfolio,
    parentId: PortfolioRecord['parent_id'],
  ): Promise<Result<void, Error>> {
    if (parentId === portfolio.id) {
      return Result.fail(
        new ConflictError('Cannot move a portfolio under itself'),
      );
    }

    if (parentId !== null) {
      const parent = await this.portfolioRepository.findById(context, parentId);
      if (parent.isExceptional()) {
        return Result.fail(parent.exception);
      }

      if (parent.value === undefined) {
        return Result.fail(
          new NotFoundError(`Parent portfolio ${parentId} not found`),
        );
      }

      const descendants = await this.portfolioRepository.findDescendantIds(
        context,
        portfolio.id,
      );
      if (descendants.isExceptional()) {
        return Result.fail(descendants.exception);
      }

      if (descendants.value.includes(parentId)) {
        return Result.fail(
          new ConflictError('Cannot move a portfolio under its descendant'),
        );
      }
    }

    portfolio.moveTo(parentId);

    return Result.success();
  }
}
