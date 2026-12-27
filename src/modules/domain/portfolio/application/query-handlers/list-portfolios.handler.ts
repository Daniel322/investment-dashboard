import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { QueryHandler } from '@common/query-handler/query.handler';
import { Result } from '@common/utils/result';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import {
  buildPortfolioTree,
  flattenPortfolioTree,
} from '@domain/portfolio/application/queries/portfolio-tree';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { ListPortfoliosQuery } from '@domain/portfolio/application/queries/list-portfolios.query';

@Injectable()
export class ListPortfoliosQueryHandler implements QueryHandler<
  ListPortfoliosQuery,
  PortfolioRecord[]
> {
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolioRepository: IPortfolioRepository,
  ) {}

  public async handle(
    context: IContext,
    _query: ListPortfoliosQuery,
  ): Promise<Result<PortfolioRecord[], Error>> {
    context.startSection('list-portfolios.handler.handle');
    try {
      const found = await this.portfolioRepository.list(context);
      if (found.isExceptional()) {
        return Result.fail(found.exception);
      }

      return Result.success(
        flattenPortfolioTree(buildPortfolioTree(found.value)),
      );
    } finally {
      context.endSection('list-portfolios.handler.handle');
    }
  }
}
