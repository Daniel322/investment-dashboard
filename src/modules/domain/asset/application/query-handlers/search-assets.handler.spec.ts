import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import {
  AssetSort,
  EAssetSortField,
} from '@domain/asset/application/queries/asset-sort';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { SearchAssetsQuery } from '@domain/asset/application/queries/search-assets.query';
import { SearchAssetsQueryHandler } from './search-assets.handler';

describe('SearchAssetsQueryHandler', () => {
  const context = createContext();
  let search: jest.MockedFunction<IAssetRepository['search']>;
  let handler: SearchAssetsQueryHandler;

  beforeEach(() => {
    search = jest.fn();
    handler = new SearchAssetsQueryHandler({
      save: jest.fn(),
      findById: jest.fn(),
      findBySlug: jest.fn(),
      findByName: jest.fn(),
      findByType: jest.fn(),
      list: jest.fn(),
      search,
    });
  });

  it('asks the repository to search the page in the caller context', async () => {
    const records = [createRecord()];
    search.mockResolvedValue(Result.success(records));
    const query = new SearchAssetsQuery(
      'bit',
      10,
      20,
      new AssetSort(EAssetSortField.Price, true),
    );

    const result = await handler.handle(context, query);

    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith(context, {
      text: 'bit',
      limit: 10,
      offset: 20,
      sort: new AssetSort(EAssetSortField.Price, true),
    });
    expect(result.value).toEqual(records);
  });

  it('returns the repository error', async () => {
    const error = new Error('select failed');
    search.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new SearchAssetsQuery(
        'bit',
        50,
        0,
        new AssetSort(EAssetSortField.Name, false),
      ),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function createContext(): IContext {
  return {
    requestId: 'request-1',
    getClient: () => undefined,
    setClient: () => Result.success(),
    clearClient: () => Result.success(),
    startSection: () => Result.success(),
    endSection: () => Result.success(),
  };
}

function createRecord(): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: 10000,
    rate: 1,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };
}
