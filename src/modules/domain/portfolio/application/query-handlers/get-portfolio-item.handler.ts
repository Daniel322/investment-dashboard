import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { NotFoundError } from '@common/errors/not-found.error';
import { QueryHandler } from '@common/query-handler/query.handler';
import { Result } from '@common/utils/result';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { GetPortfolioItemQuery } from '@domain/portfolio/application/queries/get-portfolio-item.query';

@Injectable()
export class GetPortfolioItemQueryHandler implements QueryHandler<
  GetPortfolioItemQuery,
  PortfolioItemRecord
> {
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(IPortfolioItemRepository)
    private readonly portfolioItemRepository: IPortfolioItemRepository,
  ) {}

  public async handle(
    context: IContext,
    query: GetPortfolioItemQuery,
  ): Promise<Result<PortfolioItemRecord, Error>> {
    context.startSection('get-portfolio-item.handler.handle');
    try {
      const portfolio = await this.portfolioRepository.findById(
        context,
        query.portfolioId,
      );
      if (portfolio.isExceptional()) {
        return Result.fail(portfolio.exception);
      }

      if (portfolio.value === undefined) {
        return Result.fail(
          new NotFoundError(`Portfolio ${query.portfolioId} not found`),
        );
      }

      const found = await this.portfolioItemRepository.findById(
        context,
        query.id,
      );
      if (found.isExceptional()) {
        return Result.fail(found.exception);
      }

      if (
        found.value === undefined ||
        found.value.portfolio_id !== query.portfolioId
      ) {
        return Result.fail(
          new NotFoundError(`Portfolio item ${query.id} not found`),
        );
      }

      return Result.success(found.value);
    } finally {
      context.endSection('get-portfolio-item.handler.handle');
    }
  }
}
