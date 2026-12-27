import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { NotFoundError } from '@common/errors/not-found.error';
import { QueryHandler } from '@common/query-handler/query.handler';
import { Result } from '@common/utils/result';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { ListPortfolioItemsQuery } from '@domain/portfolio/application/queries/list-portfolio-items.query';

@Injectable()
export class ListPortfolioItemsQueryHandler implements QueryHandler<
  ListPortfolioItemsQuery,
  PortfolioItemRecord[]
> {
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(IPortfolioItemRepository)
    private readonly portfolioItemRepository: IPortfolioItemRepository,
  ) {}

  public async handle(
    context: IContext,
    query: ListPortfolioItemsQuery,
  ): Promise<Result<PortfolioItemRecord[], Error>> {
    context.startSection('list-portfolio-items.handler.handle');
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

      return await this.portfolioItemRepository.findByPortfolio(
        context,
        query.portfolioId,
      );
    } finally {
      context.endSection('list-portfolio-items.handler.handle');
    }
  }
}
