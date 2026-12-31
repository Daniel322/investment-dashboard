import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import type { AssetSort } from '@domain/asset/application/queries/asset-sort';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';

export const IAssetRepository = Symbol('IAssetRepository');

/** Страница: сколько строк, начиная с какой, и в каком порядке. */
export type AssetPage = {
  limit: number;
  offset: number;
  sort: AssetSort;
};

export type IAssetRepository = {
  save(
    context: IContext,
    record: AssetRecord,
  ): Promise<Result<AssetRecord, Error>>;
  findById(
    context: IContext,
    id: AssetRecord['id'],
  ): Promise<Result<AssetRecord | undefined, Error>>;
  /** Ассеты по списку идентификаторов; пустой список идёт без запроса. */
  findByIds(
    context: IContext,
    ids: readonly AssetRecord['id'][],
  ): Promise<Result<AssetRecord[], Error>>;
  findBySlug(
    context: IContext,
    slug: AssetRecord['slug'],
  ): Promise<Result<AssetRecord[], Error>>;
  findByName(
    context: IContext,
    name: AssetRecord['name'],
  ): Promise<Result<AssetRecord[], Error>>;
  findByType(
    context: IContext,
    type: AssetRecord['type'],
  ): Promise<Result<AssetRecord[], Error>>;
  /** Возвращает страницу ассетов, возможно только одного типа. */
  list(
    context: IContext,
    page: AssetPage & { type?: EAssetType },
  ): Promise<Result<AssetRecord[], Error>>;
  /** Возвращает страницу ассетов, у которых text встречается в type, slug или name. */
  search(
    context: IContext,
    page: AssetPage & { text: string },
  ): Promise<Result<AssetRecord[], Error>>;
};
