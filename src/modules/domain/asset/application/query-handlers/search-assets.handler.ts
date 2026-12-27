import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { QueryHandler } from '@common/query-handler/query.handler';
import { Result } from '@common/utils/result';
import { IExchangeRates } from '@domain/asset/application/currency/exchange-rates.interface';
import { toView } from '@domain/asset/application/currency/convert-price';
import { AssetView } from '@domain/asset/application/currency/convert-price';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { SearchAssetsQuery } from '@domain/asset/application/queries/search-assets.query';

@Injectable()
export class SearchAssetsQueryHandler implements QueryHandler<
  SearchAssetsQuery,
  AssetView[]
> {
  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
    @Inject(IExchangeRates)
    private readonly exchangeRates: IExchangeRates,
  ) {}

  public async handle(
    context: IContext,
    query: SearchAssetsQuery,
  ): Promise<Result<AssetView[], Error>> {
    context.startSection('search-assets.handler.handle');
    try {
      const rate = await this.exchangeRates.rate(context, query.currency);
      if (rate.isExceptional()) {
        return Result.fail(rate.exception);
      }

      const records = await this.assetRepository.search(context, {
        text: query.text,
        limit: query.limit,
        offset: query.offset,
        sort: query.sort,
      });
      if (records.isExceptional()) {
        return Result.fail(records.exception);
      }

      return Result.success(
        records.value.map((record) =>
          toView(record, query.currency, rate.value),
        ),
      );
    } finally {
      context.endSection('search-assets.handler.handle');
    }
  }
}
