import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { QueryHandler } from '@common/query-handler/query.handler';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { ListAssetsQuery } from '@domain/asset/application/queries/list-assets.query';

@Injectable()
export class ListAssetsQueryHandler implements QueryHandler<
  ListAssetsQuery,
  AssetRecord[]
> {
  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
  ) {}

  public async handle(
    context: IContext,
    query: ListAssetsQuery,
  ): Promise<Result<AssetRecord[], Error>> {
    context.startSection('list-assets.handler.handle');
    try {
      return await this.assetRepository.list(context, {
        type: query.type,
        limit: query.limit,
        offset: query.offset,
        sort: query.sort,
      });
    } finally {
      context.endSection('list-assets.handler.handle');
    }
  }
}
