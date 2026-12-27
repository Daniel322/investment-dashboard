import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler } from '@common/cmd-handler/command.handler';
import type { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { Transactional } from '@infrastructure/database/transactional.decorator';
import { Portfolio } from '@domain/portfolio/domain/portfolio.model';
import type { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { CreatePortfolioCommand } from '@domain/portfolio/application/commands/create-portfolio.cmd';
import { PortfolioCreatedEvent } from '@domain/portfolio/application/events/portfolio-created.event';

@Injectable()
export class CreatePortfolioCommandHandler implements CommandHandler<
  CreatePortfolioCommand,
  PortfolioRecord
> {
  // Поле database читает Transactional: он берёт соединение из него.
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
    @Inject(IEventPublisher)
    private readonly eventPublisher: IEventPublisher,
  ) {}

  public async handle(
    context: IContext,
    command: CreatePortfolioCommand,
  ): Promise<Result<PortfolioRecord, Error>> {
    context.startSection('create-portfolio.handler.handle');
    try {
      if (command.name.trim() === '') {
        return Result.fail(new AppError('Portfolio name cannot be empty'));
      }

      return await this.createPortfolio(context, command);
    } finally {
      context.endSection('create-portfolio.handler.handle');
    }
  }

  /**
   * Берёт блокировку дерева, сохраняет баланс и событие portfolio.created
   * в одной транзакции: её открывает и закрывает Transactional, rollback —
   * после неуспешного результата.
   */
  @Transactional()
  private async createPortfolio(
    context: IContext,
    command: CreatePortfolioCommand,
  ): Promise<Result<PortfolioRecord, Error>> {
    const locked = await this.portfolioRepository.lockTree(context);
    if (locked.isExceptional()) {
      return Result.fail(locked.exception);
    }

    if (command.parentId !== undefined && command.parentId !== null) {
      const parent = await this.portfolioRepository.findById(
        context,
        command.parentId,
      );
      if (parent.isExceptional()) {
        return Result.fail(parent.exception);
      }

      if (parent.value === undefined) {
        return Result.fail(
          new NotFoundError(`Parent portfolio ${command.parentId} not found`),
        );
      }
    }

    const portfolio = Portfolio.create({
      name: command.name,
      parentId: command.parentId,
    });
    const saved = await this.portfolioRepository.save(
      context,
      portfolio.toRecord(),
    );
    if (saved.isExceptional()) {
      return Result.fail(saved.exception);
    }

    const published = await this.eventPublisher.publish(
      context,
      new PortfolioCreatedEvent(saved.value),
    );
    if (published.isExceptional()) {
      return Result.fail(published.exception);
    }

    return saved;
  }
}
