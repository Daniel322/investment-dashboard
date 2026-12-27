import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { QueryHandler } from '@common/query-handler/query.handler';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { SearchAssetsQuery } from '@domain/asset/application/queries/search-assets.query';

@Injectable()
export class SearchAssetsQueryHandler implements QueryHandler<
  SearchAssetsQuery,
  AssetRecord[]
> {
  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
  ) {}

  public async handle(
    context: IContext,
    query: SearchAssetsQuery,
  ): Promise<Result<AssetRecord[], Error>> {
    context.startSection('search-assets.handler.handle');
    try {
      return await this.assetRepository.search(context, {
        text: query.text,
        limit: query.limit,
        offset: query.offset,
        sort: query.sort,
      });
    } finally {
      context.endSection('search-assets.handler.handle');
    }
  }
}
