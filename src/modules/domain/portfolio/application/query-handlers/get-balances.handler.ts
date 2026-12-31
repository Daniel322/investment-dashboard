import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { QueryHandler } from '@common/query-handler/query.handler';
import { Result } from '@common/utils/result';
import { buildBalances } from '@domain/portfolio/application/queries/balances';
import { BalancesView } from '@domain/portfolio/application/queries/balances';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { GetBalancesQuery } from '../queries/get-balances.query';

@Injectable()
export class GetBalancesQueryHandler implements QueryHandler<
  GetBalancesQuery,
  BalancesView
> {
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(IPortfolioItemRepository)
    private readonly portfolioItemRepository: IPortfolioItemRepository,
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
  ) {}

  public async handle(
    context: IContext,
    _query: GetBalancesQuery,
  ): Promise<Result<BalancesView, Error>> {
    context.startSection('get-balances.handler.handle');
    try {
      const portfolios = await this.portfolioRepository.list(context);
      if (portfolios.isExceptional()) {
        return Result.fail(portfolios.exception);
      }

      const items = await this.portfolioItemRepository.list(context);
      if (items.isExceptional()) {
        return Result.fail(items.exception);
      }

      const assetIds = [...new Set(items.value.map((item) => item.asset_id))];
      const assets = await this.assetRepository.findByIds(context, assetIds);
      if (assets.isExceptional()) {
        return Result.fail(assets.exception);
      }

      return buildBalances(portfolios.value, items.value, assets.value);
    } finally {
      context.endSection('get-balances.handler.handle');
    }
  }
}
