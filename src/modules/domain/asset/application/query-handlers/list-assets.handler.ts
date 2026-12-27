import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { QueryHandler } from '@common/query-handler/query.handler';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { IExchangeRates } from '@domain/asset/application/currency/exchange-rates';
import { toView } from '@domain/asset/application/currency/convert-price';
import { AssetView } from '@domain/asset/application/currency/convert-price';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { ListAssetsQuery } from '../queries/list-assets.query';

@Injectable()
export class ListAssetsQueryHandler implements QueryHandler<
  ListAssetsQuery,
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
    query: ListAssetsQuery,
  ): Promise<Result<AssetView[], Error>> {
    context.startSection('list-assets.handler.handle');
    try {
      const rate = await this.exchangeRates.rate(context, query.currency);
      if (rate.isExceptional()) {
        return Result.fail(rate.exception);
      }

      const records = await this.assetRepository.list(context, {
        type: query.type,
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
      context.endSection('list-assets.handler.handle');
    }
  }
}
