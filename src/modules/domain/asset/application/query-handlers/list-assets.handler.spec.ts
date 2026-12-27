import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import {
  AssetSort,
  EAssetSortField,
} from '@domain/asset/application/queries/asset-sort';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { ListAssetsQuery } from '@domain/asset/application/queries/list-assets.query';
import { ListAssetsQueryHandler } from './list-assets.handler';

describe('ListAssetsQueryHandler', () => {
  const context = createContext();
  let list: jest.MockedFunction<IAssetRepository['list']>;
  let handler: ListAssetsQueryHandler;

  beforeEach(() => {
    list = jest.fn();
    handler = new ListAssetsQueryHandler({
      save: jest.fn(),
      findById: jest.fn(),
      findBySlug: jest.fn(),
      findByName: jest.fn(),
      findByType: jest.fn(),
      list,
      search: jest.fn(),
    });
  });

  it('asks the repository for the page in the caller context', async () => {
    const records = [createRecord()];
    list.mockResolvedValue(Result.success(records));
    const query = new ListAssetsQuery(
      EAssetType.Crypto,
      10,
      20,
      new AssetSort(EAssetSortField.Price, true),
    );

    const result = await handler.handle(context, query);

    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith(context, {
      type: EAssetType.Crypto,
      limit: 10,
      offset: 20,
      sort: new AssetSort(EAssetSortField.Price, true),
    });
    expect(result.value).toEqual(records);
  });

  it('returns the repository error', async () => {
    const error = new Error('select failed');
    list.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new ListAssetsQuery(
        undefined,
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
