import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { NotFoundError } from '@common/errors/not-found.error';
import { QueryHandler } from '@common/query-handler/query.handler';
import { Result } from '@common/utils/result';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { GetPortfolioQuery } from '@domain/portfolio/application/queries/get-portfolio.query';

@Injectable()
export class GetPortfolioQueryHandler implements QueryHandler<
  GetPortfolioQuery,
  PortfolioRecord
> {
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolioRepository: IPortfolioRepository,
  ) {}

  public async handle(
    context: IContext,
    query: GetPortfolioQuery,
  ): Promise<Result<PortfolioRecord, Error>> {
    context.startSection('get-portfolio.handler.handle');
    try {
      const found = await this.portfolioRepository.findById(context, query.id);
      if (found.isExceptional()) {
        return Result.fail(found.exception);
      }

      if (found.value === undefined) {
        return Result.fail(
          new NotFoundError(`Portfolio ${query.id} not found`),
        );
      }

      return Result.success(found.value);
    } finally {
      context.endSection('get-portfolio.handler.handle');
    }
  }
}
