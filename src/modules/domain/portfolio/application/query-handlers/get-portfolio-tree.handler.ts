import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { QueryHandler } from '@common/query-handler/query.handler';
import { Result } from '@common/utils/result';
import {
  buildPortfolioTree,
  PortfolioTreeNode,
} from '@domain/portfolio/application/queries/portfolio-tree';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { GetPortfolioTreeQuery } from '@domain/portfolio/application/queries/get-portfolio-tree.query';

@Injectable()
export class GetPortfolioTreeQueryHandler implements QueryHandler<
  GetPortfolioTreeQuery,
  PortfolioTreeNode[]
> {
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolioRepository: IPortfolioRepository,
  ) {}

  public async handle(
    context: IContext,
    _query: GetPortfolioTreeQuery,
  ): Promise<Result<PortfolioTreeNode[], Error>> {
    context.startSection('get-portfolio-tree.handler.handle');
    try {
      const found = await this.portfolioRepository.list(context);
      if (found.isExceptional()) {
        return Result.fail(found.exception);
      }

      return Result.success(buildPortfolioTree(found.value));
    } finally {
      context.endSection('get-portfolio-tree.handler.handle');
    }
  }
}
