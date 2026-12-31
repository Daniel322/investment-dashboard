import Decimal from 'decimal.js';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import {
  AssetSort,
  EAssetSortField,
} from '@domain/asset/application/queries/asset-sort';
import { ECurrency } from '@domain/asset/domain/e-currency';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IExchangeRates } from '@domain/asset/application/currency/exchange-rates.interface';
import { SearchAssetsQuery } from '@domain/asset/application/queries/search-assets.query';
import { SearchAssetsQueryHandler } from './search-assets.handler';

describe('SearchAssetsQueryHandler', () => {
  const context = createContext();
  let search: jest.MockedFunction<IAssetRepository['search']>;
  let rate: jest.MockedFunction<IExchangeRates['rate']>;
  let handler: SearchAssetsQueryHandler;

  beforeEach(() => {
    search = jest.fn().mockResolvedValue(Result.success([createRecord()]));
    rate = jest.fn().mockResolvedValue(Result.success(new Decimal('0.01')));
    handler = new SearchAssetsQueryHandler(
      repositoryFake({ search }),
      ratesFake({ rate }),
    );
  });

  it('asks the repository to search the page and the source for the rate', async () => {
    const query = new SearchAssetsQuery(
      'bit',
      10,
      20,
      new AssetSort(EAssetSortField.Price, true),
      ECurrency.Rub,
    );

    const result = await handler.handle(context, query);

    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith(context, {
      text: 'bit',
      limit: 10,
      offset: 20,
      sort: new AssetSort(EAssetSortField.Price, true),
    });
    expect(rate).toHaveBeenCalledTimes(1);
    expect(rate).toHaveBeenCalledWith(context, ECurrency.Rub);
    expect(result.isSuccess()).toBe(true);
  });

  it('converts the found records into the requested currency', async () => {
    const result = await handler.handle(
      context,
      new SearchAssetsQuery(
        'bit',
        50,
        0,
        new AssetSort(EAssetSortField.Name, false),
        ECurrency.Rub,
      ),
    );

    expect(result.isSuccess()).toBe(true);
    // $0.0001 по курсу 0.01 = 0.01 ₽
    expect(result.value?.[0]?.price.toString()).toBe('0.01');
    expect(result.value?.[0]?.currency).toBe(ECurrency.Rub);
  });

  it('returns the rate error without asking the repository', async () => {
    const error = new Error('Cash asset rub is not found');
    rate.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new SearchAssetsQuery(
        'bit',
        50,
        0,
        new AssetSort(EAssetSortField.Name, false),
        ECurrency.Rub,
      ),
    );

    expect(search).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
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
        ECurrency.Usd,
      ),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function repositoryFake(methods: Partial<IAssetRepository>): IAssetRepository {
  return {
    save: jest.fn(),
    findById: jest.fn(),
    findByIds: jest.fn(),
    findBySlug: jest.fn(),
    findByName: jest.fn(),
    findByType: jest.fn(),
    list: jest.fn(),
    search: jest.fn(),
    ...methods,
  };
}

function ratesFake(methods: Partial<IExchangeRates>): IExchangeRates {
  return { rate: jest.fn(), ...methods };
}

function createRecord(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: 10000,
    rate: 1,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
    ...overrides,
  };
}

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
